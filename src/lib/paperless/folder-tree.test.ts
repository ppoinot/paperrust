import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { folderTree } from "./folder-tree.ts";

type Row = { id: number; name: string };

function names(rows: Row[]) {
  return folderTree(rows).map((row) =>
    row.kind === "folder"
      ? `folder:${row.depth}:${row.label}:${row.item.name}`
      : `group:${row.depth}:${row.label}`,
  );
}

describe("folderTree", () => {
  it("indents children under an existing parent and keeps the leaf label", () => {
    assert.deepEqual(
      names([
        { id: 3, name: "Identité/Tiers" },
        { id: 4, name: "Immobilier" },
        { id: 1, name: "Identité" },
        { id: 2, name: "Identité/Séjour-Suisse" },
      ]),
      [
        "folder:0:Identité:Identité",
        "folder:1:Séjour-Suisse:Identité/Séjour-Suisse",
        "folder:1:Tiers:Identité/Tiers",
        "folder:0:Immobilier:Immobilier",
      ],
    );
  });

  it("inserts a group when the parent dossier does not exist", () => {
    assert.deepEqual(
      names([
        { id: 1, name: "Personnel-Divers" },
        { id: 2, name: "Santé/Dentaire" },
        { id: 3, name: "Santé/Analyses" },
        { id: 4, name: "Société" },
      ]),
      [
        "folder:0:Personnel-Divers:Personnel-Divers",
        "group:0:Santé",
        "folder:1:Analyses:Santé/Analyses",
        "folder:1:Dentaire:Santé/Dentaire",
        "folder:0:Société:Société",
      ],
    );
  });

  it("nests a spaced slash under the same parent and keeps every dossier", () => {
    const rows = folderTree([
      { id: 1, name: "Identité" },
      { id: 2, name: "Identité / Tiers" },
      { id: 3, name: "Identité/Tiers" },
    ]);
    assert.deepEqual(
      rows.map((row) => (row.kind === "folder" ? row.item.id : row.fullName)),
      [1, 2, 3],
    );
    assert.equal(rows[1].kind === "folder" && rows[1].depth, 1);
    assert.equal(rows[2].kind === "folder" && rows[2].label, "Tiers");
  });

  it("creates the missing levels of a deeper path", () => {
    assert.deepEqual(names([{ id: 8, name: "A/B/C" }]), [
      "group:0:A",
      "group:1:B",
      "folder:2:C:A/B/C",
    ]);
  });

  it("sorts with French accents and does not treat a hyphen as a level", () => {
    assert.deepEqual(
      names([
        { id: 2, name: "Identité" },
        { id: 1, name: "Énergie" },
        { id: 3, name: "Banque-Suisse" },
        { id: 4, name: "Banque" },
      ]),
      [
        "folder:0:Banque:Banque",
        "folder:0:Banque-Suisse:Banque-Suisse",
        "folder:0:Énergie:Énergie",
        "folder:0:Identité:Identité",
      ],
    );
  });

  it("returns nothing for an empty list", () => {
    assert.deepEqual(folderTree([]), []);
  });
});
