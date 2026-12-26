import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

export const catalogPrice = { monthly_cents: 1490, annual_cents: 11880 };
export const widths = [320, 360, 390, 430, 768, 1280, 1366, 1920];

export async function checkPlans(page) {
  const offer = page.locator("#plano");
  const monthly = offer.locator('[data-cycle="solar-monthly"]');
  const annual = offer.locator('[data-cycle="solar-annual"]');
  await annual.waitFor();
  const content = async (el) => (await el.innerText()).replace(/\s+/g, " ");
  assert.equal(await offer.locator("article").count(), 2);
  assert.equal(
    await offer.locator("article").first().getAttribute("data-cycle"),
    "solar-annual",
  );
  assert.equal(
    await content(offer.locator(".signature")),
    "Assinatura Conta Clara",
  );
  assert.equal(await content(annual.locator("h3")), "Plano anual");
  assert.equal(
    await content(annual.locator(".bestValue")),
    "Economize R$ 60 por ano",
  );
  assert.equal(
    await content(annual.locator(".rate p")),
    "Equivale a R$ 9,90 por mês",
  );
  assert.equal(
    await content(annual.locator(".cycleTotal")),
    "Uma cobrança de R$ 118,80 por ano.",
  );
  assert.equal(
    await content(annual.locator(".cycleTotal strong")),
    "R$ 118,80",
  );
  assert.equal(await content(monthly.locator("h3")), "Plano mensal");
  assert.equal(
    await content(monthly.locator(".rate p")),
    "Cancele quando quiser R$ 14,90 por mês",
  );
  assert.equal(
    await content(monthly.locator(".cycleTotal")),
    "Em 12 meses, você paga R$ 178,80.",
  );
  assert.equal(
    await content(monthly.locator(".cycleTotal strong")),
    "R$ 178,80",
  );
  assert.equal(
    await offer
      .getByText("Os dois planos incluem os mesmos recursos", { exact: true })
      .count(),
    1,
  );
  assert.deepEqual(
    (await offer.locator("li").allInnerTexts()).map((t) =>
      t.replace(/\s+/g, " "),
    ),
    [
      "Leitura da fatura em PDF ou manual",
      "Explicação em texto e áudio",
      "Histórico e comparação entre os meses",
      "Economia estimada e relatório em PDF",
    ],
  );
  assert.equal(await offer.locator("li svg").count(), 4);
  assert.equal(
    await offer
      .locator(
        'button,form,input,select,[role="button"],article a,article[tabindex]',
      )
      .count(),
    process.env.EXPECT_SALES === "true" ? 2 : 0,
  );
  assert.equal(
    await offer.locator("a").count(),
    process.env.EXPECT_SALES === "true" ? 3 : 1,
  );
  if (process.env.EXPECT_SALES === "true")
    for (const [el, label, id] of [
      [annual, "anual", "annual"],
      [monthly, "mensal", "monthly"],
    ])
      assert.equal(
        await el
          .getByRole("link", { name: "Assinar plano " + label })
          .getAttribute("href"),
        "/entrar?plano=solar-" + id,
      );
  assert.equal(
    await offer
      .getByRole("link", { name: "Já sou assinante. Entrar", exact: true })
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
      const annual = '[data-cycle="solar-annual"]';
      const monthly = '[data-cycle="solar-monthly"]';
      const a = rect(annual),
        b = rect(monthly);
      const sideBySide = Math.abs(a.top - b.top) < 1;
      const collision = (r, s) =>
        r.left < s.right - 1 &&
        s.left < r.right - 1 &&
        r.top < s.bottom - 1 &&
        s.top < r.bottom - 1;
      if (width <= 430 && a.bottom > b.top) errors.push("ordem");
      if (width >= 768 && scale === 100 && !sideBySide) errors.push("colunas");
      if (sideBySide) {
        if (a.right > b.left) errors.push("ordem horizontal");
        for (const part of ["h3", ".rate strong", ".cycleTotal"]) {
          if (
            Math.abs(
              rect(annual + " " + part).top - rect(monthly + " " + part).top,
            ) > 1
          )
            errors.push("alinhamento " + part);
        }
      } else if (a.bottom > b.top) errors.push("ordem vertical");
      const badge = rect(".bestValue"),
        art = rect(".solarLandscape svg");
      if (
        badge.left < a.left ||
        badge.right > a.right ||
        badge.top < a.top ||
        collision(badge, rect(annual + " h3")) ||
        badge.bottom > rect(annual + " .rate").top + 1
      )
        errors.push("selo");
      if (
        scale === 100 &&
        [390, 1280].includes(width) &&
        (art.width < a.width * 0.3 ||
          art.height < art.width * 0.59 ||
          art.height > art.width * 0.62)
      )
        errors.push("proporção da paisagem solar");
      if (
        art.width &&
        (collision(art, rect(annual + " .rate p")) ||
          collision(art, badge) ||
          Math.abs(art.bottom - rect(annual + " .cycleTotal").top) > 1)
      )
        errors.push("paisagem");
      for (const id of [annual, monthly]) {
        const total = rect(id + " .cycleTotal"),
          card = rect(id);
        if (
          !total.height ||
          total.bottom > card.bottom + 1 ||
          total.top < rect(id + " .amountLine").bottom - 1
        )
          errors.push("total " + id);
      }
      const gap = rect(".planAccess a").top - b.bottom;
      if (gap < 17.9 || gap > 24.1) errors.push("distância do botão " + gap);
      if (rect(".included").top < rect(".planAccess").bottom)
        errors.push("benefícios");
      const benefits = [...el.querySelectorAll("li")].map((li) =>
        li.getBoundingClientRect(),
      );
      const columns = benefits.filter(
        (r) => Math.abs(r.top - benefits[0].top) < 1,
      ).length;
      if (
        scale === 100 &&
        columns !== (width >= 1024 ? 4 : width >= 768 ? 2 : 1)
      )
        errors.push("colunas de benefícios");
      if (rect(".planAccess a").height < 44) errors.push("botão");
      for (const item of [el, ...el.querySelectorAll("*")]) {
        if (item.clientWidth && item.scrollWidth > item.clientWidth + 1)
          errors.push(item.className || item.nodeName);
      }
      for (const amount of el.querySelectorAll(".rate strong")) {
        const size = parseFloat(getComputedStyle(amount).fontSize) / root;
        const range = document.createRange();
        range.selectNodeContents(amount);
        if (range.getClientRects().length > 1) errors.push("valor quebrado");
        if (
          size < 2 ||
          size > 3.25 ||
          (scale === 100 &&
            (width >= 1280 ? size < 2.875 : width <= 430 && size > 2.375))
        )
          errors.push("preço");
      }
      const total = getComputedStyle(
        el.querySelector(annual + " .cycleTotal strong"),
      );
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
