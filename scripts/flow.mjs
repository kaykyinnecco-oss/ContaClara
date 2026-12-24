import assert from "node:assert/strict";
export default async function test(page) {
  page.setDefaultTimeout(10000);
  const click = (name) => page.getByText(name, { exact: true }).first().click();
  for (const m of [10, 11, 12]) {
    await page
      .locator("input[type=file]")
      .setInputFiles(".local/2026-" + m + ".pdf");
    await page.getByText("É esta a sua conta?").waitFor();
    await page.getByRole("checkbox").first().check();
    await page.getByRole("checkbox").last().check();
    await click("Sim, explicar minha conta");
    await page.locator(".amount").waitFor();
    await click("Quanto o solar abateu?");
    await click("O que estou pagando?");
    await click("Quanto economizei?");
    await page.locator("input[name=kwh]").fill(m === 10 ? "580" : "420");
    await click("Estimar economia");
    await page.locator(".saved").waitFor();
    if (m !== 12) await click("Escolher outra fatura");
  }
  assert.match(await page.locator(".saved").innerText(), /407,00/);
  await click("Contas anteriores");
  assert.equal(await page.locator(".history").count(), 3);
  await page.getByLabel("Excluir Outubro de 2026").click();
  const response = page.waitForResponse((r) => r.url().endsWith("/api/data"));
  await click("Confirmar exclusão");
  await page.locator("dialog").waitFor({ state: "hidden" });
  await response;
  await click("Contas anteriores");
  assert.equal(await page.locator(".history").count(), 2);
  await page.locator(".history").last().click();
  await page.getByText("Novembro de 2026", { exact: true }).first().waitFor();
  await click("Meu acesso");
  await click("Detalhes da assinatura");
  await page.getByText("Resumo da assinatura").waitFor();
  await page.screenshot({ path: "tmp/checkout.png" });
  await page.keyboard.press("Escape");
  for (const width of [320, 360, 390, 430, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const scale of [100, 200]) {
      await page.evaluate(
        (size) => (document.documentElement.style.fontSize = size + "%"),
        scale,
      );
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        )
      )
        console.log(
          await page.evaluate(() =>
            [...document.querySelectorAll("*")]
              .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
              .map((el) => [
                el.tagName,
                el.className,
                el.getBoundingClientRect().right,
              ]),
          ),
        );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "largura " + width + " zoom " + scale,
      );
    }
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = "100%"));
  await click("Meu acesso");
  await click("Sair");
  await page.waitForURL("**/entrar");
  console.log(
    "OK PDFs, confirmação, geração, histórico, atualização e exclusão",
  );
}
