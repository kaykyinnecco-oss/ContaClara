import assert from "node:assert/strict";
import test from "node:test";
import { solarPrices } from "../lib/pricing";

test("Catálogo solar separa os totais dos ciclos e a equivalência mensal", () => {
  const prices = solarPrices({ monthly_cents: 1490, annual_cents: 11880 });
  assert.ok(prices);
  assert.equal(prices.monthly.id, "solar-monthly");
  assert.equal(prices.annual.id, "solar-annual");
  assert.equal(prices.monthly.cycleCents * 12, 17880);
  assert.equal(prices.annual.cycleCents, 11880);
  assert.equal(prices.annual.equivalentMonthlyCents, 990);
  assert.equal(prices.annual.savingsCents, 6000);
  assert.equal(
    (
      (100 * prices.annual.savingsCents) /
      (12 * prices.monthly.cycleCents)
    ).toFixed(1),
    "33.6",
  );
  const alternate = solarPrices({ monthly_cents: 2100, annual_cents: 19200 });
  assert.equal(alternate?.annual.equivalentMonthlyCents, 1600);
  assert.equal(alternate?.annual.savingsCents, 6000);
});
test("Sem oferta parcial ou valores inválidos", () => {
  assert.equal(solarPrices(null), null);
  assert.equal(solarPrices({ monthly_cents: 990 }), null);
  for (const n of [
    undefined,
    null,
    0,
    -12,
    "1200",
    12.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER,
  ]) {
    assert.equal(solarPrices({ monthly_cents: n, annual_cents: 120 }), null);
    assert.equal(solarPrices({ monthly_cents: 1490, annual_cents: n }), null);
  }
  for (const n of [11881, 17880, 18000])
    assert.equal(solarPrices({ monthly_cents: 1490, annual_cents: n }), null);
});
