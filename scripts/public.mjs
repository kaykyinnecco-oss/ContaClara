import { chromium, webkit } from "playwright";
import { mkdirSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const origin = process.env.TEST_URL || "http://localhost:3190";
mkdirSync("tmp/screens", { recursive: true });
const widths = [320, 360, 390, 430, 768, 1024, 1440];
const engines = [[chromium, { channel: process.env.CHANNEL || "chrome" }]];
if (existsSync(webkit.executablePath())) engines.push([webkit, {}]);
for (const [engine, opts] of engines) {
  const browser = await engine.launch(opts);
  try {
    const page = await browser.newPage({
      reducedMotion: "reduce",
      locale: "pt-BR",
    });
    const failures = [];
    page.on("pageerror", (e) => failures.push(e.name));
    page.on("console", (m) => {
      if (m.type() === "error" && !/401|403|400/.test(m.text()))
        failures.push(m.text().slice(0, 125));
    });
    page.setDefaultTimeout(14000);
    for (const path of ["/", "/entrar"]) {
      await page.goto(origin + path, { waitUntil: "networkidle" });
      assert.equal(new URL(page.url()).origin, origin);
      assert.doesNotMatch(
        await page.locator("body").innerText(),
        /assinatura|simulaç|convite|exemplo fictício|Criar conta|previsto/i,
      );
      for (const width of widths) {
        const height = width === 1024 ? 600 : width === 1440 ? 960 : 844;
        await page.setViewportSize({ width, height });
        for (const scale of [100, 200]) {
          await page.evaluate(async (n) => {
            document.documentElement.style.fontSize = n + "%";
            await document.fonts.ready;
          }, scale);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          );
          assert.ok(
            overflow <= 1,
            [engine.name(), path, width, scale, overflow].join(" "),
          );
          if (scale === 100)
            await page.screenshot({
              path:
                "tmp/screens/" +
                engine.name() +
                (path === "/" ? "-home-" : "-login-") +
                width +
                ".png",
              fullPage: true,
            });
        }
      }
      await page.evaluate(
        () => (document.documentElement.style.fontSize = "100%"),
      );
      if (path === "/") {
        await page.getByText("Entrar no Conta Clara", { exact: true }).click();
        await page.waitForURL("**/entrar");
      } else {
        await page.setViewportSize({ width: 390, height: 425 });
        await page.getByLabel("Mostrar senha").click();
        await page.getByLabel("Ocultar senha").click();
        await page.locator("[name=email]").focus();
        await page.keyboard.press("Tab");
        assert.ok(
          await page
            .locator("[name=password]")
            .evaluate((e) => e === document.activeElement),
        );
        await page.getByText("Esqueci minha senha").click();
        await page.getByText("Enviar link").waitFor();
        await page.getByText("Voltar para entrar").click();
      }
    }
    await page.goto(origin + "/app");
    assert.equal(new URL(page.url()).pathname, "/entrar");
    for (const path of ["/api/data", "/api/auth"]) {
      const r = await page.request.post(origin + path, {
        headers: { origin },
        data: path.endsWith("data")
          ? { action: "history" }
          : {
              mode: "signup",
              email: "test@example.invalid",
              password: "",
              remember: false,
            },
      });
      assert.equal(r.status(), path.endsWith("data") ? 401 : 403);
    }
    await page.goto(origin + "/auth/callback?recuperar=1&error=access_denied");
    await page.getByText(/Esse link venceu/).waitFor();
    await page.goto(origin + "/entrar?recuperar=1");
    await page.getByText("Enviar link").waitFor();
    console.log(engine.name(), widths, "100% e 200%", failures);
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
}
