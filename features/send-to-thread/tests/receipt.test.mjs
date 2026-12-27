import assert from "node:assert/strict";
import test from "node:test";
import { receipt } from "../receipt.ts";

test("pending request reuse and isolation", async () => {
  const tab = new Map();
  const storage = { getItem: (k) => tab.get(k), setItem: (k, v) => tab.set(k, v), removeItem: (k) => tab.delete(k) };
  const reserve = (text, person = "fixture") =>
    receipt([person, "session", "main"], text, storage, () => crypto.randomUUID());
  const first = await reserve("A1");
  assert.equal((await reserve("A1")).id, first.id);
  assert.notEqual((await reserve("A1", "other")).id, first.id);
  assert.notEqual((await reserve("A2")).id, first.id);
  first.done();
  assert.notEqual((await reserve("A1")).id, first.id);
});
