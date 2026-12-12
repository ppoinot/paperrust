/** One level of a dossier name. "Santé/Analyses" is ["Santé", "Analyses"]. */
export function folderSegments(name: string): string[] {
  const parts = name
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length > 0) return parts;
  const trimmed = name.trim();
  return [trimmed || name];
}

export type FolderTreeEntry<T extends { id: number; name: string }> =
  | {
      kind: "folder";
      depth: number;
      /** Last segment, the label shown in the tree. */
      label: string;
      item: T;
    }
  | {
      kind: "group";
      depth: number;
      label: string;
      /** Normalized parent path, for example "Santé". Not a stored dossier. */
      fullName: string;
    };

/**
 * Nests dossier names on "/". A missing parent (Santé, when only Santé/Analyses
 * exists) becomes a group row so the children are not indented under the
 * previous sibling.
 */
export function folderTree<T extends { id: number; name: string }>(
  items: readonly T[],
): FolderTreeEntry<T>[] {
  const buckets = new Map<string, T[]>();
  const partsOf = new Map<string, string[]>();

  for (const item of items) {
    const parts = folderSegments(item.name);
    const key = parts.join("/");
    partsOf.set(key, parts);
    const list = buckets.get(key);
    if (list) list.push(item);
    else buckets.set(key, [item]);
    for (let i = 1; i < parts.length; i++) {
      const ancestor = parts.slice(0, i).join("/");
      if (!buckets.has(ancestor)) buckets.set(ancestor, []);
      if (!partsOf.has(ancestor)) partsOf.set(ancestor, parts.slice(0, i));
    }
  }

  const keys = [...buckets.keys()].sort((a, b) =>
    compareSegments(partsOf.get(a) ?? [a], partsOf.get(b) ?? [b]),
  );

  const rows: FolderTreeEntry<T>[] = [];
  for (const key of keys) {
    const parts = partsOf.get(key) ?? [key];
    const depth = Math.max(0, parts.length - 1);
    const label = parts[parts.length - 1] ?? key;
    const here = buckets.get(key) ?? [];
    if (here.length === 0) {
      rows.push({ kind: "group", depth, label, fullName: key });
      continue;
    }
    const sorted = [...here].sort((a, b) => a.id - b.id || a.name.localeCompare(b.name, "fr"));
    for (const item of sorted) {
      rows.push({ kind: "folder", depth, label, item });
    }
  }
  return rows;
}

function compareSegments(a: readonly string[], b: readonly string[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const cmp = a[i].localeCompare(b[i], "fr", { sensitivity: "base", numeric: true });
    if (cmp !== 0) return cmp;
  }
  return a.length - b.length;
}
