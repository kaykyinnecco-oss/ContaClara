import test from "node:test";
import assert from "node:assert/strict";
import { parse, readLayout, hashUnit } from "../lib/reader";
import { schema, readingSchema, explain, estimate } from "../lib/bill";
import {
  coverage,
  describe,
  physical,
  reconcile,
  presented,
  reuseProfile,
} from "../lib/analysis";
import { family, rule } from "./family";

const fields = [
  "Enel Distribuição Rio",
  "CNPJ 33.050.071/0001-58",
  "Titular CNPJ 60.444.437/0001-46",
  "Classificação B1 Residencial Convencional",
  "Vencimento 13/12/2026",
  "Leitura anterior Leitura atual Próxima leitura",
  "28/10/2026 26/11/2026 23/12/2026",
  "Consumo da rede 300 kWh",
  "Total a pagar R$ 150,00",
  "CIP 20,00",
  "Conheça a tarifa social, bateria e rateio",
];
const partial = (...lines: string[]) => parse(lines, "test", [], true);
test("Enel pelo emitente, sem classificar por propaganda nem extrair referência de data", async () => {
  const d = await partial(...fields);
  assert.equal(d.cnpj, "33050071000158");
  assert.equal(d.category, "B1");
  assert.equal(d.profile, undefined);
  assert.equal(d.month, undefined);
  assert.equal(d.start, "2026-10-28");
  assert.equal(d.end, "2026-11-26");
  assert.equal(
    (await partial(...fields, "Referência NOV/2026")).month,
    "2026-11",
  );
  for (const label of ["Referência 10/2026", "Referência SET/2026"]) {
    const { evidence, warning, ...x } = await partial(...fields, label);
    assert.ok(warning);
    assert.equal(evidence?.month.status, "ambíguo");
    assert.equal(x.month, undefined);
    assert.equal(x.total, 15000);
    assert.equal(x.consumed, 300);
    assert.ok(
      !schema.safeParse({ ...reconcile(x), unit: "a".repeat(64) }).success,
    );
  }
});
test("cabeçalhos por posição, página adicional, crédito negativo, kWh únicos e medidor com fator", async () => {
  const cell = (str: string, x: number, y: number, width = 75) => ({
    str,
    transform: [1, 0, 0, 1, x, y],
    width,
    height: 9,
  });
  const d = await readLayout(
    [
      [
        cell("Enel Rio", 30, 810),
        cell("Classificação", 30, 785),
        cell("B1 Residencial", 30, 770),
        cell("Referência", 30, 730),
        cell("Total a pagar", 390, 730),
        cell("Instalação", 175, 730),
        cell("R$ 172,30", 390, 710),
        cell("88990011", 175, 710),
        cell("NOV/2026", 30, 710),
        cell("Leitura anterior", 30, 665),
        cell("Leitura atual", 170, 665),
        cell("Próxima leitura", 355, 665),
        cell("28/10/2026", 30, 650),
        cell("26/11/2026", 170, 650),
        cell("27/12/2026", 355, 650),
        cell("Energia Ativa HFP 1.100 1.250 2,00 300", 35, 610),
        cell("Energia Ativa Injetada FP 030 140 2,00 220", 35, 595),
      ],
      [
        cell("Energia TE kWh 300 0,400000 120,00 4,30", 30, 700),
        cell("Energia TUSD kWh 300 0,300000 90,00 1,00", 30, 660),
        cell("Energia Ativa Compensada TE", 30, 635),
        cell("kWh 220 0,100000 22,00- 1,35", 30, 620),
        cell("Energia Ativa Compensada TUSD kWh -220 0,100000 -22,00", 30, 600),
        cell("CIP 6,30", 30, 585),
        cell("Saldo atualizado", 30, 565),
        cell("70,50 kWh", 30, 545),
        cell("Saldo utilizado no mês 220 kWh", 30, 515),
      ],
    ],
    "test",
  );
  assert.equal(d.unit, await hashUnit("test", "88990011"));
  assert.equal(d.month, "2026-11");
  assert.equal(d.total, 17230);
  assert.equal(d.consumed, 300);
  assert.equal(d.injected, 220);
  assert.equal(d.offset, 220);
  assert.equal(d.balance, 70.5);
  assert.equal(d.used, undefined);
  assert.deepEqual(d.charges, { energy: 9800, grid: 6800, light: 630 });
  assert.equal(d.evidence?.offset.area?.page, 2);
  assert.equal(d.evidence?.total.area?.x, 390);
  assert.ok(!JSON.stringify(d).includes("88990011"));
});
test("compensação, injeção, leitura acumulada e saldos não são intercambiáveis", async () => {
  const d = await partial(
    "Energia ativa injetada 135 kWh",
    "Energia Ativa FP 250 300 3,00 75",
    "Total a pagar 20,00",
  );
  assert.equal(d.consumed, undefined);
  assert.equal(d.injected, 135);
  assert.equal(d.offset, undefined);
  assert.equal(d.evidence?.consumed.status, "ambíguo");
  assert.doesNotMatch(
    describe(presented(d)).text,
    /0%|cobriu tudo|não compensou/,
  );
  assert.equal(coverage({ offset: 20 }), undefined);
  assert.equal(coverage({ consumed: 0, offset: 0 }), undefined);
  assert.equal(coverage({ consumed: 300 })?.percent, undefined);
  assert.equal(coverage({ consumed: 300, offset: 0 })?.percent, 0);
  assert.equal(
    (await partial("Saldo utilizado no mês 87,50 kWh")).offset,
    87.5,
  );
  assert.equal(
    (await partial("Consumo compensado 70 kWh")).consumed,
    undefined,
  );
});
test("leitura parcial não exige instalação, não inventa total e concilia apenas itens identificados", async () => {
  const { warning, evidence, ...b } = await partial(...fields);
  assert.ok(warning && evidence);
  assert.equal(b.unit, undefined);
  const copy = describe(presented(reconcile(b)));
  assert.match(copy.why, /iluminação pública/);
  assert.match(copy.why, /130,00 sem detalhamento/);
  assert.equal(describe(presented(reconcile({ total: 2500 }))).why, "");
  assert.equal(
    (await partial("Total a pagar", "Iluminação pública R$ 20,00")).total,
    undefined,
  );
  assert.equal((await partial("Consumo 80 kWh", "CIP 25,00")).total, undefined);
  assert.ok(
    !readingSchema.safeParse({ month: "2026-10", end: "2026-11-26" }).success,
  );
  await assert.rejects(readLayout([[]], "x"), /digitalizado/);
});
test("perfil autorizado por imóvel, nunca valores de outro ciclo ou imóvel", () => {
  const b = { ...family[2], cnpj: "33050071000158", rememberProfile: true };
  const same = { unit: b.unit, cnpj: b.cnpj };
  assert.deepEqual(reuseProfile(same, [b]), {
    ...same,
    profile: "local",
    rememberProfile: true,
  });
  assert.equal(
    reuseProfile(same, [{ ...b, rememberProfile: false }]).profile,
    undefined,
  );
  assert.equal(
    reuseProfile({ ...same, unit: "c".repeat(64) }, [b]).profile,
    undefined,
  );
  for (const change of [
    { unit: "c".repeat(64) },
    { category: "other" as const },
    { cnpj: "60444437000146" },
    { end: "2026-11-16" },
  ])
    assert.equal(explain(family[2], { ...family[1], ...change }).diff, null);
});
test("economia condicionada ao perfil, ao período e à disponibilidade de tarifas", () => {
  const b = family[2];
  assert.equal(coverage(b)?.rest, 80);
  assert.equal(coverage(b)?.percent.toFixed(2), "73.33");
  assert.deepEqual(physical(b), { direct: 200, consumed: 500 });
  for (const profile of ["battery", "shared", undefined] as const) {
    assert.equal(physical({ ...b, profile }), undefined);
    assert.equal(estimate({ ...b, profile }, rule), null);
  }
  assert.equal(physical({ ...b, start: undefined }), undefined);
  assert.equal(physical({ ...b, generation: undefined }), undefined);
  assert.equal(estimate(b)?.saved, undefined);
  assert.doesNotMatch(
    describe(presented({ ...b, generation: undefined })).text,
    /Economia estimada/,
  );
});
