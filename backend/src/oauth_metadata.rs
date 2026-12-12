//! OAuth discovery for the MCP connector (RFC 9728 and RFC 8414).
//!
//! Read-only JSON, no session, no cookie. Every absolute URL is built from
//! `auth::app_origin_for` (the closed `PAPERRUST_PUBLIC_URLS` list), never
//! from raw request input. The documents describe what `mcp_oauth` already
//! does: public client, PKCE S256, authorization code and refresh token.
//! There is no dynamic client registration, so no `registration_endpoint`.

use std::net::{IpAddr, SocketAddr};

use axum::Json;
use axum::extract::{ConnectInfo, Request};
use axum::http::header::{CACHE_CONTROL, VARY};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use serde_json::{Value, json};

use crate::auth;

pub const PROTECTED_RESOURCE_PATH: &str = "/.well-known/oauth-protected-resource";
pub const AUTHORIZATION_SERVER_PATH: &str = "/.well-known/oauth-authorization-server";
/// RFC 9728 §3.1 location for the resource `<origin>/api/mcp`.
pub const PROTECTED_RESOURCE_MCP_PATH: &str = "/.well-known/oauth-protected-resource/api/mcp";
/// Not served: under RFC 8414 §3.1 this URL would describe the issuer
/// `<origin>/api/mcp`, which does not exist. Explicit JSON 404 instead.
pub const AUTHORIZATION_SERVER_MCP_PATH: &str = "/.well-known/oauth-authorization-server/api/mcp";
const MCP_PATH: &str = "/api/mcp";

fn peer_of(req: &Request) -> Option<IpAddr> {
    req.extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map(|c| c.0.ip())
}

/// Public origin of this archive for the request, from the closed list.
pub fn public_origin(headers: &HeaderMap, peer: Option<IpAddr>) -> String {
    auth::app_origin_for(&auth::request_host(headers, peer))
}

/// Same switch as `/api/mcp` and `/oauth/authorize`: both secrets set and the
/// internal token is a `pr_…`. Env only, no database read.
fn mcp_configured() -> bool {
    let bearer = env_nonempty("PAPERRUST_MCP_BEARER");
    let token = env_nonempty("PAPERRUST_MCP_API_TOKEN");
    bearer.is_some() && token.is_some_and(|t| t.starts_with("pr_"))
}

fn env_nonempty(name: &str) -> Option<String> {
    std::env::var(name)
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

pub fn protected_resource_document(origin: &str) -> Value {
    json!({
        "resource": format!("{origin}{MCP_PATH}"),
        "authorization_servers": [origin],
        "scopes_supported": ["mcp"],
        "bearer_methods_supported": ["header"],
    })
}

pub fn authorization_server_document(origin: &str) -> Value {
    json!({
        "issuer": origin,
        "authorization_endpoint": format!("{origin}/oauth/authorize"),
        "token_endpoint": format!("{origin}/oauth/token"),
        "scopes_supported": ["mcp"],
        "response_types_supported": ["code"],
        "response_modes_supported": ["query"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "code_challenge_methods_supported": ["S256"],
        "token_endpoint_auth_methods_supported": ["none"],
    })
}

/// `Bearer resource_metadata="…"` for the 401 of `/api/mcp`. Points at the
/// suffixed document, whose `resource` is exactly `<origin>/api/mcp`.
pub fn www_authenticate(origin: &str) -> HeaderValue {
    HeaderValue::from_str(&format!(
        "Bearer resource_metadata=\"{origin}{PROTECTED_RESOURCE_MCP_PATH}\""
    ))
    .unwrap_or_else(|_| HeaderValue::from_static("Bearer"))
}

fn metadata_response(doc: Value) -> Response {
    let mut res = (StatusCode::OK, Json(doc)).into_response();
    let h = res.headers_mut();
    h.insert(CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    h.insert(VARY, HeaderValue::from_static("Host, X-Forwarded-Host"));
    res
}

pub fn not_found() -> Response {
    let mut res = (StatusCode::NOT_FOUND, Json(json!({"error": "not_found"}))).into_response();
    res.headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    res
}

pub async fn protected_resource(req: Request) -> Response {
    if !mcp_configured() {
        return not_found();
    }
    let origin = public_origin(req.headers(), peer_of(&req));
    metadata_response(protected_resource_document(&origin))
}

/// JSON 404 for the path removed by Syn F2, never the SPA page.
pub async fn not_served() -> Response {
    not_found()
}

pub async fn authorization_server(req: Request) -> Response {
    if !mcp_configured() {
        return not_found();
    }
    let origin = public_origin(req.headers(), peer_of(&req));
    metadata_response(authorization_server_document(&origin))
}

#[cfg(test)]
mod tests {
    use super::*;

    const ORIGIN: &str = "https://archive.example";

    #[test]
    fn protected_resource_fields_are_exact() {
        assert_eq!(
            protected_resource_document(ORIGIN),
            json!({
                "resource": "https://archive.example/api/mcp",
                "authorization_servers": ["https://archive.example"],
                "scopes_supported": ["mcp"],
                "bearer_methods_supported": ["header"],
            })
        );
    }

    #[test]
    fn authorization_server_fields_are_exact() {
        let doc = authorization_server_document(ORIGIN);
        assert_eq!(
            doc,
            json!({
                "issuer": "https://archive.example",
                "authorization_endpoint": "https://archive.example/oauth/authorize",
                "token_endpoint": "https://archive.example/oauth/token",
                "scopes_supported": ["mcp"],
                "response_types_supported": ["code"],
                "response_modes_supported": ["query"],
                "grant_types_supported": ["authorization_code", "refresh_token"],
                "code_challenge_methods_supported": ["S256"],
                "token_endpoint_auth_methods_supported": ["none"],
            })
        );
        assert!(doc.get("registration_endpoint").is_none());
        assert!(doc.get("jwks_uri").is_none());
    }

    #[test]
    fn www_authenticate_points_at_the_resource_document() {
        assert_eq!(
            www_authenticate(ORIGIN).to_str().unwrap(),
            "Bearer resource_metadata=\"https://archive.example/.well-known/oauth-protected-resource/api/mcp\""
        );
    }
}
