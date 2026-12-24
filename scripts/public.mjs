import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
});
const url = process.env.TEST_URL || "http://localhost:3190";
mkdirSync("tmp/screens", { recursive: true });
try {
  for (const width of [390, 320, 360, 430, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 1440 ? 950 : 844 },
      locale: "pt-BR",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(7000);
    page.on("pageerror", (e) => console.error(e.message));
    const check = async () => {
      await page.evaluate(() => document.fonts.ready);
      const full = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      if (full > width + 1) console.error("Overflow", width, full, page.url());
    };
    await page.goto(url, { waitUntil: "networkidle" });
    await check();
    await page.screenshot({
      path: "tmp/screens/home-" + width + ".png",
      fullPage: true,
    });
    await page.getByText("Ver como funciona").click();
    if (width < 800) {
      await page.getByLabel("Próxima tela").click();
      await page.getByLabel("Tela anterior").click();
    }
    await page.getByLabel("Ampliar · Escolha a fatura").click();
    await page.keyboard.press("Escape");
    await page.getByText("Quais contas são aceitas?").click();
    await page.getByText("Preciso do aplicativo das placas?").click();
    await page.addStyleTag({ content: "html{font-size:200%!important}" });
    await check();
    await page.addStyleTag({ content: "html{font-size:100%!important}" });
    await page.getByText("Ver assinatura").click();
    await page.waitForURL("**/entrar?plano=1");
    await check();
    await page.screenshot({ path: "tmp/screens/login-" + width + ".png" });
    await page.getByLabel("Mostrar senha").click();
    await page.getByText("Criar conta").click();
    await page.getByText("Voltar para entrar").click();
    await page.getByText("Esqueci minha senha").click();
    await page.getByText("Voltar para entrar").click();
    await page.goto(url + "/app");
    assert.match(page.url(), /\/entrar/);
    const api = await page.request.post(url + "/api/data", {
      headers: { origin: url },
      data: { action: "history" },
    });
    assert.equal(api.status(), 401);
    console.log("OK", width);
    await page.close();
  }
} finally {
  await browser.close();
}
