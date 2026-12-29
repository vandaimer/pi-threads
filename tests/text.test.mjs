import assert from "node:assert/strict";
import test from "node:test";
import { clip, SOURCE_LIMIT, TITLE_LIMIT } from "../text.ts";

test("core text limits preserve the wire contract", () => {
  assert.equal(TITLE_LIMIT, 120);
  assert.equal(SOURCE_LIMIT, 240);
});

test("clip keeps complete surrogate pairs without trimming whitespace", () => {
  assert.equal(clip(" 🧵x", 2), " ");
  assert.equal(clip(" 🧵x", 3), " 🧵");
  assert.equal(clip(" 🧵x", 4), " 🧵x");
});
