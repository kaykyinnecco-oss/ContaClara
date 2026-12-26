// Run after pnpm build with node scripts/auth-test.mjs --typography.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { webkit } from "playwright";
import { catalogPrice, checkPlans, checkLayout, widths } from "./plans.mjs";
import { solarPDF } from "./reading.mjs";
import catalog from "../tests/data/aneel.json" with { type: "json" };

const cnpj = "33050071000158";
const agency = { cnpj, ...catalog.catalog[cnpj], version: catalog.version };
let saved;
export function fixture(req, url, respond) {
  switch (url.pathname) {
    case "/rest/v1/plans":
      respond(catalogPrice);
      break;
    case "/rest/v1/energy_catalog":
      respond(url.searchParams.has("cnpj") ? agency : [agency]);
      break;
    case "/rest/v1/energy_flags":
      respond({ flags: catalog.flags, version: catalog.version });
      break;
    case "/rest/v1/summaries":
      if (req.method === "GET") respond(saved ? [saved] : []);
      else {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          saved = JSON.parse(body);
          respond({ month: saved.month });
        });
      }
      break;
    default:
      return false;
  }
  return true;
}

async function measure(page, expanded) {
  return page.locator(".reading .monthly").evaluate(async (card, open) => {
    await document.fonts.ready;
    const size = (el) => parseFloat(getComputedStyle(el).fontSize);
    const root = size(document.documentElement);
    const spacing = [
      ...new Set(
        [...card.querySelectorAll("p, b, strong, summary, small, h3")].map(
          (el) => getComputedStyle(el).letterSpacing,
        ),
      ),
    ];
    const h = card.querySelector("h3"),
      pct = card.querySelector(".sharePercent");
    const overflow = [
      ...card.querySelectorAll("p,summary,b,h3,strong,small"),
      card,
      document.documentElement,
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth)
      .map((el) => el.tagName);
    const overlap = [...card.querySelectorAll(".pair")].some((row) => {
      const b = row.querySelector("b");
      if (!b || !b.offsetWidth) return false;
      const r = document.createRange();
      r.setStart(row, 0);
      r.setEndBefore(b);
      const box = b.getBoundingClientRect();
      return [...r.getClientRects()].some(
        (x) =>
          x.right > box.left + 1 &&
          x.bottom > box.top + 1 &&
          x.top < box.bottom - 1,
      );
    });
    return {
      root,
      spacing,
      heading: open ? size(h) : null,
      percent: open ? size(pct) : null,
      overflow,
      overlap,
    };
  }, expanded);
}
export async function check(chrome, base, email) {
  const safari = await webkit.launch();
  const pdf = await solarPDF();
  const failures = [];
  const dir = "tmp/typography";
  mkdirSync(dir, { recursive: true });
  try {
    for (const browser of [chrome, safari]) {
      saved = undefined;
      const engine = browser.browserType().name();
      const ctx = await browser.newContext({
        locale: "pt-BR",
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      // WebKit rejects Secure cookies on HTTP localhost. Keep this translation confined to the loopback fixture.
      if (browser === safari)
        await ctx.route(base + "/api/auth", async (route) => {
          const response = await route.fetch();
          const cookies = response
            .headersArray()
            .filter((h) => h.name.toLowerCase() === "set-cookie")
            .map((h) => h.value.replace(/;\s*Secure\b/gi, ""));
          await route.fulfill({
            response,
            headers: {
              ...response.headers(),
              "set-cookie": cookies.join("\n"),
            },
          });
        });
      const nav = await ctx.newPage();
      ctx.setDefaultTimeout(12000);
      await nav.goto(base + "/");
      await checkPlans(nav);
      const css = await nav.evaluate(async () => {
        await document.fonts.ready;
        return [...document.styleSheets].find((sheet) =>
          [...sheet.cssRules].some((rule) =>
            rule.selectorText?.includes(".hero"),
          ),
        )?.href;
      });
      assert.ok(css);
      for (const width of widths) {
        await nav.setViewportSize({ width, height: 850 });
        for (const scale of [100, 200]) {
          await nav.evaluate(
            (n) => (document.documentElement.style.fontSize = n + "%"),
            scale,
          );
          await checkLayout(nav, engine, width, scale, "tmp/plans-local");
        }
      }
      await nav.evaluate(
        () => (document.documentElement.style.fontSize = "100%"),
      );
      await nav.setViewportSize({ width: 390, height: 844 });
      await nav.locator(".signin").click();
      await nav.locator("[name=email]").fill(email);
      await nav.locator("[name=password]").fill(randomUUID());
      await nav.getByRole("button", { name: "Entrar", exact: true }).click();
      await nav.waitForURL("**/app");
      await nav.locator("input[type=file]").waitFor({ state: "attached" });
      const direct = await ctx.newPage();
      await direct.goto(base + "/app");
      for (const page of [direct, nav]) {
        const path = page === direct ? "direct" : "navigation";
        await page.locator("input[type=file]").setInputFiles(pdf);
        const card = page.locator(".reading .monthly");
        await card.waitFor();
        const open = async (fromHistory = false) => {
          await card.locator(":scope > details > summary").click();
          await card
            .getByText("Isso é só o que usei à noite?", { exact: true })
            .click();
          if (!fromHistory)
            await card
              .getByText("Ver os valores na minha fatura", { exact: true })
              .click();
        };
        const hasCSS = await page.evaluate(
          (url) => [...document.styleSheets].some((s) => s.href === url),
          css,
        );
        console.log(engine, path, "home CSS", hasCSS);
        const verify = async (tag, expanded) => {
          const m = await measure(page, expanded);
          if (tag === "390-100") console.log(engine, path, tag, m);
          if (
            m.spacing.some((s) => s !== "normal" && s !== "0px") ||
            m.overflow.length ||
            m.overlap ||
            (expanded &&
              (m.heading < m.root ||
                m.heading > 1.2 * m.root ||
                Math.abs(m.percent - 1.25 * m.root) > 0.1))
          )
            failures.push({ engine, path, tag, ...m });
        };
        await verify("closed", false);
        await card.screenshot({
          path: dir + "/" + engine + "-" + path + "-closed.png",
        });
        await open();
        await verify("native", true);
        // Keep both stylesheets active even when the router unloads the home styles.
        if (page === nav && !hasCSS) await page.addStyleTag({ url: css });
        if (page === nav)
          assert.ok(
            await page.evaluate(
              (url) => [...document.styleSheets].some((s) => s.href === url),
              css,
            ),
          );
        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 });
          for (const zoom of [100, 200]) {
            await page.evaluate(
              (n) => (document.documentElement.style.fontSize = n + "%"),
              zoom,
            );
            const tag = width + "-" + zoom;
            await verify(tag, true);
            if (page === nav || tag === "390-100")
              await card.screenshot({
                path: dir + "/" + engine + "-" + path + "-" + tag + ".png",
              });
          }
        }
        await page.evaluate(
          () => (document.documentElement.style.fontSize = "100%"),
        );
        if (page === nav) {
          await page.emulateMedia({ media: "print" });
          await page.locator(".print.report").waitFor();
          assert.doesNotMatch(
            await page.locator(".print.report").innerText(),
            /^0$/m,
          );
          assert.equal(await card.isVisible(), false);
          if (browser === chrome)
            await page.pdf({
              path: dir + "/report.pdf",
              format: "A4",
              printBackground: true,
            });
          await page.emulateMedia({ media: "screen" });
          await page.getByText("Salvar no histórico", { exact: true }).click();
          await page
            .getByText("Resumo salvo no histórico", { exact: true })
            .waitFor();
          await page
            .getByText("Escolher outra fatura", { exact: true })
            .click();
          await page.getByText("Contas anteriores", { exact: true }).click();
          await page.locator(".history").click();
          await open(true);
          await verify("history", true);
        }
      }
      await ctx.close();
    }
  } finally {
    await safari.close();
  }
  console.log("Falhas de tipografia", failures.length, failures.slice(0, 2));
  assert.equal(failures.length, 0);
}
