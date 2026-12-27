import assert from "node:assert/strict";

export default async function ({ page, alpha, locale }) {
  assert.equal(await page.locator('nav button[title="Other"] [role="img"]').count(), 0);
  if (locale === "pt-BR") {
    assert.match(await page.locator('[data-populated="true"]').innerText(), /2 respostas · Não lida/);
    return;
  }
  assert.match(await page.locator('[data-populated="true"]').innerText(), /2 replies · Unread/);
  assert.ok(
    await alpha.evaluate((button) => {
      const dot = button.lastElementChild;
      return (
        dot.getAttribute("aria-label") === "Unread" &&
        dot.offsetWidth === 7 &&
        dot.getBoundingClientRect().right <= button.getBoundingClientRect().right
      );
    }),
  );
  const toggle = page.locator("nav [aria-expanded]").first();
  await toggle.press("Space");
  await toggle.locator('[aria-label="Unread"]').waitFor();
  await toggle.press("Space");
}
