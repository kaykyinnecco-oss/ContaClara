import { checkCopy } from "./check-copy.mjs";
import { PDFDocument } from "pdf-lib";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
export default async function test(page) {
  page.setDefaultTimeout(10000);
  const click = (name) => page.getByText(name, { exact: true }).first().click();
  const blank = await PDFDocument.create();
  blank.addPage();
  const invalid = [
    [Buffer.from("não é PDF"), /não é um PDF/],
    [Buffer.alloc(8 * 1024 * 1024 + 1), /até 8 MB/],
    [Buffer.from(await blank.save()), /digitalizado/],
  ];
  if (existsSync("tmp/protected.pdf")) invalid.push([null, /protegido/]);
  for (const [buffer, pattern] of invalid) {
    await page
      .locator("input[type=file]")
      .setInputFiles(
        buffer
          ? { buffer, name: "teste.pdf", mimeType: "application/pdf" }
          : "tmp/protected.pdf",
      );
    await page
      .locator("main [role=alert]")
      .filter({ hasText: pattern })
      .waitFor();
    await page.getByText("Preencher manualmente", { exact: true }).waitFor();
  }
  console.log("Arquivos rejeitados com nova tentativa", invalid.length);
  for (const m of [10, 11, 12]) {
    await page
      .locator("input[type=file]")
      .setInputFiles(".local/2026-" + m + ".pdf");
    await page.locator(".amount").waitFor();
    assert.equal(await page.locator(".review").count(), 0);
    await click("Energia e créditos");
    await click("Cobranças e impostos");
    await click("Estimar economia total");
    await page.locator("input[name=kwh]").fill(m === 10 ? "580" : "420");
    await click("Calcular economia");
    await page.locator(".projection .saved").waitFor();
    await click("Salvar no histórico");
    await click("Substituir resumo");
    await click("Resumo salvo no histórico");
    if (m !== 12) await click("Escolher outra fatura");
  }
  assert.match(await page.locator(".projection .saved").innerText(), /407,00/);
  await click("Contas anteriores");
  assert.equal(await page.locator(".history").count(), 3);
  checkCopy(await page.locator("main").innerText(), "resultado e histórico");
  await page.screenshot({ path: "tmp/historico.png" });
  await page.getByLabel("Excluir Outubro de 2026").click();
  await click("Cancelar");
  assert.equal(await page.locator(".history").count(), 3);
  await page.getByLabel("Excluir Outubro de 2026").click();
  const response = page.waitForResponse((r) => r.url().endsWith("/api/data"));
  await click("Confirmar exclusão");
  await page.locator("dialog").waitFor({ state: "hidden" });
  await response;
  await click("Contas anteriores");
  assert.equal(await page.locator(".history").count(), 2);
  await page.locator(".history").last().click();
  await page
    .locator(".amount")
    .filter({ hasText: /Novembro de 2026/ })
    .waitFor();
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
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
  await click("Escolher outra fatura");
  await click("Preencher manualmente");
  await click("Imóvel e período de leitura");
  await page.locator(".review select").first().selectOption("33050071000158");
  for (const width of [320, 360, 390, 430, 768, 1024, 1440, 390]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "revisão em " + width,
    );
  }
  await page.locator(".review select").first().selectOption("60444437000146");
  await page.locator("[name=category]").selectOption("B1");
  await page.locator("[name=profile]").selectOption("local");
  await click("Energia e créditos em kWh");
  await click("Cobranças em reais");
  await click("Dados para estimar a economia");
  await page.locator("[name=floor]").selectOption("30");
  for (const [name, v] of Object.entries({
    installation: "00009992",
    month: "2026-12",
    start: "2026-11-15",
    end: "2026-12-15",
    total: "163,00",
    consumed: "300",
    injected: "220",
    offset: "220",
    "item-light": "20",
    city: "Rio de Janeiro",
    taxPercent: "20",
    extra: "0",
  }))
    await page.locator("[name=" + name + "]").fill(v);
  for (const name of ["constant"])
    await page.locator("[name=" + name + "]").check();
  await page.screenshot({ path: "tmp/manual.png", fullPage: true });
  await click("Ver resumo");
  await page.locator(".amount").waitFor();
  await click("Estimar economia total");
  await page.locator("input[name=kwh]").fill("420");
  await click("Calcular economia");
  await page.locator(".projection .saved").waitFor();
  assert.match(await page.locator(".projection .saved").innerText(), /407,35/);
  await click("Salvar no histórico");
  await click("Resumo salvo no histórico");
  await page.reload();
  await page.locator(".amount").waitFor();
  await click("Contas anteriores");
  await page.locator(".history").filter({ hasText: /LIGHT/i }).last().click();

  await page.locator(".projection .saved").waitFor();
  assert.match(await page.locator(".projection .saved").innerText(), /407,35/);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "share", { value: undefined }),
  );
  await page.bringToFront();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await click("Compartilhar resumo");
  await page.locator("dialog[open]").waitFor();
  const summary = (await page.getByText("Resumo copiado.").count())
    ? await page.evaluate(() => navigator.clipboard.readText())
    : await page.locator("dialog[open]").innerText();
  checkCopy(summary, "resumo compartilhado");
  checkCopy(await page.locator(".print").textContent(), "relatório mensal");
  assert.match(summary, /407,35/);
  assert.doesNotMatch(summary, /00009992|60444437000146/);
  await page.keyboard.press("Escape");
  await page.pdf({ path: "tmp/relatorio.pdf", format: "A4" });
  await click("Corrigir dados");
  await page.locator("[name=total]").fill("164,00");
  await click("Aplicar correções");
  await page
    .locator(".amount")
    .filter({ hasText: /164,00/ })
    .waitFor();
  await click("Salvar no histórico");
  await click("Substituir resumo");
  await click("Resumo salvo no histórico");
  await click("Contas anteriores");
  assert.equal(await page.locator(".history").count(), 3);
  await page.keyboard.press("Escape");
  await click("Corrigir dados");

  await page.locator("[name=total]").fill("99999,99");
  await click("Aplicar correções");
  await page
    .locator(".amount")
    .filter({ hasText: /99.999,99/ })
    .waitFor();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.reload();
  await page.locator(".amount").waitFor();
  await click("Contas anteriores");
  assert.equal(
    await page
      .locator(".history")
      .filter({ hasText: /164,00/ })
      .count(),
    1,
  );
  assert.equal(
    await page
      .locator(".history")
      .filter({ hasText: /99.999,99/ })
      .count(),
    0,
  );
  await page.keyboard.press("Escape");

  await click("Meu acesso");
  await click("Sair");
  await page.waitForURL("**/entrar");
  console.log(
    "OK PDFs, confirmação, geração, histórico, atualização e exclusão",
  );
}
