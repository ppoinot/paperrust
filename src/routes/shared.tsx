import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { fetchSharedInbox } from "@/lib/paperless/actions";
import { isAuthRequired } from "@/lib/auth/auth-required";

export const Route = createFileRoute("/shared")({ component: SharedPage });

function SharedPage() {
  const query = useQuery({ queryKey: ["shared-inbox"], queryFn: fetchSharedInbox });
  return (
    <AppShell title="Partagés avec moi">
      <p className="mb-4 max-w-2xl text-sm text-muted">
        Documents qu'un autre compte vous a ouverts. La lecture est seule : pas de modification, pas
        d'accès au reste de son archive.
      </p>
      {query.isLoading ? <p className="text-sm text-muted">Chargement…</p> : null}
      {query.isError ? (
        <p className="text-sm text-danger">
          {isAuthRequired(query.error) ? "Authentification requise." : "Impossible de charger les partages."}
        </p>
      ) : null}
      {query.data && query.data.length === 0 ? (
        <p className="text-sm text-muted">Aucun document partagé avec ce compte.</p>
      ) : null}
      <ul className="divide-y divide-border rounded-xl bg-surface shadow-[var(--shadow-border)]">
        {(query.data ?? []).map((doc) => (
          <li key={doc.id}>
            <Link
              to="/documents/$id"
              params={{ id: String(doc.id) }}
              className="flex flex-col gap-0.5 px-4 py-3 hover:bg-surface-2"
            >
              <span className="font-medium">{doc.title}</span>
              <span className="text-xs text-muted">
                {doc.ownerName}
                {doc.pageCount > 0 ? ` · ${doc.pageCount} p.` : ""}
                {doc.expiresAt ? ` · jusqu'au ${new Date(doc.expiresAt).toLocaleDateString("fr-FR")}` : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
