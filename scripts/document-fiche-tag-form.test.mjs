import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(
  join(root, "src/components/documents/document-fiche-form.tsx"),
  "utf8",
);

test("new document tag editor is not a nested form", () => {
  const forms = source.match(/<form\b/g) ?? [];
  assert.equal(forms.length, 1);
  const start = source.indexOf("{addingTag ? (");
  const end = source.indexOf(") : (", start);
  assert.ok(start >= 0 && end > start);
  const editor = source.slice(start, end);
  assert.match(editor, /<div className="flex items-center gap-1">/);
  assert.match(editor, /type="button"/);
  assert.match(editor, /e\.key === "Enter"/);
  assert.match(editor, /e\.preventDefault\(\)/);
  assert.match(editor, /void createAndAttachTag\(\)/);
  assert.doesNotMatch(editor, /<form\b/);
  assert.doesNotMatch(editor, /type="submit"/);
});
