import { checkPlans, checkLayout } from "./plans.mjs";
import { checkCopy, checkSources } from "./check-copy.mjs";
import { chromium, webkit } from "playwright";
import { mkdirSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
checkSources();
async function checkPage(page) {
  const content = await page
    .locator("body")
    .evaluate((el) =>
      [
        el.innerText,
        ...Array.from(
          el.querySelectorAll("details, [alt], [aria-label], [placeholder]"),
          (e) =>
            [
              e.tagName === "DETAILS" ? e.textContent : "",
              e.getAttribute("alt"),
              e.getAttribute("aria-label"),
              e.getAttribute("placeholder"),
            ].join(" "),
        ),
      ].join(" "),
    );
  checkCopy(content, new URL(page.url()).pathname);
}
async function checkRing(page, context) {
  const dims = await page.locator(".ring").evaluate((ring) => {
    const box = ring.getBoundingClientRect();
    const hole = ring.querySelector("span").getBoundingClientRect();
    const strong = ring.querySelector("strong");
    const caption = ring.querySelector("small");
    const range = document.createRange();
    range.selectNodeContents(strong);
    const number = strong.getBoundingClientRect(),
      label = caption.getBoundingClientRect();
    const dx = Math.abs(
      (number.left + number.right - box.left - box.right) / 2,
    );
    const dy = Math.abs((number.top + label.bottom - box.top - box.bottom) / 2);
    return {
      diameter: box.width,
      outerError: Math.abs(box.width - box.height),
      innerError: Math.abs(hole.width - hole.height),
      dx,
      dy,
      lines: range.getClientRects().length,
      fits:
        range.getBoundingClientRect().width <= hole.width &&
        label.width <= hole.width &&
        label.bottom <= hole.bottom &&
        number.top >= hole.top,
    };
  });
  const info = context + " " + JSON.stringify(dims);
  assert.ok(
    dims.diameter >= 150 && dims.outerError < 1 && dims.innerError < 1,
    info,
  );
  assert.ok(dims.dx < 2 && dims.dy < 2 && dims.fits, info);
  assert.equal(dims.lines, 1, info);
}
const origin = process.env.TEST_URL || "http://localhost:3190";
mkdirSync("tmp/screens", { recursive: true });
const widths = [320, 360, 390, 430, 768, 1024, 1280, 1366, 1440, 1920];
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
      await checkPage(page);
      assert.doesNotMatch(
        await page.locator("body").innerText(),
        /assinatura indisponível|vendas ainda|simulação fictícia|convite|exemplo fictício|preço previsto|em breve|assinar por|revisão local/i,
      );
      if (path === "/") await checkPlans(page);
      for (const width of widths) {
        const height =
          width === 1024
            ? 600
            : width === 1440
              ? 960
              : width === 1920
                ? 1080
                : 844;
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
          if (path === "/") {
            await checkRing(page, [engine.name(), width, scale].join(" "));
            await checkLayout(
              page,
              engine.name(),
              width,
              scale,
              origin.startsWith("https:") ? "tmp/plans-production" : null,
            );
          }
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
        const check = (selector, text) =>
          page.locator(selector).getByText(text).first().waitFor();

        assert.equal(
          await page
            .locator('a[href*="plano="],a[href*="checkout"],form,#plano button')
            .count(),
          process.env.EXPECT_SALES === "true" ? 2 : 0,
        );
        assert.equal(await page.locator(".steps article").count(), 3);
        assert.equal(await page.locator(".faq summary").count(), 5);
        assert.equal(await page.locator(".showcase figcaption").count(), 0);
        assert.equal(
          await page.locator(".showcase img").getAttribute("src"),
          "/resumo.webp",
        );
        assert.match(
          await page.locator(".galleryHint").innerText(),
          /^(Toque|Clique) em uma tela para ampliar$/,
        );
        await check(".story .signature", /Entenda seus créditos de energia/);
        await check(
          ".story",
          /Imagine duas contas com o mesmo consumo de 300 kWh da rede/,
        );
        await check(".offer h2", /Sua conta de luz explicada todo mês/i);
        assert.equal(await page.locator(".bars > div").count(), 2);
        assert.equal(await page.locator(".chart tbody tr").count(), 3);
        assert.equal(await page.locator("footer a").count(), 5);
        await check(".savings dl", /R\$ 407,00/);
        await check(".ring", /71,4%/);
        await page.getByText("Ver como funciona").click();
        await page.waitForURL("**/#como");
        const slides = page.locator(".slide");
        assert.equal(await slides.count(), 3);
        for (const slide of await slides.all()) {
          await slide.scrollIntoViewIfNeeded();
          await slide.locator("img").evaluate((i) => i.decode());
        }
        await slides.nth(1).click();
        const modal = page.locator("dialog[open]");
        await modal.waitFor();
        await page.keyboard.press("ArrowRight");
        await check("dialog", "3 de 3");
        await modal.getByLabel("Próxima tela").click();
        await check("dialog", "1 de 3");
        await page.keyboard.press("Escape");
        await modal.waitFor({ state: "hidden" });
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(await page.locator(".slide:visible").count(), 1);
        const control = page.locator(".gallery > .controls");
        await control.getByLabel("Tela anterior").click();
        await check(".slide.active", "Confira sua economia");
        await control.getByLabel("Próxima tela").click();
        const swipe = async (x, y) => {
          const el = page.locator(".slide.active");
          await el.dispatchEvent("touchstart", {
            touches: [{ identifier: 1, clientX: 300, clientY: 320 }],
          });
          await el.dispatchEvent("touchend", {
            changedTouches: [{ identifier: 1, clientX: x, clientY: y }],
          });
        };
        await swipe(200, 100);
        await check(".slide.active", "Escolha a fatura");
        await swipe(80, 300);
        await check(".slide.active", "Entenda o que pagou");
        await page.locator(".slide.active").click();
        await modal.getByLabel("Fechar imagem").click();
        await modal.waitFor({ state: "hidden" });
        for (const item of await page.locator(".home details").all()) {
          await item.locator("summary").click();
          assert.ok(await item.locator("p").isVisible());
          await item.locator("summary").click();
        }
        await page
          .getByText("Já sou assinante. Entrar", { exact: true })
          .click();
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
        await page
          .getByText(
            process.env.EXPECT_OTP === "true" ? "Enviar código" : "Enviar link",
          )
          .waitFor();
        await checkPage(page);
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
      assert.equal(
        r.status(),
        path.endsWith("data")
          ? 401
          : process.env.EXPECT_SALES === "true"
            ? 400
            : 403,
      );
    }
    await page.goto(origin + "/auth/callback?error=access_denied");
    await page.getByRole("heading", { name: "Entrar", exact: true }).waitFor();
    await page.getByText(/Se já confirmou seu e-mail/).waitFor();
    await page.goto(origin + "/auth/callback?recuperar=1&error=access_denied");
    await page.getByText(/Esse link venceu/).waitFor();
    await page.goto(origin + "/entrar?recuperar=1");
    await page
      .getByText(
        process.env.EXPECT_OTP === "true" ? "Enviar código" : "Enviar link",
      )
      .waitFor();
    await checkPage(page);
    for (const path of ["/suporte", "/privacidade", "/termos"]) {
      const response = await page.goto(origin + path);
      assert.equal(response.status(), 200);
      await checkPage(page);
    }
    console.log(engine.name(), widths, "100% e 200%", failures);
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
}
