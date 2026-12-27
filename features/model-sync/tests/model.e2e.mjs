import assert from "node:assert/strict";

export default async function ({ requests }) {
  const turn = (text) => requests.find((r) => JSON.stringify(r.messages.at(-1)).includes(text));
  assert.equal(turn("First branch").model, "sample-a");
  assert.equal(turn("Second message").model, "sample-b");
  console.log("OK: existing thread follows the new session model on its next reply");
}
