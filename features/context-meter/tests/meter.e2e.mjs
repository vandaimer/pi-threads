export async function beforeIndependent({ side }) {
  const meter = side.locator("[data-thread-meter]");
  await meter.getByText("Início sem mensagens do principal").click();
  await meter.getByText(/≈ 0 .*tokens/).waitFor();
  await meter.locator("button").click();
}

export async function afterIndependent({ side }) {
  const meter = side.locator("[data-thread-meter]");
  await meter.locator("button").click();
  await meter.getByText(/≈ [1-9].*tokens/).waitFor();
  await meter.getByText(/Tokens livres estimados/).waitFor();
  await meter.locator("button").click();
}
