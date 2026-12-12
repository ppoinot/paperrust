import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { humanizeUploadError } from "./upload-errors.ts";

describe("humanizeUploadError", () => {
  it("maps Safari's fetch TypeError to a connection failure", () => {
    assert.equal(humanizeUploadError(new TypeError("Load failed")), "Connexion impossible.");
  });

  it("does not call a hash TypeError a dead connection", () => {
    const err = new TypeError("Cannot read properties of undefined (reading 'digest')");
    assert.equal(humanizeUploadError(err), err.message);
  });
});
