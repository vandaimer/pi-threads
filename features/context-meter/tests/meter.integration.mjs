import assert from "node:assert/strict";

export default async function ({ base, plugin, seed, at, independent, ctx, saved }) {
  const { measure } = await import(plugin + "/features/context-meter/meter.ts");
  const { estimateContext } = await import(base + "/packages/durable/dist/harness/compaction.js");
  function checkMeter(view, at) {
    const result = measure(view, at);
    assert.equal(result.used, estimateContext(view, []));
    return result;
  }
  assert.equal(checkMeter(seed, at).source, estimateContext(seed, []));
  const stats = checkMeter(await independent.context(ctx), 0);
  assert.equal(stats.source, 0);
  assert.ok(stats.chat > 0);
  checkMeter(saved, 0);
}
