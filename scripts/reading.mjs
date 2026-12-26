import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { webkit } from "playwright";

async function partialPDF(lines) {
  const pdf = await PDFDocument.create(),
    page = pdf.addPage();
  lines.forEach((l, i) =>
    page.drawText(l, { x: 55, y: 770 - 24 * i, size: 13 }),
  );
  return {
    name: "fatura.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  };
}
export async function regression(browser, origin, secret) {
  const safari = await webkit.launch();
  try {
    for (const engine of [browser, safari]) {
      const ctx = await engine.newContext({
        locale: "pt-BR",
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
      await ctx.addCookies([
        {
          name: "cc-local",
          value: secret,
          url: origin,
          httpOnly: true,
          sameSite: "Strict",
        },
      ]);
      const p = await ctx.newPage();
      p.setDefaultTimeout(15000);
      const click = (name) =>
        p.getByText(name, { exact: true }).first().click();
      const send = (file) => p.locator("input[type=file]").setInputFiles(file);
      const shot = async (name, width = 390) => {
        await p.setViewportSize({ width, height: 844 });
        await p.evaluate(() => document.fonts.ready);
        await p.screenshot({
          path:
            "tmp/leitura/" + name + "-" + engine.browserType().name() + ".png",
          fullPage: true,
        });
      };
      const widths = async (step) => {
        for (const width of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
          await p.setViewportSize({ width, height: 850 });
          for (const scale of [100, 200]) {
            const delta = await p.evaluate((scale) => {
              document.documentElement.style.fontSize = scale + "%";
              return document.documentElement.scrollWidth - innerWidth;
            }, scale);
            assert.ok(
              delta <= 1,
              [step, engine.browserType().name(), width, scale, delta].join(
                " ",
              ),
            );
          }
        }
        await p.evaluate(
          () => (document.documentElement.style.fontSize = "100%"),
        );
        await p.setViewportSize({ width: 390, height: 844 });
      };
      const post = async (data) =>
        p.request.post(origin + "/api/data", { headers: { origin }, data });
      await p.goto(origin + "/app");
      await click("Escolher outra fatura");
      const lines = [
        "Enel Rio",
        "Classificação B1 Residencial",
        "Referência NOV/2026",
        "Período 28/10/2026 a 26/11/2026",
        "Consumo da rede 130 kWh",
        "Energia TE 60,00",
        "Uso da rede 48,00",
        "CIP 12,00",
      ];
      await send(await partialPDF([...lines, "Total a pagar"]));
      await p.locator(".question [name=total]").waitFor();
      assert.equal(await p.locator(".question input").count(), 1);
      await widths("parcial");
      await shot("parcial");
      await click("Ver no PDF");
      await p.waitForFunction(
        () => document.querySelector("canvas")?.width === 1120,
      );
      await p.waitForFunction(() => {
        const c = document.querySelector("canvas");
        return (
          c &&
          c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height)
            .data.some((v, i) => i % 4 === 0 && v === 184)
        );
      });
      await p.locator(".question [name=total]").fill("120,00");
      await shot("correcao");
      await click("Atualizar resumo");
      await p
        .locator(".amount")
        .filter({ hasText: /120,00/ })
        .waitFor();
      assert.match(await p.locator(".reading").innerText(), /130 kWh/);
      await click("Salvar no histórico");
      await p.locator(".question [name=unit]").waitFor();
      assert.equal(await p.locator(".question input").count(), 1);
      await click("Cancelar");
      await click("Escolher outra fatura");
      await send(await partialPDF(["Total a pagar R$ 210,00"]));
      await p
        .locator(".amount")
        .filter({ hasText: /210,00/ })
        .waitFor();
      assert.equal(await p.locator(".answer").count(), 0);
      await click("Escolher outra fatura");
      const same = ".local/2026-12.pdf";
      for (let i = 0; i < 2; i++) {
        await send(same);
        await p
          .locator(".amount")
          .filter({ hasText: /163,00/ })
          .waitFor();
        assert.equal(await p.locator(".review").count(), 0);
        assert.match(
          await p.locator(".reading").innerText(),
          /80 kWh sem compensação · 73,33%/,
        );
        if (!i) {
          await widths("resumo");
          await shot("completa");
          await shot("desktop", 1440);
          await click("Quanto eu economizei?");
          await p.locator("[name=kwh]").waitFor();
          assert.equal(await p.locator(".projection input").count(), 1);
          await widths("geração");
          await shot("sem-geracao");
          await click("Continuar sem informar");
          assert.equal(await p.locator(".projection .saved").count(), 0);
        }
        await click("Quanto eu economizei?");
        await p.locator("[name=kwh]").fill("420");
        await click("Calcular economia");
        await p.locator(".projection .saved").waitFor();
        const out = await p.locator(".projection").innerText();
        for (const rx of [/200 kWh/, /500 kWh/, /570,00/, /407,00/, /71,4%/])
          assert.match(out, rx);
        await click("Salvar no histórico");
        await click("Substituir resumo");
        await click("Resumo salvo no histórico");
        if (!i) await click("Escolher outra fatura");
      }
      await widths("economia");
      await shot("economia");
      const { history } = await (await post({ action: "history" })).json();
      assert.equal(history.length, 3);
      assert.equal(
        (
          await post({ action: "save", bill: history[0].bill, replace: false })
        ).status(),
        409,
      );
      assert.equal(
        (
          await post({ action: "save", bill: { total: 18000 }, replace: false })
        ).status(),
        400,
      );
      const unitA = "a".repeat(64),
        unitB = "b".repeat(64);
      const form = {
        cnpj: "33050071000158",
        category: "B1",
        city: "NITEROI",
        start: "2026-10-15",
        end: "2026-11-15",
        month: "2026-11",
        total: 15000,
        consumed: 300,
        injected: 200,
        charges: { light: 2000 },
      };
      const sendBill = async (bill, save = false) => {
        const result = await post(
          save
            ? { action: "save", bill, replace: false }
            : { action: "analyze", bill },
        );
        assert.equal(result.status(), 200);
        return (await result.json()).current;
      };
      for (const unit of [unitA, unitB]) {
        await sendBill(
          {
            ...form,
            unit,
            total: unit === unitA ? 15000 : 21000,
            profile: unit === unitA ? "local" : "shared",
            rememberProfile: true,
          },
          true,
        );
      }
      for (const unit of [unitA, unitB]) {
        const next = {
          ...form,
          unit,
          total: 18000,
          start: "2026-11-15",
          end: "2026-12-15",
          month: "2026-12",
        };
        const reading = await sendBill(next);
        assert.equal(reading.diff, unit === unitA ? 3000 : -3000);
        assert.equal(reading.bill.profile, unit === unitA ? "local" : "shared");
        assert.equal(reading.savings, null);
        if (unit === unitA) {
          const projected = {
            ...reading.bill,
            generation: 420,
            taxPercent: 20,
            constant: true,
            floor: 30,
            extra: 0,
          };
          assert.ok((await sendBill(projected)).savings.saved > 0);
          assert.equal(
            (await sendBill({ ...projected, city: "FORA DA AREA" })).savings
              .saved,
            undefined,
          );
        }
        await sendBill(reading.bill, true);
      }
      for (const unit of [unitA, unitB])
        for (const month of ["2026-11", "2026-12"])
          assert.equal(
            (await post({ action: "remove", unit, month })).status(),
            200,
          );
      await ctx.close();
      console.log(
        "OK",
        engine.browserType().name(),
        "8 larguras, 100 e 200%, correção, resumo, geração, repetição",
      );
    }
  } finally {
    await safari.close();
  }
}
