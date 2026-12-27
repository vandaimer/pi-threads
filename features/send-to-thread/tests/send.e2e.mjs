import assert from "node:assert/strict";

export default async function ({ page, control, editors, send, requests, slot, waitText }) {
  const initialRequests = requests.length;
  const users = await slot("user").count(),
    answers = await slot("answer").count();
  const direct = page.locator("[data-thread-send]");
  const size = await control.boundingBox();
  await editors.first().fill("Test draft");
  await direct.waitFor();
  assert.equal(await direct.getAttribute("title"), "Enviar para uma thread");
  assert.equal((await direct.boundingBox()).width, size.width);
  await editors.first().fill("");
  await direct.waitFor({ state: "detached" });
  assert.equal(await control.getAttribute("title"), "Abrir threads");
  for (const name of ["A1", "A2", "A3"]) {
    await editors.first().fill("Task " + name);
    await direct.click();
    await page.waitForFunction(() => !document.querySelector("[contenteditable=true]").textContent.trim());
    await direct.waitFor({ state: "detached" });
    await page
      .locator("[data-thread-task]")
      .filter({ hasText: "Task " + name })
      .waitFor();
  }
  await page.waitForFunction(() => document.querySelectorAll("[data-thread-task]").length === 3);
  await send(editors.first(), "Fourth normal input");
  const taskLinks = page
    .locator("[data-row-key]")
    .filter({ has: page.locator("[data-thread-task]") })
    .locator("button[data-populated=true]");
  await taskLinks.nth(2).waitFor();
  await slot("answer").nth(answers).waitFor();
  assert.equal(requests.length, initialRequests + 4);
  for (const name of ["A1", "A2", "A3"]) {
    const matching = requests.slice(initialRequests).filter((r) => JSON.stringify(r.messages).includes("Task " + name));
    assert.equal(matching.length, 1);
    assert.ok(JSON.stringify(matching[0].messages).includes("side thread"));
  }
  console.log("OK: direct A1/A2/A3 and normal fourth send");
  assert.equal(await slot("user").count(), users + 4);
  assert.equal(await slot("answer").count(), answers + 1);
  return async () => {
    await taskLinks.nth(2).waitFor();
    if (process.env.THREADS_EXPECT_CORE_ONLY === "1") {
      await editors.first().fill("Ordinary draft");
      assert.equal(await control.getAttribute("title"), "Abrir threads");
      assert.equal(await direct.count(), 0);
      await editors.first().fill("");
    }
    await taskLinks.nth(1).click();
    await waitText(page.locator("[data-pi-threads-conversation]"), "Task A2");
    assert.doesNotMatch(await page.locator("[data-pi-threads-conversation]").innerText(), /Task A[13]/);
  };
}
