import test from "node:test";
import assert from "node:assert/strict";
import { family } from "./family";
import { national } from "../lib/national";
import { schema, explain, type Bill } from "../lib/bill";
const b: Bill = {
  ...family[2],
  cnpj: "33050071000158",
  consumed: 400,
  offset: 150,
  injected: 180,
  generation: 211,
  total: 39000,
  charges: { energy: 12500, grid: 23000, light: 3500 },
  solarCredits: { energy: 7500, grid: 9000 },
  taxBases: { pis: 1200, icms: 1600 },
  prices: {
    start: family[2].start,
    end: family[2].end,
    quantity: 250,
    energy: "0.50000",
    grid: "0.80000",
    source: "billed-taxed-v1",
    energyValue: 12500,
    gridValue: 20000,
  },
};
test("preço observado com bases distintas, sem duplicar créditos", () => {
  const m = national(schema.parse(b));
  assert.equal(m.method, "invoice-v1");
  assert.equal(m.directValue, 4030);
  assert.equal(m.saved, 20530);
  assert.equal(m.without, 59530);
  assert.equal(explain(b, undefined, undefined, m).savings?.saved, 20530);
  assert.equal(national({ ...b, generation: 180 }).saved, 16500);
  assert.equal(national({ ...b, generation: 220.5 }).saved, 21765);
  for (const change of [
    { generation: undefined },
    { generation: 179 },
    { consumed: 0 },
    { prices: undefined },
    { profile: "battery" },
    { profile: "shared" },
    { category: "other" },
    { start: "2026-11-16" },
    { prices: { ...b.prices!, grid: "0.1200" } },
    { charges: { ...b.charges, minimum: 200 } },
  ] as Partial<Bill>[])
    assert.equal(national({ ...b, ...change }).saved, undefined);
  assert.ok(!schema.safeParse({ ...b, saved: 1 }).success);
});
test("regra verificada tem preferência", () => {
  const m = national(
    {
      ...b,
      taxBases: undefined,
      constant: true,
      extra: 0,
      floor: 30,
      taxPercent: 20,
    },
    {
      version: "fixture",
      cnpj: b.cnpj!,
      flags: { "2026-11-01": ["verde", "0"], "2026-12-01": ["verde", "0"] },
      b1: [
        {
          start: b.start,
          end: b.end,
          te: "400",
          tusd: "500",
          wire: null,
          resolution: "Teste",
        },
      ],
    },
  );
  assert.equal(m.method, "tariff-v1");
});
