import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hitWords, selectionText, type WordBox } from "./pdf-word-layer.ts";

const words: WordBox[] = [
  { t: "Bon", x: 0.1, y: 0.1, w: 0.2, h: 0.05 },
  { t: "jour", x: 0.35, y: 0.1, w: 0.2, h: 0.05 },
  { t: "suite", x: 0.1, y: 0.3, w: 0.2, h: 0.05 },
];

describe("word boxes", () => {
  it("selects a dragged line in stored order, including a right-to-left drag", () => {
    const forward = hitWords(words, { x: 0.05, y: 0.08, w: 0.55, h: 0.1 });
    assert.deepEqual(
      forward.map((word) => word.t),
      ["Bon", "jour"],
    );
    assert.equal(selectionText(forward), "Bon jour");

    const backward = hitWords(words, { x: 0.6, y: 0.18, w: -0.55, h: -0.1 });
    assert.deepEqual(
      backward.map((word) => word.t),
      ["Bon", "jour"],
    );
  });

  it("selects the word under a click and skips a drag that misses", () => {
    assert.deepEqual(
      hitWords(words, { x: 0.4, y: 0.12, w: 0, h: 0 }).map((word) => word.t),
      ["jour"],
    );
    assert.deepEqual(hitWords(words, { x: 0.7, y: 0.7, w: 0.1, h: 0.1 }), []);
  });

  it("puts a line break between words that are not on the same line", () => {
    const picked = hitWords(words, { x: 0, y: 0, w: 1, h: 1 });
    assert.equal(selectionText(picked), "Bon jour\nsuite");
  });

  it("reads a line from left to right when the stored order is not", () => {
    const messy: WordBox[] = [
      { t: "jour", x: 0.35, y: 0.102, w: 0.2, h: 0.05 },
      { t: "Bon", x: 0.1, y: 0.1, w: 0.2, h: 0.05 },
    ];
    assert.equal(selectionText(messy), "Bon jour");
  });
});
