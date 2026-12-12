//! Document shares.
//!
//! Two kinds, both read-only and revocable:
//! - `user`: an Authentik account, matched on the email claim after login.
//!   The person does not need a Paperrust row yet.
//! - `link`: an unguessable URL for someone outside Authentik. Optional
//!   password (Argon2id) and optional expiry. The raw token is returned once
//!   and only its SHA-256 is stored.

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::http::header::{CACHE_CONTROL, CONTENT_DISPOSITION, CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::{DateTime, Duration, Utc};
use rand::Rng;
use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::{PgPool, Row};

const TOKEN_BYTES: usize = 32;
const MAX_ACTIVE_SHARES: i64 = 20;
const MAX_LABEL_CHARS: usize = 80;
const MIN_PASSWORD_CHARS: usize = 8;
const MAX_PASSWORD_CHARS: usize = 128;
const MAX_EXPIRES_DAYS: i32 = 365;
const UNLOCK_COOKIE: &str = "pr_share";
const UNLOCK_TTL_SECS: i64 = 60 * 60 * 12;
const LINK_DEFAULT_DAYS: i32 = 30;

pub async fn ensure_schema(pool: &PgPool) -> anyhow::Result<()> {
    sqlx::query(
        r#"create table if not exists document_shares (
            id serial primary key,
            document_id int not null references documents(id) on delete cascade,
            owner_id int not null references users(id) on delete cascade,
            kind text not null check (kind in ('user', 'link')),
            grantee_email text,
            token_hash bytea,
            token_prefix text,
            password_hash text,
            label text,
            expires_at timestamptz,
            revoked_at timestamptz,
            created_at timestamptz not null default now(),
            last_used_at timestamptz,
            check (
                (kind = 'user' and grantee_email is not null and token_hash is null)
                or
                (kind = 'link' and grantee_email is null and token_hash is not null)
            )
        )"#,
    )
    .execute(pool)
    .await?;
    for stmt in [
        "create unique index if not exists document_shares_token_hash on document_shares (token_hash) where token_hash is not null",
        "create unique index if not exists document_shares_user_active on document_shares (document_id, grantee_email) where kind = 'user' and revoked_at is null",
        "create index if not exists document_shares_owner_doc on document_shares (owner_id, document_id)",
        "create index if not exists document_shares_grantee_active on document_shares (grantee_email) where kind = 'user' and revoked_at is null",
    ] {
        sqlx::query(stmt).execute(pool).await?;
    }
    Ok(())
}

#[derive(Debug)]
pub enum WriteError {
    NotFound,
    Invalid(&'static str),
    Db(sqlx::Error),
}

impl From<sqlx::Error> for WriteError {
    fn from(value: sqlx::Error) -> Self {
        Self::Db(value)
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShareView {
    pub id: i32,
    pub kind: String,
    pub email: Option<String>,
    pub label: Option<String>,
    pub has_password: bool,
    pub expires_at: Option<String>,
    pub revoked_at: Option<String>,
    pub created_at: String,
    pub token_prefix: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InboxItem {
    pub id: i32,
    pub title: String,
    pub created_date: Option<String>,
    pub original_filename: Option<String>,
    pub mime_type: String,
    pub page_count: i32,
    pub shared_at: String,
    pub owner_name: String,
    pub expires_at: Option<String>,
}

#[derive(Debug)]
pub struct CreateShare {
    pub kind: String,
    pub email: Option<String>,
    pub label: Option<String>,
    pub password: Option<String>,
    /// `None` keeps the kind default (links: 30 days, users: no expiry).
    /// `Some(0)` means no expiry. Otherwise 1..=365.
    pub expires_in_days: Option<i32>,
}

/// Password change on an existing share. `Keep` leaves the hash as it is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PasswordPatch {
    Keep,
    Clear,
    Set(String),
}

/// Fields omitted stay as they are. An empty label clears it.
/// `expires_in_days`: `Some(0)` clears the expiry, `Some(1..=365)` restarts it from now.
#[derive(Debug)]
pub struct SharePatch {
    pub label: Option<Option<String>>,
    pub password: PasswordPatch,
    pub expires_in_days: Option<i32>,
}

impl SharePatch {
    pub fn is_empty(&self) -> bool {
        self.label.is_none()
            && matches!(self.password, PasswordPatch::Keep)
            && self.expires_in_days.is_none()
    }
}

pub fn normalize_email(raw: &str) -> Option<String> {
    let email = raw.trim().to_lowercase();
    if email.len() < 3 || email.len() > 254 || email.chars().any(char::is_whitespace) {
        return None;
    }
    let (local, domain) = email.split_once('@')?;
    if local.is_empty() || domain.is_empty() || !domain.contains('.') || email.matches('@').count() != 1 {
        return None;
    }
    if !email.chars().all(|c| c.is_ascii_graphic()) {
        return None;
    }
    Some(email)
}

pub fn valid_share_token(token: &str) -> bool {
    token.len() == 43
        && token
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Origin copied into a share link. Exact host in `PAPERRUST_PUBLIC_URLS`,
/// otherwise the first configured origin. No hostname is built in.
pub fn share_link_origin(host: &str) -> String {
    crate::auth::app_origin_for(host)
}

fn expiry_from_days(days: i32) -> Result<Option<DateTime<Utc>>, &'static str> {
    if days == 0 {
        return Ok(None);
    }
    if !(1..=MAX_EXPIRES_DAYS).contains(&days) {
        return Err("L'expiration doit être entre 1 et 365 jours, ou 0 pour aucune.");
    }
    Ok(Some(Utc::now() + Duration::days(i64::from(days))))
}

fn expires_at(kind: &str, days: Option<i32>) -> Result<Option<DateTime<Utc>>, &'static str> {
    let days = match days {
        Some(n) => n,
        None if kind == "link" => LINK_DEFAULT_DAYS,
        None => return Ok(None),
    };
    expiry_from_days(days)
}

/// Empty or whitespace clears the label. Anything longer than 80 characters is rejected.
pub fn normalize_link_label(raw: &str) -> Result<Option<String>, &'static str> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.chars().count() > MAX_LABEL_CHARS {
        return Err("Le libellé est trop long (80 caractères).");
    }
    Ok(Some(trimmed.to_string()))
}

async fn hash_password(password: &str) -> Result<String, &'static str> {
    let chars = password.chars().count();
    if !(MIN_PASSWORD_CHARS..=MAX_PASSWORD_CHARS).contains(&chars) {
        return Err("Le mot de passe doit faire entre 8 et 128 caractères.");
    }
    let password = password.to_owned();
    tokio::task::spawn_blocking(move || {
        let salt = SaltString::generate(&mut OsRng);
        Argon2::default()
            .hash_password(password.as_bytes(), &salt)
            .map(|h| h.to_string())
            .map_err(|_| "Impossible d'enregistrer le mot de passe.")
    })
    .await
    .map_err(|_| "Impossible d'enregistrer le mot de passe.")?
}

async fn password_matches(password: &str, hash: &str) -> Result<bool, sqlx::Error> {
    if password.chars().count() > MAX_PASSWORD_CHARS {
        return Ok(false);
    }
    let password = password.to_owned();
    let hash = hash.to_owned();
    tokio::task::spawn_blocking(move || {
        let Ok(parsed) = PasswordHash::new(&hash) else {
            return false;
        };
        Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok()
    })
    .await
    .map_err(|_| sqlx::Error::Protocol("Vérification du mot de passe interrompue.".into()))
}

fn new_token() -> String {
    let mut buf = [0u8; TOKEN_BYTES];
    rand::rng().fill_bytes(&mut buf);
    URL_SAFE_NO_PAD.encode(buf)
}

fn token_hash(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

fn rfc3339(ts: Option<DateTime<Utc>>) -> Option<String> {
    ts.map(|t| t.to_rfc3339())
}

fn view_from_row(row: &sqlx::postgres::PgRow, url: Option<String>) -> ShareView {
    let expires_at: Option<DateTime<Utc>> = row.get("expires_at");
    let revoked_at: Option<DateTime<Utc>> = row.get("revoked_at");
    let created_at: DateTime<Utc> = row.get("created_at");
    let password_hash: Option<String> = row.get("password_hash");
    ShareView {
        id: row.get("id"),
        kind: row.get("kind"),
        email: row.get("grantee_email"),
        label: row.get("label"),
        has_password: password_hash.is_some(),
        expires_at: rfc3339(expires_at),
        revoked_at: rfc3339(revoked_at),
        created_at: created_at.to_rfc3339(),
        token_prefix: row.get("token_prefix"),
        url,
    }
}

const SHARE_COLS: &str = "id, kind, grantee_email, label, password_hash, token_prefix, expires_at, revoked_at, created_at";

async fn active_count(pool: &PgPool, document_id: i32, owner_id: i32) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar(
        "select count(*)::bigint from document_shares where document_id = $1 and owner_id = $2 and revoked_at is null",
    )
    .bind(document_id)
    .bind(owner_id)
    .fetch_one(pool)
    .await
}

async fn owner_document_state(pool: &PgPool, document_id: i32, owner_id: i32) -> Result<Option<bool>, sqlx::Error> {
    // Some(true) = in trash. None = not this owner's document.
    let row = sqlx::query(
        "select deleted_at is not null as trashed from documents where id = $1 and owner_id = $2",
    )
    .bind(document_id)
    .bind(owner_id)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(|r| r.get::<bool, _>("trashed")))
}

pub async fn create(
    pool: &PgPool,
    owner_id: i32,
    owner_email: &str,
    document_id: i32,
    input: CreateShare,
    origin: &str,
) -> Result<ShareView, WriteError> {
    let Some(trashed) = owner_document_state(pool, document_id, owner_id).await? else {
        return Err(WriteError::NotFound);
    };
    if trashed {
        return Err(WriteError::Invalid(
            "Restaurez le document avant de le partager.",
        ));
    }
    let kind = input.kind.as_str();
    if kind != "user" && kind != "link" {
        return Err(WriteError::Invalid("Type de partage inconnu."));
    }
    let expires = expires_at(kind, input.expires_in_days).map_err(WriteError::Invalid)?;

    if kind == "user" {
        let Some(email) = input.email.as_deref().and_then(normalize_email) else {
            return Err(WriteError::Invalid(
                "Indiquez l'adresse e-mail du contact.",
            ));
        };
        if Some(email.as_str()) == normalize_email(owner_email).as_deref() {
            return Err(WriteError::Invalid("Cette adresse est la vôtre."));
        }
        let existing = sqlx::query(&format!(
            "select {SHARE_COLS} from document_shares where document_id = $1 and owner_id = $2 and kind = 'user' and grantee_email = $3 and revoked_at is null"
        ))
        .bind(document_id)
        .bind(owner_id)
        .bind(&email)
        .fetch_optional(pool)
        .await?;
        if let Some(row) = existing {
            sqlx::query("update document_shares set expires_at = $1 where id = $2")
                .bind(expires)
                .bind(row.get::<i32, _>("id"))
                .execute(pool)
                .await?;
            let row = sqlx::query(&format!("select {SHARE_COLS} from document_shares where id = $1"))
                .bind(row.get::<i32, _>("id"))
                .fetch_one(pool)
                .await?;
            return Ok(view_from_row(&row, None));
        }
        if active_count(pool, document_id, owner_id).await? >= MAX_ACTIVE_SHARES {
            return Err(WriteError::Invalid(
                "Trop de partages actifs sur ce document (20).",
            ));
        }
        let row = sqlx::query(&format!(
            r#"insert into document_shares (document_id, owner_id, kind, grantee_email, expires_at)
               values ($1, $2, 'user', $3, $4)
               returning {SHARE_COLS}"#
        ))
        .bind(document_id)
        .bind(owner_id)
        .bind(&email)
        .bind(expires)
        .fetch_one(pool)
        .await?;
        return Ok(view_from_row(&row, None));
    }

    let label = match input.label.as_deref() {
        Some(raw) => normalize_link_label(raw).map_err(WriteError::Invalid)?,
        None => None,
    };
    let password_hash = match input.password.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(password) => Some(hash_password(password).await.map_err(WriteError::Invalid)?),
        None => None,
    };
    if active_count(pool, document_id, owner_id).await? >= MAX_ACTIVE_SHARES {
        return Err(WriteError::Invalid(
            "Trop de partages actifs sur ce document (20).",
        ));
    }
    let token = new_token();
    let prefix: String = token.chars().take(6).collect();
    let row = sqlx::query(&format!(
        r#"insert into document_shares
           (document_id, owner_id, kind, token_hash, token_prefix, password_hash, label, expires_at)
           values ($1, $2, 'link', $3, $4, $5, $6, $7)
           returning {SHARE_COLS}"#
    ))
    .bind(document_id)
    .bind(owner_id)
    .bind(token_hash(&token))
    .bind(&prefix)
    .bind(&password_hash)
    .bind(&label)
    .bind(expires)
    .fetch_one(pool)
    .await?;
    let url = format!("{origin}/s/{token}");
    Ok(view_from_row(&row, Some(url)))
}

pub async fn list(pool: &PgPool, owner_id: i32, document_id: i32) -> Result<Option<Vec<ShareView>>, sqlx::Error> {
    let Some(trashed) = owner_document_state(pool, document_id, owner_id).await? else {
        return Ok(None);
    };
    let _ = trashed;
    let rows = sqlx::query(&format!(
        "select {SHARE_COLS} from document_shares where document_id = $1 and owner_id = $2 order by created_at desc, id desc"
    ))
    .bind(document_id)
    .bind(owner_id)
    .fetch_all(pool)
    .await?;
    Ok(Some(rows.iter().map(|r| view_from_row(r, None)).collect()))
}

pub async fn revoke(pool: &PgPool, owner_id: i32, document_id: i32, share_id: i32) -> Result<bool, sqlx::Error> {
    let res = sqlx::query(
        r#"update document_shares
           set revoked_at = now()
           where id = $1 and document_id = $2 and owner_id = $3 and revoked_at is null"#,
    )
    .bind(share_id)
    .bind(document_id)
    .bind(owner_id)
    .execute(pool)
    .await?;
    Ok(res.rows_affected() > 0)
}

/// Changes a live share owned by `owner_id`. The link token is not rotated and
/// is not returned again. A user grant only accepts a new expiry.
pub async fn update(
    pool: &PgPool,
    owner_id: i32,
    document_id: i32,
    share_id: i32,
    patch: SharePatch,
) -> Result<ShareView, WriteError> {
    if patch.is_empty() {
        return Err(WriteError::Invalid("Rien à modifier."));
    }
    let Some(trashed) = owner_document_state(pool, document_id, owner_id).await? else {
        return Err(WriteError::NotFound);
    };
    if trashed {
        return Err(WriteError::Invalid(
            "Restaurez le document avant de modifier le partage.",
        ));
    }
    let row = sqlx::query(&format!(
        "select {SHARE_COLS} from document_shares where id = $1 and document_id = $2 and owner_id = $3 and revoked_at is null"
    ))
    .bind(share_id)
    .bind(document_id)
    .bind(owner_id)
    .fetch_optional(pool)
    .await?;
    let Some(row) = row else {
        return Err(WriteError::NotFound);
    };
    let kind: String = row.get("kind");
    if kind != "link"
        && (patch.label.is_some() || !matches!(patch.password, PasswordPatch::Keep))
    {
        return Err(WriteError::Invalid(
            "Un partage par compte se modifie seulement par son expiration.",
        ));
    }
    let label = match patch.label {
        None => row.get("label"),
        Some(next) => match next {
            None => None,
            Some(text) => normalize_link_label(&text).map_err(WriteError::Invalid)?,
        },
    };
    let password_hash = match patch.password {
        PasswordPatch::Keep => row.get("password_hash"),
        PasswordPatch::Clear => None,
        PasswordPatch::Set(password) => {
            Some(hash_password(&password).await.map_err(WriteError::Invalid)?)
        }
    };
    let expires = match patch.expires_in_days {
        None => row.get("expires_at"),
        Some(days) => expiry_from_days(days).map_err(WriteError::Invalid)?,
    };
    let row = sqlx::query(&format!(
        r#"update document_shares
           set label = $1, password_hash = $2, expires_at = $3
           where id = $4 and document_id = $5 and owner_id = $6 and revoked_at is null
           returning {SHARE_COLS}"#
    ))
    .bind(&label)
    .bind(&password_hash)
    .bind(expires)
    .bind(share_id)
    .bind(document_id)
    .bind(owner_id)
    .fetch_optional(pool)
    .await?;
    let Some(row) = row else {
        return Err(WriteError::NotFound);
    };
    Ok(view_from_row(&row, None))
}

/// Storage owner of a live user-grant, so file/preview queries can keep their
/// `owner_id` predicate. `None` when the caller has no active grant.
pub async fn grantee_storage_owner(pool: &PgPool, document_id: i32, email: &str) -> Result<Option<i32>, sqlx::Error> {
    let Some(email) = normalize_email(email) else {
        return Ok(None);
    };
    let id: Option<i32> = sqlx::query_scalar(
        r#"select d.owner_id
           from document_shares s
           join documents d on d.id = s.document_id and d.owner_id = s.owner_id
           where s.document_id = $1
             and s.kind = 'user'
             and s.revoked_at is null
             and (s.expires_at is null or s.expires_at > now())
             and s.grantee_email = $2
             and d.deleted_at is null"#,
    )
    .bind(document_id)
    .bind(email)
    .fetch_optional(pool)
    .await?;
    Ok(id)
}

pub fn redact_for_grantee(doc: &mut crate::models::DocumentDetail) {
    doc.access = "shared".into();
    doc.item.content.clear();
    doc.notes.clear();
    doc.history.clear();
    doc.custom_values.clear();
}

pub async fn inbox(pool: &PgPool, email: &str) -> Result<Vec<InboxItem>, sqlx::Error> {
    let Some(email) = normalize_email(email) else {
        return Ok(vec![]);
    };
    let rows = sqlx::query(
        r#"select d.id, d.title, d.created_date::text as created_date, d.original_filename,
                  d.mime_type, d.page_count, s.created_at, s.expires_at, u.name as owner_name
           from document_shares s
           join documents d on d.id = s.document_id and d.owner_id = s.owner_id
           join users u on u.id = s.owner_id
           where s.kind = 'user'
             and s.revoked_at is null
             and (s.expires_at is null or s.expires_at > now())
             and s.grantee_email = $1
             and d.deleted_at is null
           order by s.created_at desc, d.id desc"#,
    )
    .bind(email)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|r| {
            let created_at: DateTime<Utc> = r.get("created_at");
            let expires_at: Option<DateTime<Utc>> = r.get("expires_at");
            InboxItem {
                id: r.get("id"),
                title: r.get("title"),
                created_date: r.get("created_date"),
                original_filename: r.get("original_filename"),
                mime_type: r.get("mime_type"),
                page_count: r.get("page_count"),
                shared_at: created_at.to_rfc3339(),
                owner_name: r.get("owner_name"),
                expires_at: rfc3339(expires_at),
            }
        })
        .collect())
}

struct ResolvedLink {
    share_id: i32,
    document_id: i32,
    owner_id: i32,
    title: String,
    filename: Option<String>,
    mime_type: String,
    has_rendition: bool,
    expires_at: Option<DateTime<Utc>>,
    label: Option<String>,
    password_hash: Option<String>,
}

async fn resolve_link(pool: &PgPool, token: &str) -> Result<Option<ResolvedLink>, sqlx::Error> {
    if !valid_share_token(token) {
        return Ok(None);
    }
    let row = sqlx::query(
        r#"select s.id as share_id, s.password_hash, s.expires_at, s.label,
                  d.id as document_id, d.owner_id, d.title, d.original_filename, d.mime_type,
                  (d.rendition_pdf is not null and octet_length(d.rendition_pdf) > 0) as has_rendition
           from document_shares s
           join documents d on d.id = s.document_id and d.owner_id = s.owner_id
           where s.kind = 'link'
             and s.token_hash = $1
             and s.revoked_at is null
             and (s.expires_at is null or s.expires_at > now())
             and d.deleted_at is null"#,
    )
    .bind(token_hash(token))
    .fetch_optional(pool)
    .await?;
    Ok(row.map(|r| ResolvedLink {
        share_id: r.get("share_id"),
        document_id: r.get("document_id"),
        owner_id: r.get("owner_id"),
        title: r.get("title"),
        filename: r.get("original_filename"),
        mime_type: r.get("mime_type"),
        has_rendition: r.get("has_rendition"),
        expires_at: r.get("expires_at"),
        label: r.get("label"),
        password_hash: r.get("password_hash"),
    }))
}

async fn touch(pool: &PgPool, share_id: i32) {
    let _ = sqlx::query("update document_shares set last_used_at = now() where id = $1")
        .bind(share_id)
        .execute(pool)
        .await;
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> [u8; 32] {
    const BLOCK: usize = 64;
    let mut key_block = [0u8; BLOCK];
    if key.len() > BLOCK {
        let d = Sha256::digest(key);
        key_block[..32].copy_from_slice(&d);
    } else {
        key_block[..key.len()].copy_from_slice(key);
    }
    let mut ipad = [0x36u8; BLOCK];
    let mut opad = [0x5cu8; BLOCK];
    for i in 0..BLOCK {
        ipad[i] ^= key_block[i];
        opad[i] ^= key_block[i];
    }
    let mut inner = Sha256::new();
    inner.update(ipad);
    inner.update(data);
    let inner_hash = inner.finalize();
    let mut outer = Sha256::new();
    outer.update(opad);
    outer.update(inner_hash);
    let out = outer.finalize();
    let mut arr = [0u8; 32];
    arr.copy_from_slice(&out);
    arr
}

fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut r = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        r |= x ^ y;
    }
    r == 0
}

pub fn sign_unlock(secret: &str, share_id: i32, exp: i64, token: &str) -> String {
    let body = format!("v1.{share_id}.{exp}");
    let mac = hmac_sha256(secret.as_bytes(), format!("{body}.{token}").as_bytes());
    format!("{body}.{}", URL_SAFE_NO_PAD.encode(mac))
}

pub fn unlock_cookie_valid(secret: &str, cookie: &str, share_id: i32, token: &str, now: i64) -> bool {
    let mut parts = cookie.split('.');
    let (Some(ver), Some(id), Some(exp), Some(sig), None) = (
        parts.next(),
        parts.next(),
        parts.next(),
        parts.next(),
        parts.next(),
    ) else {
        return false;
    };
    if ver != "v1" || id != share_id.to_string() {
        return false;
    }
    let Ok(exp) = exp.parse::<i64>() else {
        return false;
    };
    if exp <= now {
        return false;
    }
    let Ok(got) = URL_SAFE_NO_PAD.decode(sig) else {
        return false;
    };
    let expected = hmac_sha256(
        secret.as_bytes(),
        format!("v1.{share_id}.{exp}.{token}").as_bytes(),
    );
    ct_eq(&expected, &got)
}

fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get(COOKIE)?.to_str().ok()?;
    let prefix = format!("{name}=");
    for part in raw.split(';') {
        let part = part.trim();
        if let Some(v) = part.strip_prefix(&prefix) {
            if !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    None
}

fn html_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

fn page(status: StatusCode, title: &str, body: &str) -> Response {
    let title = html_escape(title);
    let html = format!(
        r#"<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>{title}</title>
<style>
  :root {{ color-scheme: light; }}
  body {{ margin: 0; font: 16px/1.45 system-ui, sans-serif; background: #f4f1ea; color: #1c1915; }}
  main {{ max-width: 920px; margin: 0 auto; padding: 28px 16px 48px; }}
  h1 {{ font-size: 1.35rem; font-weight: 560; margin: 0 0 8px; }}
  p {{ margin: 0 0 12px; color: #4a453d; }}
  form {{ display: flex; gap: 8px; flex-wrap: wrap; margin-top: 16px; }}
  input {{ font: inherit; padding: 10px 12px; border: 1px solid #d9d3c7; border-radius: 8px; min-width: 16rem; }}
  button, a.btn {{ font: inherit; background: #1c1915; color: #f4f1ea; border: 0; border-radius: 8px; padding: 10px 14px; text-decoration: none; }}
  iframe, img.file {{ width: 100%; min-height: 75vh; border: 0; background: white; border-radius: 12px; }}
  .row {{ display: flex; justify-content: space-between; gap: 12px; align-items: end; margin-bottom: 14px; }}
</style>
</head>
<body>
<main>
{body}
</main>
</body>
</html>"#
    );
    let mut res = (status, [(CONTENT_TYPE, "text/html; charset=utf-8")], html).into_response();
    let h = res.headers_mut();
    h.insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    h.insert(
        axum::http::header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    h.insert(
        axum::http::header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(
            "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        ),
    );
    h.insert(
        axum::http::header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    res
}

fn invalid_link() -> Response {
    page(
        StatusCode::NOT_FOUND,
        "Lien invalide",
        "<h1>Ce lien n'est pas valable</h1><p>Il a peut-être été révoqué, ou il a expiré.</p>",
    )
}

fn password_form(token: &str, error: Option<&str>, locked: bool) -> Response {
    let err = error
        .map(|m| format!("<p>{}</p>", html_escape(m)))
        .unwrap_or_default();
    let token = html_escape(token);
    page(
        if locked {
            StatusCode::TOO_MANY_REQUESTS
        } else {
            StatusCode::OK
        },
        "Document protégé",
        &format!(
            r#"<h1>Ce document est protégé</h1>
<p>Le mot de passe vous a été donné à part. Le lien seul ne suffit pas.</p>
{err}
<form method="post" action="/s/{token}" autocomplete="off">
  <input type="password" name="password" minlength="8" maxlength="128" required autocomplete="current-password" autofocus>
  <button type="submit">Ouvrir</button>
</form>"#
        ),
    )
}

fn viewer(link: &ResolvedLink, token: &str) -> Response {
    let title = html_escape(&link.title);
    let token_esc = html_escape(token);
    let who = link
        .label
        .as_deref()
        .map(|l| format!("<p>Pour {}</p>", html_escape(l)))
        .unwrap_or_default();
    let until = link
        .expires_at
        .map(|t| {
            format!(
                "<p>Valable jusqu'au {} UTC.</p>",
                t.format("%d/%m/%Y %H:%M")
            )
        })
        .unwrap_or_default();
    let file = format!("/s/{token_esc}/file");
    let filename = link.filename.as_deref().unwrap_or("");
    let media = if link.mime_type == "application/pdf" || filename.to_ascii_lowercase().ends_with(".pdf")
    {
        format!(r#"<iframe src="{file}" title="{title}"></iframe>"#)
    } else if link.mime_type.starts_with("image/") {
        format!(r#"<img class="file" src="{file}" alt="{title}">"#)
    } else if link.has_rendition {
        format!(r#"<iframe src="{file}" title="{title}"></iframe>"#)
    } else {
        "<p>Aperçu indisponible. Téléchargez le fichier.</p>".into()
    };
    page(
        StatusCode::OK,
        &link.title,
        &format!(
            r#"<div class="row"><div><h1>{title}</h1>{who}{until}<p>Lien personnel. Ne le transférez pas.</p></div>
<a class="btn" href="{file}?dl=1">Télécharger</a></div>
{media}"#
        ),
    )
}

fn unlocked(headers: &HeaderMap, secret: Option<&str>, link: &ResolvedLink, token: &str) -> bool {
    let Some(secret) = secret else {
        return false;
    };
    let Some(cookie) = cookie_value(headers, UNLOCK_COOKIE) else {
        return false;
    };
    unlock_cookie_valid(secret, &cookie, link.share_id, token, Utc::now().timestamp())
}

pub async fn guest_page(
    pool: &PgPool,
    token: &str,
    headers: &HeaderMap,
    secret: Option<&str>,
) -> Result<Response, sqlx::Error> {
    let Some(link) = resolve_link(pool, token).await? else {
        return Ok(invalid_link());
    };
    if link.password_hash.is_some() && !unlocked(headers, secret, &link, token) {
        return Ok(password_form(token, None, false));
    }
    touch(pool, link.share_id).await;
    Ok(viewer(&link, token))
}

fn failure_budget(key: &str, max: u32, window_secs: u64, increment: bool) -> bool {
    use std::collections::HashMap;
    use std::sync::{Mutex, OnceLock};
    use std::time::{SystemTime, UNIX_EPOCH};
    static RATE: OnceLock<Mutex<HashMap<String, (u64, u32)>>> = OnceLock::new();
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let mut map = RATE.get_or_init(|| Mutex::new(HashMap::new())).lock().unwrap();
    let ttl = window_secs.saturating_mul(2).max(120);
    map.retain(|_, (start, _)| now.saturating_sub(*start) < ttl);
    let entry = map.entry(key.to_string()).or_insert((now, 0));
    if now.saturating_sub(entry.0) >= window_secs {
        if !increment {
            return true;
        }
        *entry = (now, 1);
        return true;
    }
    if !increment {
        return entry.1 < max;
    }
    entry.1 = entry.1.saturating_add(1);
    entry.1 <= max
}

fn attempt_keys(token: &str, ip: &str) -> (String, String) {
    let hash = token_hash(token);
    let hex: String = hash.iter().take(4).map(|b| format!("{b:02x}")).collect();
    (format!("share-pw:{hex}:{ip}"), format!("share-pw-tok:{hex}"))
}

pub async fn guest_unlock(
    pool: &PgPool,
    token: &str,
    password: &str,
    headers: &HeaderMap,
    peer_secure: bool,
    secret: Option<&str>,
    client_ip: &str,
) -> Result<Response, sqlx::Error> {
    let Some(link) = resolve_link(pool, token).await? else {
        return Ok(invalid_link());
    };
    let Some(hash) = link.password_hash.as_deref() else {
        return Ok(viewer(&link, token));
    };
    if unlocked(headers, secret, &link, token) {
        return Ok(viewer(&link, token));
    }
    let (per_ip, per_token) = attempt_keys(token, client_ip);
    if !failure_budget(&per_ip, 10, 900, false) || !failure_budget(&per_token, 30, 3600, false) {
        return Ok(password_form(
            token,
            Some("Trop de tentatives. Réessayez dans quelques minutes."),
            true,
        ));
    }
    if !password_matches(password, hash).await? {
        let _ = failure_budget(&per_ip, 10, 900, true);
        let _ = failure_budget(&per_token, 30, 3600, true);
        return Ok(password_form(token, Some("Mot de passe incorrect."), false));
    }
    let Some(secret) = secret else {
        return Ok(page(
            StatusCode::SERVICE_UNAVAILABLE,
            "Indisponible",
            "<h1>Partage indisponible</h1><p>Le serveur ne peut pas ouvrir de session pour ce lien.</p>",
        ));
    };
    let now = Utc::now().timestamp();
    let mut exp = now + UNLOCK_TTL_SECS;
    if let Some(until) = link.expires_at {
        exp = exp.min(until.timestamp());
    }
    if exp <= now {
        return Ok(invalid_link());
    }
    let value = sign_unlock(secret, link.share_id, exp, token);
    let mut cookie = format!(
        "{UNLOCK_COOKIE}={value}; HttpOnly; SameSite=Lax; Path=/s/{token}; Max-Age={}",
        exp - now
    );
    if peer_secure {
        cookie.push_str("; Secure");
    }
    touch(pool, link.share_id).await;
    let mut res = viewer(&link, token);
    if let Ok(v) = HeaderValue::from_str(&cookie) {
        res.headers_mut().insert(SET_COOKIE, v);
    }
    Ok(res)
}

fn sanitize_filename(name: &str) -> String {
    let s: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ' ') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let s = s.trim().trim_matches('.');
    if s.is_empty() {
        "document".into()
    } else {
        s.chars().take(crate::limits::MAX_FILENAME_CHARS).collect()
    }
}

pub async fn guest_file(
    pool: &PgPool,
    token: &str,
    headers: &HeaderMap,
    secret: Option<&str>,
    download: bool,
) -> Result<Response, sqlx::Error> {
    let Some(link) = resolve_link(pool, token).await? else {
        return Ok(invalid_link());
    };
    if link.password_hash.is_some() && !unlocked(headers, secret, &link, token) {
        return Ok(password_form(token, None, false));
    }
    let row = sqlx::query(
        r#"select original_bytes, rendition_pdf
           from documents where id = $1 and owner_id = $2 and deleted_at is null"#,
    )
    .bind(link.document_id)
    .bind(link.owner_id)
    .fetch_optional(pool)
    .await?;
    let Some(row) = row else {
        return Ok(invalid_link());
    };
    let original: Option<Vec<u8>> = row.get("original_bytes");
    let rendition: Option<Vec<u8>> = row.get("rendition_pdf");
    let Some(original) = original.filter(|b| !b.is_empty()) else {
        return Ok(invalid_link());
    };
    if crate::preview::looks_like_svg(&original) {
        return Ok(invalid_link());
    }
    let stored_name = link.filename.clone().unwrap_or_default();
    let word = crate::word_files::is_word_mime(&link.mime_type)
        || crate::word_files::classify(&original, &stored_name).is_some();
    let (bytes, mime, download_name): (Vec<u8>, String, String) = if download {
        let mime = if crate::preview::looks_like_pdf(&original) {
            "application/pdf".to_string()
        } else if crate::preview::looks_like_png(&original) {
            "image/png".to_string()
        } else if crate::preview::looks_like_jpeg(&original) {
            "image/jpeg".to_string()
        } else if let Some(kind) = crate::word_files::classify(&original, &stored_name) {
            crate::word_files::mime_for(kind).to_string()
        } else {
            return Ok(invalid_link());
        };
        (original, mime, sanitize_filename(&stored_name))
    } else if word {
        let Some(pdf) = rendition.filter(|b| crate::preview::looks_like_pdf(b)) else {
            return Ok(invalid_link());
        };
        (pdf, "application/pdf".to_string(), "document.pdf".into())
    } else if crate::preview::looks_like_pdf(&original) {
        (original, "application/pdf".to_string(), sanitize_filename(&stored_name))
    } else if crate::preview::looks_like_png(&original) {
        (original, "image/png".to_string(), sanitize_filename(&stored_name))
    } else if crate::preview::looks_like_jpeg(&original) {
        (original, "image/jpeg".to_string(), sanitize_filename(&stored_name))
    } else {
        return Ok(invalid_link());
    };
    let filename = download_name;
    let disp_kind = if download { "attachment" } else { "inline" };
    let disp = format!("{disp_kind}; filename=\"{filename}\"");
    touch(pool, link.share_id).await;
    let mut res = (
        StatusCode::OK,
        [
            (CONTENT_TYPE, mime.as_str()),
            (CACHE_CONTROL, "private, no-store"),
        ],
        bytes,
    )
        .into_response();
    let h = res.headers_mut();
    if let Ok(v) = HeaderValue::from_str(&disp) {
        h.insert(CONTENT_DISPOSITION, v);
    }
    h.insert(
        axum::http::header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    h.insert(
        axum::http::header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static("default-src 'none'; frame-ancestors 'self'"),
    );
    h.insert(
        axum::http::header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn email_is_trimmed_and_lowercased() {
        assert_eq!(
            normalize_email("  Ada@Example.COM "),
            Some("ada@example.com".into())
        );
        assert!(normalize_email("pas-une-adresse").is_none());
        assert!(normalize_email("a@b").is_none());
        assert!(normalize_email("a b@c.d").is_none());
        assert!(normalize_email("a@b@c.d").is_none());
    }

    #[test]
    fn token_shape_is_fixed() {
        let token = new_token();
        assert!(valid_share_token(&token));
        assert!(!valid_share_token(&token[..42]));
        assert!(!valid_share_token(&format!("{token}.")));
        assert_eq!(token_hash(&token).len(), 32);
    }

    #[tokio::test]
    async fn password_roundtrip_rejects_a_wrong_secret() {
        let hash = hash_password("phrase-de-passe").await.unwrap();
        assert!(password_matches("phrase-de-passe", &hash).await.unwrap());
        assert!(!password_matches("phrase-de-passe-2", &hash).await.unwrap());
        assert!(!password_matches("court", &hash).await.unwrap());
        assert!(hash_password("court").await.is_err());
    }

    #[test]
    fn unlock_cookie_is_bound_to_the_token_and_expiry() {
        let secret = "session-secret-for-unit-test-only-32";
        let token = new_token();
        let cookie = sign_unlock(secret, 7, 1_900_000_000, &token);
        assert!(unlock_cookie_valid(secret, &cookie, 7, &token, 1_800_000_000));
        assert!(!unlock_cookie_valid(secret, &cookie, 7, &token, 1_900_000_000));
        assert!(!unlock_cookie_valid(secret, &cookie, 8, &token, 1_800_000_000));
        assert!(!unlock_cookie_valid(secret, &cookie, 7, &new_token(), 1_800_000_000));
        assert!(!unlock_cookie_valid("other-secret-other-secret-other-1", &cookie, 7, &token, 1_800_000_000));
    }

    #[test]
    fn expiry_defaults_and_bounds() {
        assert!(expires_at("user", None).unwrap().is_none());
        assert!(expires_at("link", None).unwrap().is_some());
        assert!(expires_at("link", Some(0)).unwrap().is_none());
        assert!(expires_at("link", Some(30)).unwrap().is_some());
        assert!(expires_at("link", Some(366)).is_err());
        assert!(expires_at("user", Some(-1)).is_err());
        assert!(expiry_from_days(0).unwrap().is_none());
        assert!(expiry_from_days(365).unwrap().is_some());
        assert!(expiry_from_days(366).is_err());
    }

    #[test]
    fn label_trim_clears_or_rejects() {
        assert_eq!(normalize_link_label("  ").unwrap(), None);
        assert_eq!(normalize_link_label("  Médecin  ").unwrap().as_deref(), Some("Médecin"));
        assert!(normalize_link_label(&"a".repeat(81)).is_err());
    }

    #[test]
    fn empty_patch_is_refused() {
        assert!(SharePatch {
            label: None,
            password: PasswordPatch::Keep,
            expires_in_days: None,
        }
        .is_empty());
        assert!(!SharePatch {
            label: Some(None),
            password: PasswordPatch::Keep,
            expires_in_days: None,
        }
        .is_empty());
    }

    #[test]
    fn public_origin_follows_configured_urls() {
        let _guard = crate::instance::env_lock().lock().unwrap();
        let prev = std::env::var("PAPERRUST_PUBLIC_URLS").ok();
        // SAFETY: this test holds `instance::env_lock`, so nothing else reads
        // or writes the variable while it is replaced.
        unsafe {
            std::env::set_var(
                "PAPERRUST_PUBLIC_URLS",
                "https://archive.example,https://beta.archive.lan",
            );
        }
        assert_eq!(share_link_origin("archive.example"), "https://archive.example");
        assert_eq!(share_link_origin("beta.archive.lan"), "https://beta.archive.lan");
        assert_eq!(share_link_origin("evil.example"), "https://archive.example");
        match prev {
            Some(value) => unsafe { std::env::set_var("PAPERRUST_PUBLIC_URLS", value) },
            None => unsafe { std::env::remove_var("PAPERRUST_PUBLIC_URLS") },
        }
    }

    #[test]
    fn html_escape_covers_markup() {
        assert_eq!(html_escape(r#"<a href="x">&'"#), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    }
}
