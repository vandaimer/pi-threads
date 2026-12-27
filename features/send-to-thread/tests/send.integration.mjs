import assert from "node:assert/strict";

export default async function ({ plugin, open, main, original, ctx, db }) {
  const { publish } = await import(plugin + "/features/send-to-thread/worker.ts");
  const author = { kind: "person", name: "Fixture", person: "00000000-0000-7000-8000-000000000001" };
  const post = (id, text) => publish(open, main.id, author, text, id, ctx);
  const beforeTask = (await original.context(ctx)).messages;
  const [a, b, c, retry] = await Promise.all([post("a", "A1"), post("b", "A2"), post("c", "A3"), post("b", "A2")]);
  assert.equal(b, retry);
  assert.equal(new Set([a, b, c]).size, 3);
  await assert.rejects(post("a", "changed"), /Conflicting/);
  assert.deepEqual((await original.context(ctx)).messages, beforeTask);
  for (const id of [a, b, c]) assert.deepEqual((await (await db.conversation(id, ctx)).context(ctx)).messages, []);
  console.log("OK: direct thread receipts, concurrent retry, empty child contexts and unchanged main prompt");
}
