import test from "node:test";
import assert from "node:assert/strict";
import source from "./data/aneel.json";
import { national, type Rates } from "../lib/national";
import { schema, explain, type Bill } from "../lib/bill";
import { parse } from "../lib/reader";
import { family } from "./family";
const rio = "33050071000158",
  light = "60444437000146";
const invoice: Bill = {
  ...family[2],
  cnpj: rio,
  profile: "local",
  gd: "II",
  floor: 30,
  constant: true,
  taxPercent: 20,
  extra: 0,
  city: "NITEROI",
};
function rates(cnpj: keyof typeof source.catalog): Rates {
  return {
    cnpj,
    version: source.version,
    flags: source.flags as unknown as Rates["flags"],
    b1: source.catalog[cnpj].b1,
  };
}
test("consulta por CNPJ para cada uma das 103 outorgas do extrato de 24/12/2026", () => {
  const noPrice = [],
    noResolution = [];
  for (const cnpj of Object.keys(
    source.catalog,
  ) as (keyof typeof source.catalog)[]) {
    const result = national(
      { ...invoice, cnpj, start: "2026-12-22", end: "2026-12-24" },
      rates(cnpj),
    );
    if (result.reason?.includes("vigente"))
      noPrice.push(source.catalog[cnpj].agency.name);
    else if (result.reason?.includes("resolução"))
      noResolution.push(source.catalog[cnpj].agency.name);
    else assert.ok(result.base && result.without, cnpj);
  }
  assert.deepEqual(noPrice.sort(), ["CEPRAG", "COOPERNORTE", "COOPERSUL"]);
  assert.deepEqual(noResolution, ["CEA"]);
});
test("B1 com TE, TUSD, Fio B destacado e tributos aplicados uma vez", () => {
  const m = national(invoice, rates(rio));
  assert.equal(m.base, 1.0611);
  assert.equal(m.wire, 0.361024798);
  assert.equal(m.flag, 0);
  assert.equal(m.without, Math.round((500 * 1.0611 * 100) / 0.8) + 2000);
  assert.equal(
    national({ ...invoice, extra: 1200, total: 17500 }, rates(rio)).saved,
    m.saved,
  );
  assert.equal(
    national({ ...invoice, cnpj: light }, rates(light)).base,
    0.88056,
  );
  assert.equal(
    national({ ...invoice, category: "other" }, rates(rio)).without,
    undefined,
  );
  for (const change of [
    { profile: "battery" },
    { profile: "shared" },
    { injected: undefined },
    { generation: undefined },
    { taxPercent: undefined },
    { cnpj: light },
    { constant: false },
  ] as Partial<Bill>[])
    assert.equal(
      national({ ...invoice, ...change }, rates(rio)).without,
      undefined,
    );
  assert.equal(explain({ ...invoice, profile: "battery" }).savings, null);
});
test("tarifa proporcional, bandeiras, sobreposição, falta de regra, créditos antigos e piso", () => {
  const r = rates(rio);
  const old = {
    start: "2026-01-01",
    end: "2026-11-30",
    tusd: "400",
    te: "200",
    wire: "80",
    resolution: "Teste A",
  };
  const now = {
    ...old,
    start: "2026-12-01",
    end: "2026-12-31",
    te: "400",
    resolution: "Teste B",
  };
  const result = national(invoice, {
    ...r,
    b1: [old, now],
    flags: { ...r.flags, "2026-12-01": ["Exemplo", "20"] },
  });
  assert.equal(result.base, 0.7);
  assert.equal(result.flag, 0.01);
  assert.equal(
    national(invoice, { ...r, b1: [old, now, now] }).without,
    undefined,
  );
  assert.equal(national(invoice, { ...r, b1: [now] }).without, undefined);
  assert.equal(national(invoice, { ...r, flags: {} }).without, undefined);
  assert.equal(
    national({ ...invoice, used: 80, before: 80, offset: 300 }, r).without,
    national(invoice, r).without,
  );
  assert.equal(
    national(
      { ...invoice, consumed: 10, offset: 10, generation: 220, floor: 100 },
      r,
    ).without,
    Math.round((100 * 1.0611 * 100) / 0.8) + 2000,
  );
  assert.equal(schema.safeParse({ ...invoice, offset: 301 }).success, false);
});
test("Light por rótulo, outro formato por CNPJ e correção parcial sem inventar campos", async () => {
  const lines = [
    "Light Serviços de Eletricidade",
    "Residencial B1",
    "Código da instalação: 9900000",
    "Referência: DEZ/2026",
    "Total a pagar: R$ 100,00",
    "Leitura anterior 15/11/2026 Atual 15/12/2026",
    "Energia ativa fornecida 140 kWh",
    "Energia TE 80,00",
    "Iluminação pública 20,00",
    "Energia ativa compensada 140 kWh",
  ];
  const lightData = await parse(lines, "local");
  assert.equal(lightData.cnpj, light);
  assert.equal(lightData.offset, 140);
  const d = await parse(
    ["CNPJ 33.050.071/0001-58", ...lines.slice(1, -3)],
    "local",
    [{ cnpj: rio, agency: source.catalog[rio].agency }],
    true,
  );
  assert.equal(d.cnpj, rio);
  assert.equal(d.injected, undefined);
  assert.ok(d.warning);
});
