import assert from "node:assert/strict";

export default async function ({ plugin, open, main, ctx, shortThread, unrelated, independentKey }) {
  const { sourcePreview } = await import(plugin + "/features/source-preview/worker.ts");
  const handlers = sourcePreview(async () => ({ open, main: String(main.id) }));
  const excerpt = (conversation) => handlers.excerpt({ conversation }, ctx);
  assert.equal(await excerpt(shortThread), "");
  await assert.rejects(excerpt(unrelated));
  assert.equal(await excerpt(independentKey), "");
}
