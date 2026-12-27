import { test } from "node:test";
import assert from "node:assert/strict";
import { readMarks } from "../marks.ts";

function mockStorage(t, data) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) },
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  });
}

const row = { conversation: "17", last: 14, lastAnswer: 12, answeredAt: 100 };
test("marks survive reloads, respect newer marks and only advance on matching answers", (t) => {
  const key = '["person","session"]',
    id = "pithreads.core.read:" + key + ":17";
  const data = new Map([[id, "11"]]);
  mockStorage(t, data);
  let changes = 0;
  const store = readMarks(key, () => changes++);
  assert.ok(store.poll([row]));
  assert.equal(store.poll([row]), false);
  const view = store.snapshot();
  view.shown({ ...row, answeredAt: 0 }, 0);
  view.shown(row, 99);
  assert.equal(changes, 0);
  view.shown(row, 100);
  view.mark(row);
  assert.equal(changes, 1);
  assert.equal(data.get(id), "12");
  assert.ok(view.unread(row));
  const reload = readMarks(key, () => {});
  reload.poll([row]);
  assert.equal(reload.snapshot().unread(row), false);
  assert.ok(reload.snapshot().unread({ ...row, lastAnswer: 13 }));
  data.set(id, "15");
  reload.snapshot().mark({ ...row, lastAnswer: 13 });
  assert.equal(data.get(id), "15");
  assert.equal(reload.snapshot().unread({ ...row, last: 15, lastAnswer: 15 }), false);
  data.set(id, "16");
  assert.ok(reload.poll([row]));
  assert.equal(reload.snapshot().unread({ ...row, last: 16, lastAnswer: 16 }), false);
});

test("blocked storage keeps marks in the session cache", (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw Error("blocked");
    },
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  });
  const store = readMarks("blocked", () => {});
  store.snapshot().mark(row);
  store.poll([row]);
  assert.equal(store.snapshot().unread(row), false);
});

test("user messages and Stop neither create nor clear unread answers", (t) => {
  const data = new Map();
  mockStorage(t, data);
  const store = readMarks("turns", () => {});
  const initial = { conversation: "17", last: 11, lastAnswer: 0, answeredAt: 0, busy: true };
  const answer = { ...row, last: 12 };
  const pending = { ...row, busy: true },
    stopped = { ...pending, busy: false };
  for (const item of [initial, { ...initial, busy: false }]) {
    store.poll([item]);
    assert.equal(store.snapshot().unread(item), false);
  }
  store.snapshot().mark(initial);
  assert.equal(data.size, 0);
  for (const item of [answer, pending, stopped]) {
    store.poll([item]);
    assert.ok(store.snapshot().unread(item));
  }
  store.snapshot().mark(stopped);
  assert.equal(data.get("pithreads.core.read:turns:17"), "12");
  for (const item of [answer, pending, stopped, { ...pending, last: 15 }])
    assert.equal(store.snapshot().unread(item), false);
  assert.ok(store.snapshot().unread({ ...row, last: 16, lastAnswer: 16, answeredAt: 101 }));
});
