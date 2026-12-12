import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { Wordmark } from "@/components/layout/brand-mark";
import { startOidcLogin } from "@/lib/auth/oidc";

export const Route = createFileRoute("/login/")({
  component: LoginPage,
});

function LoginPage() {
  useEffect(() => {
    startOidcLogin();
  }, []);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg px-4 text-fg">
      <div className="w-full max-w-sm rounded-xl bg-surface px-6 py-8 text-center shadow-[var(--shadow-border)]">
        <h1 className="sr-only">Paperrust</h1>
        <Wordmark className="mx-auto h-auto w-52" />
        <p className="mt-2 text-sm text-muted">Connexion Authentik</p>
        <button
          type="button"
          className="mt-6 text-sm text-primary hover:underline"
          onClick={() => startOidcLogin()}
        >
          Continuer avec Authentik
        </button>
      </div>
    </div>
  );
}
