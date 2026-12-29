import { copyPlugin, featureModules } from "./tests/fixtures.mjs";
// Contributor-only tests against an unmodified Pi Roam distribution.
import assert from "node:assert/strict";
import { aborted } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, rmSync, symlinkSync, realpathSync, readFileSync } from "node:fs";

if (!process.env.PI_ROAM_ROOT) throw Error("Set PI_ROAM_ROOT to the distribution containing apps/roam and packages.");
const base = realpathSync(process.env.PI_ROAM_ROOT),
  root = join(base, "apps/roam");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const { BACKGROUND_CONTEXT: ctx } = await import(base + "/packages/chord/dist/context/index.js");
const { builtFacet, pluginFacet } = await import(root + "/dist/src/api/v1/testing/plugin-facet.js");
const { WEB_MODULES } = await import(root + "/dist/src/web/web-modules.js");
const { stage } = await import(root + "/dist/src/plugin-sources/staging.js");
const { KINDS } = await import(root + "/dist/src/app.js");
const tmp = mkdtempSync(join(tmpdir(), "threads-test-"));
try {
  const preview = await stage(
    process.cwd(),
    undefined,
    {
      version,
      kinds: Object.keys(KINDS),
      hostPackages: new Set(["@earendil-works/pi-roam", "react", "react-dom"]),
      home: tmp,
      copies: tmp,
      roots: [],
      pluginDirs: [],
      admits: () => true,
      against: { revision: 0 },
      stateOf: () => "on",
      tools: new Map(),
      log: console.log,
    },
    ctx,
  );
  assert.equal(preview.kind, "staged", preview.why);
  assert.deepEqual(preview.warnings, []);
  assert.deepEqual(
    preview.plugins.map((p) => p.facets),
    [["web", "worker"]],
  );
  await pluginFacet(".", "worker", ctx);
  await builtFacet(".", "web", WEB_MODULES, ctx);
  console.log("OK: source preview, worker and web facets");
  const plugin = join(tmp, "source");
  copyPlugin(plugin);
  symlinkSync(base + "/node_modules", join(tmp, "node_modules"), "dir");
  const { Harness, createRegistry, InboxDoc, LiveDoc } = await import(base + "/packages/durable/dist/index.js");
  const { openNodeSqliteStorage } = await import(base + "/packages/durable/dist/storage/sqlite/node.js");
  const { inputDraft } = await import(root + "/dist/plugins/harness/contract.js");
  const { independentThread, threadFor } = await import(plugin + "/fork.ts");
  const { listThreads, renameThread, sources, ThreadOrigin } = await import(plugin + "/index-worker.ts");
  const { currentMembers } = await import(base + "/packages/chord/dist/contracts/contract.js");
  const { Source, ThreadInfo, Threads } = await import(plugin + "/contract.ts");
  const { t } = await import(plugin + "/strings.ts");
  assert.equal(ThreadInfo.properties.title.maxLength, 120);
  assert.equal(Source.properties.text.maxLength, 240);
  const renameTitle = currentMembers(Threads).methods.get("rename").args.normal.properties.title;
  assert.equal(renameTitle.minLength, 1);
  assert.equal(renameTitle.maxLength, 120);
  const { featureExtensions } = await import(plugin + "/features-worker.ts");
  const registry = createRegistry();
  for (const extension of featureExtensions) registry.install(extension);
  const { contextExtension, firstThreadInput, focus, prepareThread } = await import(plugin + "/context.ts");
  registry.install(contextExtension);
  function fixture(name) {
    const requests = [];
    const gate = Promise.withResolvers();
    const answer = {
      role: "assistant",
      content: [
        { type: "thinking", thinking: "PRIVATE" },
        { type: "text", text: "Answer" },
      ],
      timestamp: Date.now(),
      api: "fixture",
      provider: "local",
      model: "A",
      stopReason: "stop",
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
    };
    const models = {
      getAuth: () => null,
      getModel: (provider, id) => ({
        provider,
        id,
        api: "fixture",
        contextWindow: 64000,
        maxTokens: 4000,
        reasoning: true,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        input: ["text"],
      }),
      streamSimple(model, _, { signal }) {
        requests.push([model.provider, model.id]);
        return {
          async *[Symbol.asyncIterator]() {
            await Promise.race([gate.promise, aborted(signal, gate)]);
          },
          result() {
            return { ...answer, provider: model.provider, model: model.id, timestamp: Date.now() };
          },
        };
      },
    };
    const boot = async () =>
      Harness.open(await openNodeSqliteStorage(join(tmp, name + ".db")), { models, registry }, ctx);
    return { boot, requests, gate, answer, models };
  }
  const { boot, requests, gate, answer, models } = fixture("index");
  const open = { durable: await boot() };
  try {
    const h = open.durable,
      main = await h.root(ctx, { agent: { model: { provider: "local", modelId: "A" } } });
    const parent = String(main.id),
      list = () => listThreads(open, parent, ctx);
    const draft = (text) =>
      inputDraft(
        { kind: "person", name: "Fixture", person: "00000000-0000-7000-8000-000000000001" },
        text,
        [{ mention: {}, content: [{ type: "text", text: "PRIVATE MENTION" }] }],
        undefined,
        { messages: 1, text: "PRIVATE CHAT" },
      );
    const branch = (at) => h.commit((tx) => threadFor(tx, main.id, at), ctx);
    const initial = await h.commit((tx) => tx.latestEntryId(main.id), ctx);
    const blank = await h.commit((tx) => independentThread(tx, main.id), ctx);
    assert.equal(await h.commit((tx) => tx.latestEntryId(main.id), ctx), initial);
    assert.deepEqual((await (await h.conversation(blank, ctx)).context(ctx)).messages, []);
    assert.deepEqual(await list(), []);
    const run = await main.submit(draft("Root"), ctx);
    const at = await h.commit((tx) => tx.latestEntryId(main.id), ctx);
    const generic = await main.fork(at, { ownership: { kind: "ownerless" } }, ctx);
    assert.deepEqual((await sources(open, parent, 0, ctx)).items, [{ at, assistant: false, text: "Root" }]);
    const [id, again] = await Promise.all([branch(at), branch(at)]);
    assert.equal(id, again);
    assert.notEqual(id, generic.id);
    const key = String(id),
      thread = await h.conversation(id, ctx);
    const firstSend = () => open.durable.commit((tx) => prepareThread(tx, id, at), ctx);
    assert.equal(await firstSend(), true);
    // Exercise each busy guard before there is an input to disqualify the thread.
    await h.commit(async (tx) => {
      const live = await tx.doc(LiveDoc, id),
        inbox = await tx.doc(InboxDoc, id);
      live.run = {};
      assert.equal(await prepareThread(tx, id, at), false);
      delete live.run;
      live.compactions = [{}];
      assert.equal(await prepareThread(tx, id, at), false);
      delete live.compactions;
      inbox.items.push({});
      assert.equal(await prepareThread(tx, id, at), false);
      inbox.items.pop();
    }, ctx);
    await thread.configure({ thinkingLevel: "low" }, ctx);
    await h.commit(async (tx) => {
      for (let i = 0; i < 101; i++) await tx.appendEntry(id, { kind: "fixture.metadata", data: { i } });
    }, ctx);
    assert.equal(await firstSend(), true); // Retry without submitting.
    const seed = await thread.context(ctx);
    assert.equal(seed.head.head, at);
    assert.equal(seed.messages.length, 1);
    assert.ok(JSON.stringify(seed.messages).includes("Root"));
    assert.ok(!JSON.stringify(seed.messages).includes("PRIVATE CHAT"));
    const rename = (title) => renameThread(open, parent, key, title, ctx);
    assert.deepEqual(await list(), []);
    await assert.rejects(renameThread(open, parent, String(generic.id), "No", ctx));
    for (const title of ["", "   ", "x".repeat(121), "x".repeat(119) + "🧵"]) {
      await assert.rejects(rename(title), { code: "invalid", reason: "args", message: t.length });
    }
    const busy = await thread.submit(draft("Hello\n world"), ctx);
    const last = await h.commit((tx) => tx.latestEntryId(id), ctx);
    assert.deepEqual(await list(), [
      {
        conversation: key,
        parent,
        at,
        unnamed: true,
        titleFailed: false,
        title: "Hello world",
        count: 1,
        busy: true,
        lastAnswer: 0,
        answeredAt: 0,
        last,
      },
    ]);
    const next = { model: { provider: "other", modelId: "B" }, thinkingLevel: "high" };
    await main.configure(next, ctx);
    assert.equal((await thread.agent(ctx)).model.modelId, "A");
    const queued = await thread.submit({ ...draft("Queued"), whenBusy: "followUp" }, ctx);
    gate.resolve();
    for (const result of await Promise.all([run.wait(ctx), busy.wait(ctx), queued.wait(ctx)]))
      assert.equal(result.status, "done");
    assert.deepEqual(requests.at(-1), ["local", "A"]);
    const [item] = await list();
    assert.ok(item.answeredAt >= answer.timestamp);
    assert.equal(item.count, 4);
    assert.equal(item.busy, false);
    assert.equal((await thread.agent(ctx)).model.modelId, "A");
    assert.equal(await firstSend(), false); // Input is on the second page.
    assert.equal((await h.commit((tx) => firstThreadInput(tx, id, at), ctx)).id, last);
    const probe = await thread.submit(draft("Probe"), ctx);
    assert.equal((await probe.wait(ctx)).status, "done");
    assert.deepEqual(requests.at(-1), ["local", "A"]);
    const [updated] = await list();
    assert.equal(updated.count, 6);
    assert.equal(item.lastAnswer, item.last);
    assert.equal(updated.lastAnswer, updated.last);
    assert.ok(updated.lastAnswer > item.lastAnswer);
    Object.assign(gate, Promise.withResolvers());
    await thread.submit(draft("Correction"), ctx);
    const [pending] = await list();
    assert.ok(pending.last > updated.last);
    assert.deepEqual(pending, { ...updated, count: 7, last: pending.last, busy: true });
    await thread.abort(ctx);
    gate.resolve();
    const [stopped] = await list();
    assert.deepEqual(stopped, { ...pending, busy: false });
    for (const title of ["x", "x".repeat(119), "x".repeat(120), "x".repeat(118) + "🧵"]) {
      await rename(title);
      assert.equal((await list())[0].title, title);
    }
    await rename("  New\n title ");
    const second = await branch(await h.commit((tx) => tx.latestEntryId(main.id), ctx));
    const other = await h.conversation(second, ctx);
    const quoted = await other.context(ctx);
    assert.equal(quoted.messages.length, 1);
    assert.ok(JSON.stringify(quoted.messages).includes("Answer"));
    assert.ok(!/Root|PRIVATE/.test(JSON.stringify(quoted.messages)));
    await (await other.submit(draft("x".repeat(400)), ctx)).wait(ctx);
    assert.equal((await list())[0].title, "x".repeat(72));
    await renameThread(open, parent, String(second), "Chosen name", ctx);
    assert.equal((await list())[0].title, "Chosen name");
    await h.commit(async (tx) => {
      const add = (target, content) =>
        tx.appendEntry(target, { kind: "pi.assistant", model: [{ ...answer, content }] });
      await add(generic.id, answer.content);
      await add(id, [
        { type: "text", text: "Step" },
        { type: "toolCall", id: "1", name: "test", arguments: {} },
      ]);
      await add(id, [{ type: "text", text: "  " }]);
      for (let i = 0; i < 101; i++) await add(second, answer.content);
    }, ctx);
    await h.commit(async (tx) => {
      for (let i = 0; i < 65; i++) await tx.appendEntry(main.id, { kind: "pi.assistant", model: [answer] });
    }, ctx);
    const first = await sources(open, parent, 0, ctx);
    assert.equal(first.items.length, 60);
    assert.ok(first.next);
    const older = await sources(open, parent, first.next, ctx);
    assert.ok(older.items.every((row) => row.at < first.next));
    assert.equal(older.items.at(-1).at, at);
    assert.equal(older.next, 0);
    const cached = await list();
    await h.close(ctx);
    open.durable = await boot();
    assert.equal(await firstSend(), false);
    const rows = await list();
    assert.deepEqual(rows, cached);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].count, 103);
    assert.equal(rows[0].title, "Chosen name");
    assert.deepEqual(rows[1], { ...stopped, title: "New title", unnamed: false });
    const original = await open.durable.conversation(main.id, ctx);
    await original.configure({ model: { provider: "local", modelId: "A" }, thinkingLevel: null }, ctx);
    // Simulate a pre-0.9.4 thread. Its own messages must survive a one-time cut.
    const db = open.durable;
    const write = async (text) => {
      const input = draft(text);
      return db.commit(
        (tx) =>
          tx.appendEntry(main.id, {
            ...input.entry,
            model: [{ role: "user", timestamp: Date.now(), content: input.content }],
          }),
        ctx,
      );
    };
    const earlier = await write("Earlier discussion");
    const chosen = await write("Chosen message");
    await write("Later discussion");
    const old = await original.fork(chosen.id, { ownership: { kind: "ownerless" } }, ctx);
    await db.commit(async (tx) => {
      Object.assign(await tx.doc(ThreadOrigin, old.id), { thread: old.id, parent: main.id, at: chosen.id });
    }, ctx);
    await (await old.submit(draft("Old thread reply"), ctx)).wait(ctx);
    const before = JSON.stringify((await old.context(ctx)).messages);
    assert.ok(before.includes("Earlier discussion"));
    const prepare = () => db.commit((tx) => prepareThread(tx, old.id, chosen.id), ctx);
    assert.equal(await prepare(), false);
    const cut = await old.context(ctx);
    assert.equal(cut.head.head, chosen.id);
    assert.ok(!JSON.stringify(cut.messages).includes("Earlier discussion"));
    assert.ok(JSON.stringify(cut.messages).includes("Chosen message"));
    assert.ok(JSON.stringify(cut.messages).includes("Old thread reply"));
    assert.equal(await prepare(), false);
    assert.equal((await old.context(ctx)).head.id, cut.head.id);
    await (await old.submit(draft("New thread reply"), ctx)).wait(ctx);
    assert.equal((await list()).find((row) => row.conversation === String(old.id)).count, 4);
    assert.ok(!JSON.stringify((await old.context(ctx)).messages).includes("Earlier discussion"));
    assert.ok(JSON.stringify((await original.context(ctx)).messages).includes("Earlier discussion"));
    const fresh = await db.commit((tx) => threadFor(tx, main.id, earlier.id), ctx);
    assert.notEqual(fresh, old.id);
    const focused = await db.conversation(fresh, ctx);
    const actual = JSON.stringify((await focused.context(ctx)).messages);
    assert.ok(
      actual.includes("Earlier discussion") && !/Chosen message|PRIVATE CHAT|Later discussion|Root/.test(actual),
    );
    const tip = await write("Not a source");
    const start = () => db.commit((tx) => independentThread(tx, main.id), ctx);
    const [one, two] = await Promise.all([start(), start()]);
    assert.notEqual(one, two);
    const anchored = await db.commit((tx) => threadFor(tx, main.id, tip.id), ctx);
    assert.ok(![one, two].includes(anchored));
    const independent = await db.conversation(one, ctx);
    assert.deepEqual((await independent.context(ctx)).messages, []);
    const independentAt = await db.commit((tx) => tx.latestEntryId(one), ctx);
    assert.equal(await db.commit((tx) => prepareThread(tx, one, independentAt), ctx), true);
    await (await independent.submit(draft("Separate topic"), ctx)).wait(ctx);
    assert.equal(await db.commit((tx) => prepareThread(tx, one, independentAt), ctx), false);
    assert.equal(await db.commit((tx) => tx.latestEntryId(main.id), ctx), tip.id);
    const [row] = await list();
    assert.equal(row.conversation, String(one));
    assert.equal(row.at, 0);
    assert.equal(row.count, 2);
    assert.equal(row.title, "Separate topic");
    assert.ok(!(await list()).some((r) => r.conversation === String(two)));
    console.log("OK: independent threads, distinct siblings, no main writes or inherited model messages");
    const reset = await original.fork(chosen.id, { ownership: { kind: "ownerless" } }, ctx);
    await db.commit(async (tx) => {
      Object.assign(await tx.doc(ThreadOrigin, reset.id), { thread: reset.id, parent: main.id, at: chosen.id });
    }, ctx);
    await reset.reset("Keep this handoff", ctx);
    const saved = await reset.context(ctx);
    await db.commit((tx) => focus(tx, reset.id, chosen.id), ctx);
    assert.deepEqual(await reset.context(ctx), saved);
    const fullSource = "x".repeat(240);
    for (const [input, expected] of [
      [fullSource, fullSource],
      [fullSource + "y", fullSource],
      ["x".repeat(238) + "🧵", "x".repeat(238) + "🧵"],
      ["x".repeat(239) + "🧵", "x".repeat(239)],
    ]) {
      const entry = await write(input);
      const [latest] = (await sources(open, parent, 0, ctx)).items;
      assert.equal(latest.at, entry.id);
      assert.equal(latest.text, expected);
    }
    for await (const { module } of featureModules("tests/*.integration.mjs"))
      await module.default({
        plugin,
        open,
        main,
        original,
        ctx,
        db,
        base,
        seed,
        at,
        independent,
        saved,
        write,
        models,
        answer,
        draft,
        fixture,
        shortThread: key,
        unrelated: String(generic.id),
        independentKey: String(one),
      });
    console.log(
      "OK: both source roles, no earlier history, one-time upgrade preserving thread replies and main context",
    );
    console.log(
      "OK: index, pagination, busy status, ordering, fork and inheritance exclusions, clean excerpts, titles and SQLite reopen.",
    );
  } finally {
    gate.resolve();
    await open.durable.close(ctx);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
