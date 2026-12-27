import { existsSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

let failed = false;
const failTitle = process.env.FAIL_TITLE === "1";
const disableFirst = process.env.DISABLE_FIRST === "1";
const automatic = (page) => page.locator("[data-pithreads-auto]");

// The title and reply can reach the simulated provider in either order.
const firstTitle = "Generated first topic",
  otherTitle = "Generated other topic";
export function auxiliary(body) {
  if (!body.includes("word thread title")) return;
  if (failTitle && !failed && body.includes("Other branch")) {
    failed = true;
    return { error: "Simulated title failure" };
  }
  return { content: body.includes("Other branch") ? otherTitle : firstTitle };
}

export async function initialSettings({ page }) {
  assert.equal(await automatic(page).getAttribute("aria-checked"), "true");
}
export async function beforeFirst({ button }) {
  await button(disableFirst ? "Disable" : "Got it").click();
}
export async function afterFirst({ page, slot, calls, personal, closePersonal, button, action }) {
  if (disableFirst) {
    await slot("answer").filter({ hasText: "2 replies" }).waitFor();
    await personal();
    assert.equal(await automatic(page).getAttribute("aria-checked"), "false");
    assert.deepEqual(calls, ["sample-a", "sample-a"]);
    await closePersonal();
    await button("Thread options").click();
    await action("Generate AI title").click();
    await button("Confirm and generate").click();
  }
  await slot("rail").filter({ hasText: firstTitle }).waitFor();
}
export async function secondSettings({ page, calls }) {
  assert.equal(calls.length, 4);
  if (((await automatic(page).getAttribute("aria-checked")) === "true") !== failTitle) await automatic(page).click();
}
export async function beforeOther({ button }) {
  assert.equal(await button("Entendi").count(), 0);
}
export async function afterOther({ page, slot, calls, personal, closePersonal, button, action }) {
  await page.waitForTimeout(500);
  const beforeManual = failTitle ? 6 : 5;
  assert.equal(calls.length, beforeManual);
  assert.equal(failed, failTitle);
  await button("Opções da thread").click();
  await action("Gerar título com IA").click();
  await button("Confirmar e gerar").click();
  await slot("rail").filter({ hasText: otherTitle }).waitFor();
  assert.equal(calls[beforeManual], "sample-b");
  if (failTitle) {
    await personal();
    await automatic(page).click();
    await closePersonal();
  }
  console.log(
    "OK: title notice, " +
      (disableFirst ? "immediate opt-out" : "automatic generation") +
      ", " +
      (failTitle ? "failure recovery" : "manual generation"),
  );
}
export async function namedMenu({ action }) {
  assert.equal(await action("Gerar título com IA").count(), 0);
}
export async function retainedSettings({ page, reinstalled }) {
  const source = process.env.THREADS_REINSTALL_SOURCE;
  if (reinstalled && source && !existsSync(join(source, "features/automatic-titles")))
    assert.equal(await automatic(page).count(), 0);
  else assert.equal(await automatic(page).getAttribute("aria-checked"), "false");
}

export default async function ({ slot }) {
  // The generated name of the human branch must survive even without this feature.
  return async () => {
    await slot("rail").filter({ hasText: otherTitle }).waitFor();
  };
}
