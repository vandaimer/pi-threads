import assert from "node:assert/strict";

// Keep the first answer pending until the person has left the thread. A history
// migration may start on an older plugin that does not implement these semantics.
const gate = Promise.withResolvers();
export function beforeReply({ messages }) {
  if (!process.env.THREADS_INITIAL_SOURCE && JSON.stringify(messages.at(-1)).includes("Independent idea"))
    return gate.promise;
}

export async function independentPending({ page, slot, button }) {
  if (process.env.THREADS_INITIAL_SOURCE) return;
  const rail = slot("rail").filter({ hasText: "Independent idea" });
  const dot = rail.locator('[aria-label="Não lida"]');
  const row = page.locator("[data-pi-threads-header] + div button").filter({ hasText: "Independent idea" });
  try {
    await rail.locator('[aria-label="Em andamento"]').waitFor();
    await button("Voltar para threads").click();
    await row.locator('[aria-label="Em andamento"]').waitFor();
    assert.doesNotMatch(await row.innerText(), /Não lida/);
    assert.equal(await dot.count(), 0);
  } finally {
    gate.resolve();
  }
  await row.getByText("Não lida", { exact: false }).last().waitFor();
  await dot.waitFor();
  await row.click();
  await dot.waitFor({ state: "detached" });
  console.log("OK: only a completed background reply sets unread; opening it clears the badge");
}
