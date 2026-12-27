import assert from "node:assert/strict";
import test from "node:test";
import { clean } from "../clean.ts";

test("provider titles lose quotes, controls and excess whitespace", () => {
  assert.equal(clean("  «  Análise\n\u202e de\u0000 logs » "), "Análise de logs");
  assert.equal(clean(" “ ” "), "");
});

test("wire limit never splits a surrogate pair", () => {
  assert.equal(clean("x".repeat(119) + "🧵"), "x".repeat(119));
  assert.equal(clean("🧵".repeat(61)), "🧵".repeat(60));
});
