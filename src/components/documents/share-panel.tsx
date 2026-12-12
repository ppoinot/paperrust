import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Link2, UserRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createDocumentShare, fetchDocumentShares, revokeDocumentShare } from "@/lib/paperless/actions";
import type { DocumentShare } from "@/lib/paperless/types";

function when(iso: string | null): string {
  if (!iso) return "sans expiration";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

function ShareRow({ docId, share }: { docId: number; share: DocumentShare }) {
  const qc = useQueryClient();
  const revoke = useMutation({
    mutationFn: () => revokeDocumentShare(docId, share.id),
    onSuccess: () => {
      toast.success("Partage révoqué");
      void qc.invalidateQueries({ queryKey: ["document-shares", docId] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Révocation impossible"),
  });
  const dead = Boolean(share.revokedAt);
  const who =
    share.kind === "user"
      ? (share.email ?? "Contact")
      : (share.label ?? `Lien ${share.tokenPrefix ?? ""}`);
  return (
    <li className="flex items-start justify-between gap-3 border-t border-border py-2 text-sm">
      <div className="min-w-0">
        <p className={dead ? "truncate text-muted line-through" : "truncate"}>{who}</p>
        <p className="text-xs text-muted">
          {share.kind === "user" ? "Contact" : share.hasPassword ? "Lien + mot de passe" : "Lien"}
          {" · "}
          {dead ? `révoqué le ${when(share.revokedAt)}` : when(share.expiresAt)}
        </p>
      </div>
      {dead ? null : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={revoke.isPending}
          onClick={() => {
            if (window.confirm("Révoquer ce partage ? Le lien cessera de fonctionner.")) {
              revoke.mutate();
            }
          }}
        >
          Révoquer
        </Button>
      )}
    </li>
  );
}

export function SharePanel({ docId }: { docId: number }) {
  const qc = useQueryClient();
  const shares = useQuery({
    queryKey: ["document-shares", docId],
    queryFn: () => fetchDocumentShares(docId),
  });
  const [email, setEmail] = useState("");
  const [userDays, setUserDays] = useState("0");
  const [label, setLabel] = useState("");
  const [password, setPassword] = useState("");
  const [linkDays, setLinkDays] = useState("30");
  const [freshUrl, setFreshUrl] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (body: Parameters<typeof createDocumentShare>[1]) => createDocumentShare(docId, body),
    onSuccess: (share) => {
      void qc.invalidateQueries({ queryKey: ["document-shares", docId] });
      if (share.url) {
        setFreshUrl(share.url);
        setPassword("");
        toast.success("Lien créé. Copiez-le maintenant.");
      } else {
        setFreshUrl(null);
        setEmail("");
        toast.success("Partage enregistré");
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Partage impossible"),
  });

  return (
    <section className="rounded-xl bg-surface p-4 shadow-[var(--shadow-border)]">
      <h2 className="font-display text-lg">Partager</h2>
      <p className="mt-1 text-sm text-muted">
        Lecture seule. Un contact ouvre le document après connexion. Un lien externe
        fonctionne sans compte, avec un mot de passe si vous en mettez un.
      </p>

      <form
        className="mt-4 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ kind: "user", email, expiresInDays: Number(userDays) });
        }}
      >
        <p className="flex items-center gap-2 text-sm font-medium">
          <UserRound className="size-4" />
          Contact
        </p>
        <Input
          type="email"
          required
          autoComplete="off"
          placeholder="adresse du contact"
          aria-label="Adresse du contact"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <label className="block text-xs text-muted">
          Expiration
          <select
            className="mt-1 h-10 w-full rounded-md bg-surface px-3 text-sm text-fg shadow-[var(--shadow-border)]"
            value={userDays}
            onChange={(e) => setUserDays(e.target.value)}
          >
            <option value="0">Sans limite, jusqu'à révocation</option>
            <option value="7">7 jours</option>
            <option value="30">30 jours</option>
            <option value="90">90 jours</option>
          </select>
        </label>
        <Button type="submit" size="sm" disabled={create.isPending}>
          Partager avec ce contact
        </Button>
      </form>

      <form
        className="mt-5 space-y-2 border-t border-border pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({
            kind: "link",
            label,
            password,
            expiresInDays: Number(linkDays),
          });
        }}
      >
        <p className="flex items-center gap-2 text-sm font-medium">
          <Link2 className="size-4" />
          Lien externe
        </p>
        <Input
          placeholder="Libellé, par exemple Dr Martin"
          maxLength={80}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Input
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          placeholder="Mot de passe (recommandé, 8 caractères minimum)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="text-xs text-muted">
          Sans mot de passe, le lien suffit. Avec un mot de passe, envoyez-le par un autre canal.
        </p>
        <label className="block text-xs text-muted">
          Expiration
          <select
            className="mt-1 h-10 w-full rounded-md bg-surface px-3 text-sm text-fg shadow-[var(--shadow-border)]"
            value={linkDays}
            onChange={(e) => setLinkDays(e.target.value)}
          >
            <option value="7">7 jours</option>
            <option value="30">30 jours</option>
            <option value="90">90 jours</option>
            <option value="0">Sans limite, jusqu'à révocation</option>
          </select>
        </label>
        <Button type="submit" size="sm" disabled={create.isPending}>
          Créer le lien
        </Button>
      </form>

      {freshUrl ? (
        <div className="mt-4 rounded-lg bg-surface-2 p-3 text-sm">
          <p className="font-medium">Lien à copier maintenant</p>
          <p className="mt-1 break-all font-mono text-xs">{freshUrl}</p>
          <p className="mt-2 text-xs text-muted">
            Il ne sera plus affiché. Le lien public ouvre le document sans compte.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => {
              void navigator.clipboard.writeText(freshUrl).then(
                () => toast.success("Lien copié"),
                () => toast.error("Copie impossible"),
              );
            }}
          >
            <Copy className="size-4" />
            Copier
          </Button>
        </div>
      ) : null}

      <ul className="mt-4">
        {(shares.data ?? []).map((share) => (
          <ShareRow key={share.id} docId={docId} share={share} />
        ))}
      </ul>
      {shares.isError ? <p className="mt-2 text-sm text-danger">Impossible de charger les partages.</p> : null}
    </section>
  );
}
