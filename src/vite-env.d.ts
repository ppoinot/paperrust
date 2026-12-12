/// <reference types="vite/client" />

/**
 * Build-time public env (no secrets). See `src/lib/deploy-env.ts`.
 *
 * OIDC stays same-origin on whichever host is served. PdfCraft is same-origin.
 */
interface ImportMetaEnv {
  /** Unset/empty = same-origin `/api`. Local Vite → axum: `http://127.0.0.1:8788`. */
  readonly VITE_API_URL?: string;
  readonly VITE_OIDC_CLIENT_ID?: string;
}
