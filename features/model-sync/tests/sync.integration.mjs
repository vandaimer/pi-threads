import assert from "node:assert/strict";

export default async function ({ plugin, ctx, draft, fixture }) {
  const { syncIdle, modelSync } = await import(plugin + "/features/model-sync/worker.ts");
  const { independentThread, threadFor } = await import(plugin + "/fork.ts");
  const { boot, requests, gate } = fixture("model-sync");
  const open = { durable: await boot(), ready: async () => {} };
  try {
    const h = open.durable,
      main = await h.root(ctx, { agent: { model: { provider: "local", modelId: "A" } } });
    const run = await main.submit(draft("Root"), ctx);
    const at = await h.commit((tx) => tx.latestEntryId(main.id), ctx);
    const generic = await main.fork(at, { ownership: { kind: "ownerless" } }, ctx);
    const id = await h.commit((tx) => threadFor(tx, main.id, at), ctx);
    const thread = await h.conversation(id, ctx);
    const parent = String(main.id),
      conversation = String(id);
    const api = modelSync(async () => ({ open, main: parent }));
    assert.equal(await api.sync({ parent, conversation }, ctx), null);
    await assert.rejects(api.sync({ parent: conversation, conversation }, ctx));
    await assert.rejects(api.sync({ parent, conversation: String(generic.id) }, ctx));
    const busy = await thread.submit(draft("Hello\n world"), ctx);
    const sync = (target) => h.commit((tx) => syncIdle(tx, main.id, target), ctx);
    const next = { model: { provider: "other", modelId: "B" }, thinkingLevel: "high" };
    await main.configure(next, ctx);
    assert.equal(await sync(id), "busy");
    assert.equal((await thread.agent(ctx)).model.modelId, "A");
    const queued = await thread.submit({ ...draft("Queued"), whenBusy: "followUp" }, ctx);
    assert.equal(await sync(id), "busy");
    gate.resolve();
    for (const result of await Promise.all([run.wait(ctx), busy.wait(ctx), queued.wait(ctx)]))
      assert.equal(result.status, "done");
    assert.deepEqual(requests.at(-1), ["local", "A"]);
    assert.equal((await thread.agent(ctx)).model.modelId, "A");
    assert.equal(await sync(generic.id), "unrelated");
    assert.equal(await sync(main.id), "unrelated");
    assert.equal(await sync(id), "updated");
    assert.equal(await sync(id), "unchanged");
    assert.equal((await thread.agent(ctx)).thinkingLevel, "high");
    const probe = await thread.submit(draft("Probe"), ctx);
    assert.equal((await probe.wait(ctx)).status, "done");
    assert.deepEqual(requests.at(-1), ["other", "B"]);
    assert.equal(await api.sync({ parent, conversation }, ctx), null);
    await h.close(ctx);
    open.durable = await boot();
    const restored = await open.durable.conversation(id, ctx);
    assert.deepEqual((await restored.agent(ctx)).model, next.model);
    assert.equal((await restored.agent(ctx)).thinkingLevel, "high");
    console.log("OK: synchronized model and thinking persisted across SQLite reopen");
    const original = await open.durable.conversation(main.id, ctx);
    await original.configure({ model: { provider: "local", modelId: "A" }, thinkingLevel: null }, ctx);
    assert.equal(await open.durable.commit((tx) => syncIdle(tx, main.id, id), ctx), "updated");
    assert.equal((await restored.agent(ctx)).thinkingLevel, (await original.agent(ctx)).thinkingLevel);
    assert.equal((await restored.agent(ctx)).model.modelId, "A");
    const db = open.durable;
    await (await original.submit(draft("New root"), ctx)).wait(ctx);
    const one = await db.commit((tx) => independentThread(tx, main.id), ctx);
    assert.equal(await db.commit((tx) => syncIdle(tx, main.id, one), ctx), "unchanged");
    console.log("OK: queued work retained old model; idle sync returned to A and cleared thinking");
  } finally {
    gate.resolve();
    await open.durable.close(ctx);
  }
}
