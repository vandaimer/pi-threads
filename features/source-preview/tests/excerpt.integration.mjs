import assert from "node:assert/strict";

export default async function ({ plugin, open, main, ctx, write, shortThread, unrelated, independentKey }) {
  const { threadFor } = await import(plugin + "/fork.ts");
  const { methods } = await import(plugin + "/features/source-preview/contract.ts");
  assert.equal(methods.excerpt.result.maxLength, 600);
  const { sourcePreview } = await import(plugin + "/features/source-preview/worker.ts");
  const handlers = sourcePreview(async () => ({ open, main: String(main.id) }));
  const excerpt = (conversation) => handlers.excerpt({ conversation }, ctx);
  assert.equal(await excerpt(shortThread), "");
  await assert.rejects(excerpt(unrelated));
  assert.equal(await excerpt(independentKey), "");

  const full = "x".repeat(600);
  const fiveLines = "a\nb\nc\nd\ne";
  const previews = [];
  for (const [input, expected] of [
    ["x".repeat(179), ""],
    [" " + "x".repeat(179) + " ", ""],
    ["x".repeat(180), "x".repeat(180)],
    ["a\nb\nc\nd", ""],
    ["a\nb\nc\nd\n", ""],
    [fiveLines, fiveLines],
    [full, full],
    [full + "y", full],
    ["x".repeat(598) + "🧵", "x".repeat(598) + "🧵"],
    ["x".repeat(599) + "🧵", "x".repeat(599)],
  ]) {
    const entry = await write(input);
    const id = await open.durable.commit((tx) => threadFor(tx, main.id, entry.id), ctx);
    previews.push([String(id), expected]);
  }
  // Read after all writes so a lookup of the latest message cannot stand in for the saved origin.
  for (const [conversation, expected] of previews) assert.equal(await excerpt(conversation), expected);
}
