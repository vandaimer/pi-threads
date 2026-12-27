// Test-only: exercise the installed store's actual choice checks with in-memory table doubles.
import assert from "node:assert/strict";
import { realpathSync } from "node:fs";

export default async function () {
  const base = realpathSync(process.env.PI_ROAM_ROOT);
  const { serveStore, AgentStore } = await import(base + "/apps/roam/dist/plugins/sessions/store.js");
  let make;
  serveStore({
    serve: (kind, factory) => {
      if (kind === AgentStore) make = factory;
    },
  });
  const tables = [];
  let mode;
  const tx = {
    get: async (table) =>
      table === tables[0]
        ? { main: "1", agentThing: "test", session: "sample" }
        : table === tables[1] && mode === "named"
          ? { name: "child" }
          : table === tables[2] && mode === "reported"
            ? {}
            : undefined,
    put() {},
    update() {},
  };
  const store = make(
    {},
    {
      table: (x) => {
        tables.push(x);
        return x;
      },
      queries: () => {},
      registry: () => {},
      tx: (f) => f(tx),
    },
  );
  for (mode of ["main", "fork", "named", "reported"]) {
    const set = () =>
      store.setModel(
        { agentThing: "test", conversation: mode === "main" ? "1" : "17", model: { provider: "local", model: "B" } },
        {},
      );
    if (mode === "fork") await assert.rejects(set, /has no conversation 17/);
    else await set();
    console.log(mode, mode === "fork" ? "rejected" : "accepted");
  }
}
