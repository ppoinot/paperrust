//! SYN-47 / SYN-48 / SYN-49 — upload size, memory, and PDFium concurrency guards.

pub const MAX_TITLE_CHARS: usize = 500;
pub const MAX_FILENAME_CHARS: usize = 255;

/// Clamp document titles to [`MAX_TITLE_CHARS`] (Unicode scalar boundaries).
pub fn clamp_title(s: &str) -> String {
    s.chars().take(MAX_TITLE_CHARS).collect()
}

/// Clamp upload / original filenames to [`MAX_FILENAME_CHARS`].
pub fn clamp_filename(s: &str) -> String {
    s.chars().take(MAX_FILENAME_CHARS).collect()
}

use std::sync::{Arc, LazyLock};
use std::time::Duration;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

/// Default JSON / settings body cap (SYN-47). Large uploads use [`MAX_UPLOAD_BYTES`]
/// only on consume / ingest / post_document routes.
pub const DEFAULT_BODY_LIMIT_BYTES: usize = 2 * 1024 * 1024;

/// One Paperless list page or OCR provider JSON body.
/// Same 8 MiB ceiling the list already applied when Content-Length was present.
/// Large enough for `LIST_PAGE_SIZE` documents plus an OCR JSON payload, and
/// small enough that one response cannot exhaust process memory.
/// Enforced with or without Content-Length.
pub const REMOTE_JSON_BODY_LIMIT_BYTES: usize = DEFAULT_BODY_LIMIT_BYTES * 4;

/// Cloudflare Free/Pro proxied request-body cap: 100 MB (decimal).
/// The axum limit on upload routes is this value.
pub const CLOUDFLARE_MAX_BODY_BYTES: usize = 100 * 1000 * 1000;

/// Multipart framing (boundary, filename, fields) on top of the file bytes.
pub const MULTIPART_OVERHEAD_BYTES: usize = 64 * 1024;

/// Max stored file size. Stays under [`CLOUDFLARE_MAX_BODY_BYTES`] so the whole
/// request fits the Cloudflare cap. Ingress `proxy-body-size` must allow that body.
pub const MAX_UPLOAD_BYTES: usize = CLOUDFLARE_MAX_BODY_BYTES - MULTIPART_OVERHEAD_BYTES;

/// Round cap shown in the UI and in French error strings.
pub const UPLOAD_LIMIT_MO: usize = 100;

/// Concurrent PDFium / heavy render+OCR jobs (SYN-48 / SYN-49).
const HEAVY_JOB_PERMITS: usize = 2;

/// Max wait for a heavy-job permit (SYN-49). Avoids queueing forever behind stuck PDFium.
pub const HEAVY_ACQUIRE_TIMEOUT: Duration = Duration::from_secs(30);

static HEAVY_JOBS: LazyLock<Arc<Semaphore>> =
    LazyLock::new(|| Arc::new(Semaphore::new(HEAVY_JOB_PERMITS)));

/// Acquire a permit for PDFium `spawn_blocking` / heavy OCR prep (bounded wait).
pub async fn acquire_heavy_job() -> Result<OwnedSemaphorePermit, anyhow::Error> {
    acquire_heavy_job_within(HEAVY_ACQUIRE_TIMEOUT).await
}

/// Acquire with an explicit wait budget (used by tests with a short timeout).
pub async fn acquire_heavy_job_within(
    wait: Duration,
) -> Result<OwnedSemaphorePermit, anyhow::Error> {
    match tokio::time::timeout(wait, HEAVY_JOBS.clone().acquire_owned()).await {
        Ok(Ok(permit)) => Ok(permit),
        Ok(Err(_)) => Err(anyhow::anyhow!("file d'attente rendu/OCR fermée — réessayez")),
        Err(_) => Err(anyhow::anyhow!(
            "file d'attente rendu/OCR saturée — réessayez"
        )),
    }
}

/// Holds the heavy-job permit until the blocking thread finishes.
///
/// Disarmed on the success path. If the request is cancelled or times out,
/// `Drop` detaches the `JoinHandle` and keeps the permit: dropping a
/// `JoinHandle` does not stop `spawn_blocking`, and releasing the permit
/// early would let more than [`HEAVY_JOB_PERMITS`] PDFium threads run.
struct HeavyPermitGuard<T: Send + 'static> {
    permit: Option<OwnedSemaphorePermit>,
    join: Option<tokio::task::JoinHandle<anyhow::Result<T>>>,
}

impl<T: Send + 'static> Drop for HeavyPermitGuard<T> {
    fn drop(&mut self) {
        let (Some(permit), Some(join)) = (self.permit.take(), self.join.take()) else {
            return;
        };
        tokio::spawn(async move {
            let _permit = permit;
            let _ = join.await;
        });
    }
}

/// Run a blocking heavy job under the global semaphore + timeout.
///
/// On timeout the caller gets an error **immediately**. The JoinHandle is detached
/// into a background task that keeps the semaphore permit until PDFium finishes
/// (`spawn_blocking` cannot cancel in-process work). The same detach happens when
/// the caller future is dropped (client disconnect). Do not `join.await` on the
/// request path (SYN-49 / Syn re-review).
pub async fn run_heavy_blocking<T, F>(
    timeout: Duration,
    f: F,
) -> anyhow::Result<T>
where
    T: Send + 'static,
    F: FnOnce() -> anyhow::Result<T> + Send + 'static,
{
    let permit = acquire_heavy_job().await?;
    let join = tokio::task::spawn_blocking(f);
    let mut guard = HeavyPermitGuard {
        permit: Some(permit),
        join: Some(join),
    };
    tokio::select! {
        res = guard.join.as_mut().expect("heavy join armed") => {
            // Thread finished: release the permit. Drop must not re-await.
            drop(guard.permit.take());
            drop(guard.join.take());
            match res {
                Ok(inner) => inner,
                Err(join_err) => Err(anyhow::anyhow!("tâche rendu interrompue: {join_err}")),
            }
        }
        _ = tokio::time::sleep(timeout) => {
            // Leave the guard armed. Drop detaches the thread and holds the permit.
            Err(anyhow::anyhow!(
                "délai de rendu dépassé ({}s)",
                timeout.as_secs()
            ))
        }
    }
}

/// Declared length from the Content-Length header or the body size hint.
/// `content_length()` is only the size hint: chunked responses are `None`
/// even when the header is set, and the reverse also happens.
fn announced_body_len(resp: &reqwest::Response) -> Option<u64> {
    let header = resp
        .headers()
        .get(reqwest::header::CONTENT_LENGTH)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse::<u64>().ok());
    match (header, resp.content_length()) {
        (Some(header), Some(hint)) => Some(header.max(hint)),
        (Some(header), None) => Some(header),
        (None, hint) => hint,
    }
}

/// True when Content-Length or the size hint is already over `max`.
/// Does not read the body.
pub fn content_length_over_cap(resp: &reqwest::Response, max: usize) -> bool {
    announced_body_len(resp).is_some_and(|n| n > max as u64)
}

#[derive(Debug)]
pub enum CappedBodyError {
    TooLarge,
    Read(reqwest::Error),
}

impl std::fmt::Display for CappedBodyError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::TooLarge => f.write_str("response body exceeds cap"),
            Self::Read(err) => write!(f, "{err}"),
        }
    }
}

impl std::error::Error for CappedBodyError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::TooLarge => None,
            Self::Read(err) => Some(err),
        }
    }
}

/// Read a response body, counting bytes even when Content-Length is absent.
/// If the declared length is over `max`, returns [`CappedBodyError::TooLarge`]
/// before calling [`reqwest::Response::chunk`].
pub async fn read_capped_body(
    mut resp: reqwest::Response,
    max: usize,
) -> Result<Vec<u8>, CappedBodyError> {
    if content_length_over_cap(&resp, max) {
        return Err(CappedBodyError::TooLarge);
    }
    let mut out = Vec::new();
    if let Some(n) = announced_body_len(&resp) {
        out.reserve(n as usize);
    }
    while let Some(chunk) = resp.chunk().await.map_err(CappedBodyError::Read)? {
        if out.len().saturating_add(chunk.len()) > max {
            return Err(CappedBodyError::TooLarge);
        }
        out.extend_from_slice(&chunk);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::LazyLock as TestLazyLock;
    use tokio::sync::Mutex as AsyncMutex;

    /// Global semaphore is process-wide — serialize tests that take permits.
    static SEM_TEST_LOCK: TestLazyLock<AsyncMutex<()>> = TestLazyLock::new(|| AsyncMutex::new(()));

    #[test]
    fn default_body_is_small() {
        assert!(DEFAULT_BODY_LIMIT_BYTES <= 2 * 1024 * 1024);
        assert!(DEFAULT_BODY_LIMIT_BYTES < MAX_UPLOAD_BYTES);
    }

    #[test]
    fn upload_cap_is_practical() {
        assert_eq!(CLOUDFLARE_MAX_BODY_BYTES, 100 * 1000 * 1000);
        assert!(MAX_UPLOAD_BYTES < CLOUDFLARE_MAX_BODY_BYTES);
        assert!(MAX_UPLOAD_BYTES > 90 * 1000 * 1000);
        assert_eq!(UPLOAD_LIMIT_MO, 100);
        assert_eq!(
            CLOUDFLARE_MAX_BODY_BYTES,
            MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn heavy_semaphore_limits_concurrency() {
        let _guard = SEM_TEST_LOCK.lock().await;
        let p1 = acquire_heavy_job().await.expect("p1");
        let p2 = acquire_heavy_job().await.expect("p2");
        let wait = acquire_heavy_job_within(Duration::from_millis(50)).await;
        assert!(wait.is_err(), "third permit must time out while two are held");
        drop(p1);
        let p3 = acquire_heavy_job_within(Duration::from_secs(1))
            .await
            .expect("p3");
        drop(p2);
        drop(p3);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn heavy_timeout_returns_without_awaiting_join() {
        use std::sync::Arc;
        use std::time::Instant;

        let _guard = SEM_TEST_LOCK.lock().await;
        let started = Arc::new(tokio::sync::Notify::new());
        let started2 = started.clone();
        let finished = Arc::new(AtomicBool::new(false));
        let finished2 = finished.clone();

        let timeout = Duration::from_millis(50);
        let block_for = Duration::from_millis(400);

        let t0 = Instant::now();
        let result = run_heavy_blocking(timeout, move || {
            started2.notify_one();
            std::thread::sleep(block_for);
            finished2.store(true, Ordering::SeqCst);
            Ok::<_, anyhow::Error>(())
        })
        .await;
        let elapsed = t0.elapsed();

        let err = result.expect_err("must time out");
        assert!(err.to_string().contains("délai"), "{err}");
        // Hot path must return near the timeout — not after the full blocking sleep.
        assert!(
            elapsed < Duration::from_millis(200),
            "timed-out call must return promptly, elapsed={elapsed:?}"
        );
        assert!(
            !finished.load(Ordering::SeqCst),
            "blocking work must still be running when the caller returns"
        );

        // Permit is held in the background until PDFium/thread ends — second free
        // slot exists, but a third waiter still times out while the detached job runs.
        started.notified().await;
        let p_extra = acquire_heavy_job_within(Duration::from_millis(100))
            .await
            .expect("second permit");
        let third = acquire_heavy_job_within(Duration::from_millis(50)).await;
        assert!(
            third.is_err(),
            "third must wait while detached timed-out job still holds a permit"
        );
        drop(p_extra);

        // Let the detached join finish so later tests see a free semaphore.
        tokio::time::sleep(Duration::from_millis(450)).await;
        assert!(finished.load(Ordering::SeqCst));
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn dropped_heavy_call_keeps_permit_until_thread_ends() {
        let _guard = SEM_TEST_LOCK.lock().await;
        let started = Arc::new(tokio::sync::Notify::new());
        let started2 = started.clone();
        let finished = Arc::new(AtomicBool::new(false));
        let finished2 = finished.clone();
        let block_for = Duration::from_millis(400);

        let task = tokio::spawn(async move {
            let _ = run_heavy_blocking(Duration::from_secs(30), move || {
                started2.notify_one();
                std::thread::sleep(block_for);
                finished2.store(true, Ordering::SeqCst);
                Ok::<_, anyhow::Error>(())
            })
            .await;
        });
        started.notified().await;
        task.abort();
        let _ = task.await;

        let p_extra = acquire_heavy_job_within(Duration::from_millis(100))
            .await
            .expect("second permit");
        let third = acquire_heavy_job_within(Duration::from_millis(50)).await;
        assert!(
            third.is_err(),
            "dropped caller must keep the permit until PDFium finishes"
        );
        drop(p_extra);
        tokio::time::sleep(Duration::from_millis(500)).await;
        assert!(finished.load(Ordering::SeqCst));
    }

    struct ScriptedBody {
        chunks: std::vec::IntoIter<axum::body::Bytes>,
        exact: Option<u64>,
        polled: std::sync::Arc<AtomicBool>,
    }

    impl http_body::Body for ScriptedBody {
        type Data = axum::body::Bytes;
        type Error = std::convert::Infallible;

        fn poll_frame(
            self: std::pin::Pin<&mut Self>,
            _cx: &mut std::task::Context<'_>,
        ) -> std::task::Poll<Option<Result<http_body::Frame<Self::Data>, Self::Error>>> {
            let this = self.get_mut();
            this.polled.store(true, Ordering::SeqCst);
            let next = this.chunks.next();
            std::task::Poll::Ready(next.map(|chunk| Ok(http_body::Frame::data(chunk))))
        }

        fn size_hint(&self) -> http_body::SizeHint {
            match self.exact {
                Some(n) => http_body::SizeHint::with_exact(n),
                None => http_body::SizeHint::new(),
            }
        }
    }

    fn scripted_response(
        chunks: Vec<axum::body::Bytes>,
        exact: Option<u64>,
        content_length: Option<u64>,
        polled: &std::sync::Arc<AtomicBool>,
    ) -> reqwest::Response {
        let body = reqwest::Body::wrap(ScriptedBody {
            chunks: chunks.into_iter(),
            exact,
            polled: polled.clone(),
        });
        let mut builder = axum::http::Response::builder().status(200);
        if let Some(len) = content_length {
            builder = builder.header(reqwest::header::CONTENT_LENGTH, len.to_string());
        }
        reqwest::Response::from(builder.body(body).expect("body"))
    }

    #[tokio::test]
    async fn remote_body_over_cap_returns_error() {
        assert_eq!(REMOTE_JSON_BODY_LIMIT_BYTES, 8 * 1024 * 1024);

        let marker = "MARKER-BODY-SHOULD-NOT-LEAK";
        let polled = std::sync::Arc::new(AtomicBool::new(false));
        let hinted = scripted_response(
            vec![axum::body::Bytes::from_static(b"nope")],
            Some(64),
            None,
            &polled,
        );
        assert_eq!(hinted.content_length(), Some(64));
        assert!(hinted.headers().get(reqwest::header::CONTENT_LENGTH).is_none());
        let err = read_capped_body(hinted, 8).await.expect_err("hint over cap");
        assert!(matches!(err, CappedBodyError::TooLarge));
        assert!(!err.to_string().contains(marker));
        assert!(
            !polled.load(Ordering::SeqCst),
            "Content-Length over cap must not read the body"
        );

        let polled = std::sync::Arc::new(AtomicBool::new(false));
        let header_only = scripted_response(
            vec![axum::body::Bytes::from(marker.as_bytes().to_vec())],
            None,
            Some(9_000_000),
            &polled,
        );
        assert!(header_only.content_length().is_none());
        let err = read_capped_body(header_only, 8)
            .await
            .expect_err("header over cap");
        assert!(matches!(err, CappedBodyError::TooLarge));
        assert!(!err.to_string().contains(marker));
        assert!(
            !polled.load(Ordering::SeqCst),
            "header over cap must not read the body"
        );

        let mut over = b"01234567".to_vec();
        over.extend_from_slice(marker.as_bytes());
        let chunked = scripted_response(
            vec![
                axum::body::Bytes::from_static(b"0123"),
                axum::body::Bytes::from(over),
            ],
            None,
            None,
            &std::sync::Arc::new(AtomicBool::new(false)),
        );
        assert!(chunked.content_length().is_none());
        assert!(chunked
            .headers()
            .get(reqwest::header::CONTENT_LENGTH)
            .is_none());
        let err = read_capped_body(chunked, 8)
            .await
            .expect_err("chunked over cap");
        assert!(matches!(err, CappedBodyError::TooLarge));
        assert!(
            !err.to_string().contains(marker),
            "error must not include the body: {err}"
        );

        let ok = scripted_response(
            vec![
                axum::body::Bytes::from_static(b"0123"),
                axum::body::Bytes::from_static(b"4567"),
            ],
            None,
            None,
            &std::sync::Arc::new(AtomicBool::new(false)),
        );
        let got = read_capped_body(ok, 8).await.expect("exact cap is allowed");
        assert_eq!(got, b"01234567");
    }
}
