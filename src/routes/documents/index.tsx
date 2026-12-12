import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { DocumentList } from "@/components/documents/document-list";
import { AppShell } from "@/components/layout/app-shell";
import { fetchCatalog } from "@/lib/paperless/actions";
import type { DocumentFilter } from "@/lib/paperless/types";

export type DocumentsSearch = {
  view?: string;
  inbox?: boolean;
  correspondent?: string;
  folder?: string;
  type?: string;
};

function searchText(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const text = String(value).trim();
  return text || undefined;
}

function positiveId(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : undefined;
}

export const Route = createFileRoute("/documents/")({
  validateSearch: (search: Record<string, unknown>): DocumentsSearch => {
    const next: DocumentsSearch = {};
    // TanStack JSON-parses ?view=2 as a number — coerce so saved views match.
    const view = searchText(search.view);
    if (view) next.view = view;
    if (search.inbox === "1" || search.inbox === true || search.inbox === 1) next.inbox = true;
    const correspondent = searchText(search.correspondent);
    if (correspondent) next.correspondent = correspondent;
    const folder = searchText(search.folder);
    if (folder) next.folder = folder;
    const type = searchText(search.type);
    if (type) next.type = type;
    return next;
  },
  component: DocumentsPage,
});

function DocumentsPage() {
  const { view, inbox, correspondent, folder, type } = Route.useSearch();
  const catalog = useQuery({ queryKey: ["catalog"], queryFn: () => fetchCatalog() });
  const saved = catalog.data?.savedViews.find((v) => String(v.id) === view);
  const correspondentId = positiveId(correspondent);
  const folderId = positiveId(folder);
  const documentTypeId = positiveId(type);
  const folderName = folderId
    ? catalog.data?.storagePaths.find((path) => path.id === folderId)?.name
    : undefined;
  const typeName = documentTypeId
    ? catalog.data?.documentTypes.find((t) => t.id === documentTypeId)?.name
    : undefined;

  const initialFilter: DocumentFilter = saved
    ? {
        ...saved.filter,
        sort: saved.sortField,
        sortReverse: saved.sortReverse,
      }
    : {
        inboxOnly: inbox || undefined,
        correspondentId,
        documentTypeId,
        storagePathId: folderId,
        sort: "created_date",
        sortReverse: true,
      };

  const listKey =
    view ??
    ([
      inbox ? "inbox" : "",
      correspondentId ? `c-${correspondentId}` : "",
      documentTypeId ? `t-${documentTypeId}` : "",
      folderId ? `f-${folderId}` : "",
    ]
      .filter(Boolean)
      .join("-") ||
      "all");

  return (
    <AppShell title={folderName ?? typeName ?? "Documents"}>
      {view && catalog.isLoading ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : (
        <DocumentList key={listKey} initialFilter={initialFilter} />
      )}
    </AppShell>
  );
}
