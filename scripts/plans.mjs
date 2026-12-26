import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

export const catalogPrice = { monthly_cents: 1490, annual_cents: 11880 };
export const widths = [320, 360, 390, 430, 768, 1366, 1920];

export async function checkPlans(page) {
  const offer = page.locator("#plano");
  const monthly = offer.locator('[data-cycle="solar-monthly"]');
  const annual = offer.locator('[data-cycle="solar-annual"]');
  await annual.waitFor();
  const content = async (el) => (await el.innerText()).replace(/\s+/g, " ");
  assert.equal(await offer.locator("article").count(), 2);
  assert.match(
    await content(monthly),
    /Plano mensal R\$ 14,90 por mês Cobrança mensal. Cancele quando quiser\./,
  );
  assert.match(
    await content(annual),
    /Melhor custo-benefício Plano anual Equivale a R\$ 9,90 por mês R\$ 118,80 em uma única cobrança por ano\. Economize R\$ 60,00 por ano em relação ao plano mensal\./,
  );
  assert.equal(
    await content(annual.locator(".annualTotal strong")),
    "R$ 118,80",
  );
  assert.equal(
    await offer
      .getByText("Os dois planos incluem os mesmos recursos", { exact: true })
      .count(),
    1,
  );
  assert.equal(await offer.locator("li").count(), 4);
  assert.equal(
    await offer
      .locator(
        'button,form,input,select,[role="button"],article a,article[tabindex]',
      )
      .count(),
    0,
  );
  assert.equal(await offer.locator("a").count(), 1);
  assert.equal(
    await offer
      .getByRole("link", { name: "Entrar no Conta Clara", exact: true })
      .getAttribute("href"),
    "/entrar",
  );
  assert.doesNotMatch(
    await content(offer),
    /parcel|R\$ 0,00|checkout|comprar|assinar agora/i,
  );
}

export async function checkLayout(page, engine, width, scale, dir) {
  const offer = page.locator("#plano");
  const errors = await offer.evaluate(
    async (el, { width, scale }) => {
      await document.fonts.ready;
      const root = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      const errors = [];
      const rect = (s) => el.querySelector(s).getBoundingClientRect();
      const [a, b] = [...el.querySelectorAll("article")].map((c) =>
        c.getBoundingClientRect(),
      );
      if (width <= 430 && a.bottom > b.top) errors.push("ordem");
      if (
        width >= 768 &&
        scale === 100 &&
        (Math.abs(a.top - b.top) > 1 || a.right > b.left)
      )
        errors.push("colunas");
      if (rect(".bestValue").bottom > rect("article:last-child h3").top + 1)
        errors.push("selo");
      if (rect("a").height < 44) errors.push("botão");
      for (const item of [el, ...el.querySelectorAll("*")]) {
        if (item.clientWidth && item.scrollWidth > item.clientWidth + 1)
          errors.push(item.className || item.nodeName);
      }
      for (const amount of el.querySelectorAll(".rate strong")) {
        const size = parseFloat(getComputedStyle(amount).fontSize) / root;
        if (size < 1.75 || size > 2.125) errors.push("preço");
      }
      const total = getComputedStyle(el.querySelector(".annualTotal strong"));
      if (parseFloat(total.fontSize) < root || Number(total.fontWeight) < 700)
        errors.push("total anual");
      return errors;
    },
    { width, scale },
  );
  assert.deepEqual(
    errors,
    [],
    engine + " " + width + " " + scale + "% " + errors.join(","),
  );
  if (dir && widths.includes(width)) {
    mkdirSync(dir, { recursive: true });
    await offer.screenshot({
      path: dir + "/" + engine + "-" + width + "-" + scale + ".png",
    });
  }
}
