import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FolderTree, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { EntityForm, type EntityDraft } from "@/components/manage/entity-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { deletePath, fetchCatalog, upsertPath } from "@/lib/paperless/actions";
import { folderTree } from "@/lib/paperless/folder-tree";
import { MATCHING_LABELS, type StoragePath } from "@/lib/paperless/types";

export const Route = createFileRoute("/storage-paths")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const catalog = useQuery({ queryKey: ["catalog"], queryFn: () => fetchCatalog() });
  const [editing, setEditing] = useState<StoragePath | null | "new">(null);
  const save = useMutation({
    mutationFn: (draft: EntityDraft) =>
      upsertPath({
        data: {
          id: editing && editing !== "new" ? editing.id : undefined,
          name: draft.name,
          path: draft.path ?? draft.name,
          match: draft.match,
          matchingAlgorithm: draft.matchingAlgorithm,
        },
      }),
    onSuccess: () => {
      setEditing(null);
      qc.invalidateQueries();
      toast.success("Dossier enregistré");
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => deletePath({ data: { id } }),
    onSuccess: () => qc.invalidateQueries(),
  });

  const items = catalog.data?.storagePaths ?? [];
  const rows = folderTree(items);

  return (
    <AppShell
      title="Dossiers"
      actions={
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="size-4" />
          Nouveau
        </Button>
      }
    >
      <p className="mb-4 max-w-2xl text-sm text-muted">
        Chaque dossier a un nom et un modèle, par exemple{" "}
        <code className="font-mono text-xs">{"{created_year}/{correspondent}/{title}"}</code>. Une
        barre dans le nom le range sous son parent. Cliquez un nom pour voir les documents de ce
        dossier.
      </p>
      {items.length === 0 && !catalog.isLoading ? (
        <EmptyState
          icon={FolderTree}
          title="Aucun dossier"
          description="Un dossier range les documents sous un nom. Le modèle décrit comment les nommer."
          action={
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="size-4" />
              Nouveau dossier
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl bg-surface shadow-[var(--shadow-border)]">
          <table className="w-full text-sm">
            <thead className="text-[11px] tracking-wide text-muted uppercase">
              <tr className="border-b border-border">
                <th className="px-4 py-2 text-left">Nom</th>
                <th className="px-4 py-2 text-left">Modèle</th>
                <th className="px-4 py-2 text-left">Correspondance</th>
                <th className="w-24 px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                row.kind === "group" ? (
                  <tr
                    key={`group:${row.fullName}`}
                    className="border-b border-border/70 last:border-0"
                  >
                    <td className="px-4 py-2 font-medium">
                      <span
                        className="inline-flex min-w-0 items-center"
                        style={{ paddingLeft: `${row.depth * 1.25}rem` }}
                        title={`Groupe ${row.fullName}`}
                      >
                        {row.depth > 0 ? (
                          <span aria-hidden className="mr-2 h-4 w-px shrink-0 bg-border" />
                        ) : null}
                        {row.label}
                        <span className="sr-only">, groupe</span>
                      </span>
                    </td>
                    <td className="px-4 py-2" />
                    <td className="px-4 py-2" />
                    <td className="px-4 py-2" />
                  </tr>
                ) : (
                  <FolderRow
                    key={row.item.id}
                    path={row.item}
                    depth={row.depth}
                    label={row.label}
                    onEdit={() => setEditing(row.item)}
                    onDelete={() => remove.mutate(row.item.id)}
                  />
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing === "new" ? "Nouveau dossier" : "Modifier le dossier"}
            </DialogTitle>
          </DialogHeader>
          <EntityForm
            kind="path"
            initial={editing && editing !== "new" ? editing : undefined}
            pending={save.isPending}
            onCancel={() => setEditing(null)}
            onSubmit={(d) => save.mutate(d)}
          />
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function FolderRow({
  path,
  depth,
  label,
  onEdit,
  onDelete,
}: {
  path: StoragePath;
  depth: number;
  label: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <tr className="border-b border-border/70 last:border-0">
      <td className="px-4 py-2 font-medium">
        <span
          className="inline-flex min-w-0 items-center"
          style={{ paddingLeft: `${depth * 1.25}rem` }}
        >
          {depth > 0 ? <span aria-hidden className="mr-2 h-4 w-px shrink-0 bg-border" /> : null}
          <Link
            to="/documents"
            search={{ folder: String(path.id) }}
            className="text-primary hover:underline"
            title={path.name}
            aria-label={`Documents du dossier ${path.name}`}
          >
            {label}
          </Link>
        </span>
      </td>
      <td className="px-4 py-2 font-mono text-xs">{path.path}</td>
      <td className="px-4 py-2 text-muted">{MATCHING_LABELS[path.matchingAlgorithm]}</td>
      <td className="px-4 py-2 text-right">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Modifier ${path.name}`}
          title={`Modifier ${path.name}`}
          onClick={onEdit}
        >
          <Pencil className="size-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Supprimer ${path.name}`}
          title={`Supprimer ${path.name}`}
          onClick={onDelete}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </td>
    </tr>
  );
}
