import assert from "node:assert/strict";

const originSlot = (page) => page.locator('[data-pi-threads-slot="origin"]');

export async function answerOpened({ page }) {
  const origin = originSlot(page);
  const original = page.locator("[data-transcript]").last().locator('[data-transcript-answer="final"]').first();
  await origin.getByText("Show more").waitFor();
  const preview = await origin.locator("[dir=auto]").innerText();
  assert.match(preview, /bold label/);
  assert.doesNotMatch(preview, /\*\*|###|example\.invalid/);
  assert.equal(await original.isVisible(), false);
  assert.equal(await page.locator("[data-transcript]").last().locator("[data-transcript-user]:visible").count(), 0);
  assert.ok(
    await origin.locator("[dir=auto]").evaluate((node) => {
      const height = parseFloat(getComputedStyle(node).lineHeight);
      return node.scrollHeight > node.clientHeight && node.clientHeight <= Math.ceil(3 * height);
    }),
  );
  assert.equal(
    await page.locator("[data-transcript]").first().locator('[data-transcript-answer="final"]').first().isVisible(),
    true,
  );
  await origin.getByText("Show more").click();
  await original.waitFor();
  await origin.getByText("Show less").click();
  await original.waitFor({ state: "hidden" });
}

export async function questionOpened({ page }) {
  const origin = originSlot(page);
  await origin.getByText("Mostrar mais").click();
  await page.locator("[data-transcript]").last().locator("[data-transcript-user]").first().waitFor();
  await origin.getByText("Mostrar menos").click();
}

export async function answerReopened({ page }) {
  const origin = originSlot(page);
  await origin.getByText("Mostrar mais").waitFor();
}

export async function pluginRemoved({ page }) {
  const origin = originSlot(page);
  assert.equal(await origin.count(), 0);
}
