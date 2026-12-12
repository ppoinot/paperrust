//! Read a PDF with PdfCraft 0.21.0 and keep each word's box.
//!
//! The French reading uses the installed `tesseract` program (`fra`). An unknown
//! language is refused here. PdfCraft would otherwise silently read English.
//! Pages that already contain text keep that text. Their boxes come from the
//! same engine, so the viewer can highlight them.

use std::path::Path;
use std::sync::Arc;

use serde::Serialize;

const MAX_PAGES: usize = 50;
const MAX_WORDS_PER_PAGE: usize = 4_000;
const MAX_PAGE_TEXT: usize = 200_000;

#[derive(Debug)]
pub enum ReadError {
    /// The French program, or its French data, is not installed.
    FrenchUnavailable,
    /// The file is too large or could not be read. The caller keeps the old path.
    Failed(String),
}

#[derive(Debug, Clone, Serialize)]
pub struct WordBox {
    pub t: String,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

#[derive(Debug, Clone)]
pub struct PageWords {
    pub page: i32,
    pub words: Vec<WordBox>,
}

#[derive(Debug)]
pub struct ReadOutcome {
    pub bytes: Vec<u8>,
    pub changed: bool,
    pub pages: Vec<PageWords>,
    pub text: String,
}

/// ISO key and tessdata name. PdfCraft only accepts the ISO key. The tessdata
/// name (`fra`) is for the installed-language check. An unlisted value is
/// refused. PdfCraft would otherwise read it as English.
fn listed_language(language: &str) -> Option<(&'static str, &'static str)> {
    let code = language.trim().to_ascii_lowercase();
    pdfcraft_ocr::tesseract::LANGUAGE_CODES
        .iter()
        .copied()
        .find(|(key, tess)| *key == code || *tess == code)
}

pub fn tess_language(language: &str) -> Option<&'static str> {
    listed_language(language).map(|(_, tess)| tess)
}

fn engine_language(language: &str) -> Option<&'static str> {
    listed_language(language).map(|(key, _)| key)
}

fn executable(path: &str) -> bool {
    let path = Path::new(path);
    path.is_absolute()
        && path.is_file()
        && std::fs::metadata(path)
            .map(|meta| {
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    meta.permissions().mode() & 0o111 != 0
                }
                #[cfg(not(unix))]
                {
                    let _ = meta;
                    true
                }
            })
            .unwrap_or(false)
}

/// The program to run. A set but unusable `PDFCRAFT_TESSERACT` is not replaced
/// by a search of the PATH. PdfCraft fails closed the same way.
fn tesseract_program() -> Option<String> {
    if let Some(configured) = std::env::var_os("PDFCRAFT_TESSERACT") {
        let configured = configured.to_string_lossy();
        let configured = configured.trim();
        return executable(configured).then(|| configured.to_string());
    }
    ["/usr/bin/tesseract", "/usr/local/bin/tesseract"]
        .into_iter()
        .find(|path| executable(path))
        .map(str::to_string)
}

fn round4(value: f32) -> f32 {
    (value * 10_000.0).round() / 10_000.0
}

fn fraction_box(x0: f32, y0: f32, x1: f32, y1: f32, width: f32, height: f32) -> Option<(f32, f32, f32, f32)> {
    if !width.is_finite() || !height.is_finite() || width < 1.0 || height < 1.0 {
        return None;
    }
    let (left, right) = (x0.min(x1), x0.max(x1));
    let (top, bottom) = (y0.min(y1), y0.max(y1));
    if ![left, right, top, bottom].iter().all(|v| v.is_finite()) {
        return None;
    }
    let x = (left / width).clamp(0.0, 1.0);
    let y = (top / height).clamp(0.0, 1.0);
    let w = ((right - left) / width).clamp(0.0, 1.0 - x);
    let h = ((bottom - top) / height).clamp(0.0, 1.0 - y);
    (w >= 0.001 && h >= 0.001).then_some((round4(x), round4(y), round4(w), round4(h)))
}

pub fn words_from_placed(words: &[pdfcraft_ocr::PlacedWord], info: &pdfcraft_render::PageInfo) -> Vec<WordBox> {
    let mut out = Vec::new();
    for word in words {
        let text = word.text.trim();
        if text.is_empty() {
            continue;
        }
        let origin = word.origin;
        let across = word.across;
        let up = word.up;
        let corners = [
            origin,
            [origin[0] + across[0], origin[1] + across[1]],
            [origin[0] + up[0], origin[1] + up[1]],
            [origin[0] + across[0] + up[0], origin[1] + across[1] + up[1]],
        ];
        let mut view = Vec::with_capacity(4);
        for corner in corners {
            if !corner[0].is_finite() || !corner[1].is_finite() {
                view.clear();
                break;
            }
            view.push(info.user_to_view(corner[0] as f32, corner[1] as f32));
        }
        if view.len() != 4 {
            continue;
        }
        let (x0, x1) = view.iter().fold((f32::MAX, f32::MIN), |(lo, hi), p| (lo.min(p[0]), hi.max(p[0])));
        let (y0, y1) = view.iter().fold((f32::MAX, f32::MIN), |(lo, hi), p| (lo.min(p[1]), hi.max(p[1])));
        let Some((x, y, w, h)) = fraction_box(x0, y0, x1, y1, info.width, info.height) else {
            continue;
        };
        out.push(WordBox { t: text.to_string(), x, y, w, h });
        if out.len() >= MAX_WORDS_PER_PAGE {
            break;
        }
    }
    out
}

pub fn words_from_glyphs(page: &pdfcraft_render::PageText, width: f32, height: f32) -> Vec<WordBox> {
    let mut out = Vec::new();
    let mut text = String::new();
    let mut rect: Option<[f32; 4]> = None;
    let mut line: Option<u32> = None;
    let flush = |text: &mut String, rect: &mut Option<[f32; 4]>, out: &mut Vec<WordBox>| {
        let Some(box_) = rect.take() else {
            text.clear();
            return;
        };
        let word = std::mem::take(text);
        let word = word.trim();
        if word.is_empty() {
            return;
        }
        if let Some((x, y, w, h)) = fraction_box(box_[0], box_[1], box_[2], box_[3], width, height) {
            out.push(WordBox { t: word.to_string(), x, y, w, h });
        }
    };
    for (index, glyph) in page.glyphs.iter().enumerate() {
        if out.len() >= MAX_WORDS_PER_PAGE {
            break;
        }
        let glyph_line = page.line_of.get(index).copied();
        let break_before = index > 0 && (page.space_before.get(index).copied().unwrap_or(true) || glyph_line != line);
        if break_before {
            flush(&mut text, &mut rect, &mut out);
        }
        if glyph.text.trim().is_empty() && text.is_empty() {
            line = glyph_line;
            continue;
        }
        text.push_str(&glyph.text);
        let [x0, y0, x1, y1] = glyph.rect;
        rect = Some(match rect {
            Some([a, b, c, d]) => [a.min(x0), b.min(y0), c.max(x1), d.max(y1)],
            None => [x0, y0, x1, y1],
        });
        line = glyph_line;
    }
    flush(&mut text, &mut rect, &mut out);
    out
}

fn sort_words(words: &mut [WordBox]) {
    words.sort_by(|a, b| a.y.total_cmp(&b.y).then(a.x.total_cmp(&b.x)));
}

fn join_words(words: &[WordBox]) -> String {
    let mut out = String::new();
    let mut previous: Option<&WordBox> = None;
    for word in words {
        if let Some(prev) = previous {
            let same_line = (word.y - prev.y).abs() <= (prev.h.max(word.h) * 0.6).max(0.004);
            out.push(if same_line { ' ' } else { '\n' });
        }
        out.push_str(&word.t);
        previous = Some(word);
        if out.len() >= MAX_PAGE_TEXT {
            break;
        }
    }
    out
}

pub fn read_pdf(bytes: &[u8], language: &str) -> Result<ReadOutcome, ReadError> {
    let Some(engine_lang) = engine_language(language) else {
        return Err(ReadError::FrenchUnavailable);
    };
    let Some(tess) = tess_language(language) else {
        return Err(ReadError::FrenchUnavailable);
    };
    let Some(program) = tesseract_program() else {
        return Err(ReadError::FrenchUnavailable);
    };
    let bytes = Arc::new(bytes.to_vec());
    let info = pdfcraft_render::inspect(Arc::clone(&bytes), None).map_err(|err| ReadError::Failed(err.to_string()))?;
    if info.pages.is_empty() || info.pages.len() > MAX_PAGES {
        return Err(ReadError::Failed("page count is outside the reading limit".into()));
    }
    let settings = pdfcraft_engine::ocr::OcrSettings {
        language: engine_lang.to_string(),
        engine: pdfcraft_engine::ocr::EngineChoice::Tesseract,
        skip_text_pages: true,
        skip_text_files: false,
        native_text_only: true,
        force_ocr: false,
        tesseract_path: Some(program),
        ..pdfcraft_engine::ocr::OcrSettings::default()
    };
    let recognizers = pdfcraft_engine::ocr::recognizers(&settings).map_err(|_| ReadError::FrenchUnavailable)?;
    let installed = recognizers.primary.languages();
    if !installed.iter().any(|(code, _)| code.as_str() == tess) {
        return Err(ReadError::FrenchUnavailable);
    }
    let found = pdfcraft_engine::ocr::recognize_file("document.pdf", Arc::clone(&bytes), None, settings, &recognizers, false, |_, _| true)
        .map_err(|err| ReadError::Failed(err))?;
    let mut renderer = pdfcraft_render::PageRenderer::new(Arc::clone(&found.bytes), pdfcraft_render::RenderConfig::default());
    let mut pages = Vec::with_capacity(info.pages.len());
    let mut document_text = String::new();
    for (index, page_info) in info.pages.iter().enumerate() {
        let recognized = found.pages.iter().find(|page| page.page == index);
        let mut words = recognized.map(|page| words_from_placed(&page.words, page_info)).unwrap_or_default();
        let mut own = String::new();
        if recognized.map(|page| page.words.is_empty()).unwrap_or(true) {
            let rendered = renderer.render(pdfcraft_render::RenderRequest {
                page: index,
                kind: pdfcraft_render::RequestKind::Text,
                scale: 1.0,
                ..pdfcraft_render::RenderRequest::default()
            });
            if let Some(text) = rendered.text {
                own = text.plain_text();
                words.extend(words_from_glyphs(text.as_ref(), page_info.width, page_info.height));
            }
        }
        sort_words(&mut words);
        let text = if !own.trim().is_empty() && recognized.map(|page| page.words.is_empty()).unwrap_or(true) {
            own
        } else if own.trim().is_empty() {
            join_words(&words)
        } else {
            let extra = join_words(&words);
            if extra.is_empty() { own } else { format!("{own}\n{extra}") }
        };
        let text: String = text.chars().take(MAX_PAGE_TEXT).collect();
        if !document_text.is_empty() && !text.is_empty() {
            document_text.push_str("\n\n");
        }
        document_text.push_str(text.trim());
        if document_text.len() >= MAX_PAGE_TEXT {
            document_text.truncate(MAX_PAGE_TEXT);
        }
        pages.push(PageWords { page: (index as i32) + 1, words });
    }
    let changed = found.bytes.as_slice() != bytes.as_slice();
    let stored = if changed { found.bytes.as_ref().clone() } else { bytes.as_ref().clone() };
    Ok(ReadOutcome { bytes: stored, changed, pages, text: document_text })
}

pub async fn ensure_schema(pool: &sqlx::PgPool) -> anyhow::Result<()> {
    sqlx::query(
        r#"create table if not exists document_page_words (
            document_id int not null references documents(id) on delete cascade,
            page int not null,
            words jsonb not null,
            primary key (document_id, page)
        )"#,
    )
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn store_page_words(pool: &sqlx::PgPool, document_id: i32, pages: &[PageWords]) -> anyhow::Result<()> {
    let mut tx = pool.begin().await?;
    sqlx::query("delete from document_page_words where document_id = $1")
        .bind(document_id)
        .execute(&mut *tx)
        .await?;
    for page in pages {
        if page.words.is_empty() {
            continue;
        }
        let json = serde_json::to_string(&page.words)?;
        sqlx::query(
            r#"insert into document_page_words (document_id, page, words)
               values ($1, $2, $3::jsonb)"#,
        )
        .bind(document_id)
        .bind(page.page)
        .bind(json)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn load_page_words(pool: &sqlx::PgPool, document_id: i32, page: i32) -> anyhow::Result<serde_json::Value> {
    let raw: Option<String> = sqlx::query_scalar(
        "select words::text from document_page_words where document_id = $1 and page = $2",
    )
    .bind(document_id)
    .bind(page)
    .fetch_optional(pool)
    .await?;
    Ok(raw
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_else(|| serde_json::json!([])))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn french_is_fra_and_unknown_languages_are_refused() {
        assert_eq!(tess_language("fr"), Some("fra"));
        assert_eq!(tess_language(" FRA "), Some("fra"));
        assert_eq!(engine_language(" FRA "), Some("fr"));
        assert_eq!(engine_language("fr"), Some("fr"));
        assert_eq!(tess_language("klingon"), None);
        assert_eq!(engine_language("klingon"), None);
        assert_eq!(tess_language(""), None);
        assert_eq!(tess_language("en"), Some("eng"));
        assert_eq!(engine_language("eng"), Some("en"));
    }

    #[test]
    fn glyphs_on_one_line_become_one_box_per_word() {
        let glyph = |text: &str, x0: f32, x1: f32| pdfcraft_render::TextGlyph {
            text: text.into(),
            rect: [x0, 10.0, x1, 20.0],
            quad: [[0.0; 2]; 4],
            direction: [1.0, 0.0],
        };
        let page = pdfcraft_render::PageText {
            glyphs: vec![glyph("Bo", 10.0, 24.0), glyph("n", 24.0, 32.0), glyph("jour", 40.0, 70.0)],
            line_of: vec![0, 0, 0],
            space_before: vec![false, false, true],
            truncated: false,
        };
        let words = words_from_glyphs(&page, 100.0, 200.0);
        assert_eq!(words.len(), 2);
        assert_eq!(words[0].t, "Bon");
        assert_eq!(words[1].t, "jour");
        assert!(words[0].x < words[1].x);
    }
}
