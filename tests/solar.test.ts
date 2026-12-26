import { test } from "node:test";
import assert from "node:assert/strict";
import { readLayout, parse } from "../lib/reader";
import { cycle, schema, readingSchema, explain, estimate } from "../lib/bill";
import {
  reconcile,
  presented,
  describe,
  coverage,
  discount,
  taxTotal,
  physical,
} from "../lib/analysis";
import { national } from "../lib/national";
import { family, rule } from "./family";

const partial = (...rows: string[]) =>
  parse(["Enel Rio", ...rows], "local", [], true);
const net = "ENERGIA ATIVA - KWH HFP 12250.00 12450.00 2.00 400.00";
const solar = "ENERGIA INJETADA HFP INJ 2300.00 2480.00 1.00 180.00";
const rows = [
  "Energia Ativa Fornecida TUSD kWh 150 0,800000 120,00",
  "Energia Ativa Fornecida TE kWh 150 0,500000 75,00",
  "Energia Consumida Faturada TE kWh 250 0,500000 125,00",
  "Energia Consumida Faturada TUSD kWh 250 0,800000 200,00",
  "Energia Atv Inj TE mUC 09/2026 mPT GD1 kWh 150 0,500000- 75,00- 2,00- 12,00-",
  "Energia Atv Inj TUSD mUC 09/2026 mPT GD1 kWh 150 0,600000- 90,00- 1,00- 15,00-",
];
test("GD separa abonos, tarifas e consumo, sem repetir créditos nem confundir injeção", async () => {
  for (const order of [rows, rows.toReversed()]) {
    const { evidence, warning, ...bill } = await partial(
      ...order,
      net,
      solar,
      net,
      solar,
      ...rows,
      "CIP 35,00",
      "Total a pagar 390,00",
      "Energia Injetada HFP no mês: 180.00 kWh. Saldo utilizado no mês: 150.00 kWh.",
      "Saldo atualizado: 0 kWh. Créditos a Expirar no próximo mês: 0 kWh.",
    );
    assert.ok(warning);
    assert.ok(evidence?.["credit-energy"].area);
    assert.equal(bill.gd, "I");
    assert.equal(bill.consumed, 400);
    assert.equal(bill.injected, 180);
    assert.equal(bill.offset, 150);
    assert.equal(bill.before, undefined);
    assert.equal(bill.used, undefined);
    assert.equal(bill.expiring, 0);
    assert.equal(bill.balance, 0);
    assert.equal(discount(bill), 16500);
    assert.deepEqual(reconcile(bill).charges, {
      energy: 12500,
      grid: 23000,
      light: 3500,
    });
    assert.deepEqual(coverage(bill), { percent: 37.5, rest: 250 });
    const copy = describe(presented(bill));
    assert.equal(
      copy.summary,
      "Sua conta ficou R$ 165,00 mais barata com os créditos solares. Neste mês, sua casa usou 400 kWh da rede. Seus créditos solares cobriram 150 kWh. Os outros 250 kWh foram cobrados.",
    );
    assert.doesNotMatch(copy.text, /555,00|Fio B|mínima/);
  }
});
test("colunas deslocadas, tributos com bases diferentes e sinal após os centavos", async () => {
  for (const shift of [0, 43]) {
    const cell = (str: string, x: number, y: number) => ({
      str,
      transform: [1, 0, 0, 1, x + shift, y],
      width: 15,
      height: 6,
    });
    const b = await readLayout(
      [
        [
          cell("Enel RJ", 0, 805),
          cell("Quant.", 105, 700),
          cell("Valor (R$)", 188, 700),
          ...["TE", "TUSD"].flatMap((tag, i) => {
            const y = 678 - 15 * i;
            return [
              cell("Energia Atv Inj " + tag + " GD1", 10, y),
              cell("kWh", 80, y),
              cell("11", 105, y),
              cell("0,123456-", 149, y),
              cell(i ? "10,30-" : "3,70-", 188, y),
              cell("55,00-", 225, y),
            ];
          }),
          cell("Tributos", 300, 600),
          cell("Base", 335, 600),
          cell("Valor", 390, 600),
          ...["PIS", "COFINS", "I CMS"].flatMap((tax, i) => [
            cell(tax, 300, 580 - i * 12),
            cell(i === 2 ? "150,00" : "90,00", 335, 580 - i * 12),
            cell("2,00", 390, 580 - i * 12),
          ]),
        ],
      ],
      "user",
    );
    const area = b.evidence?.["credit-grid"].area;
    assert.ok(area);
    assert.equal(area.x, 10 + shift);
    assert.equal(area.x + area.width, 188 + shift + 15);
    assert.equal(discount(b), 1400);
    assert.equal(taxTotal(b), 600);
    assert.equal(b.taxBases?.icms, 15000);
    assert.equal(b.taxBases?.pis, 9000);
    const candidate = {
      ...family[2],
      taxBases: b.taxBases,
      cnpj: "33050071000158",
      constant: true,
      taxPercent: 25,
    };
    assert.equal(
      estimate({ ...family[2], taxBases: b.taxBases }, rule)?.saved,
      undefined,
    );
    assert.match(
      national(candidate, {
        cnpj: candidate.cnpj,
        version: "test",
        flags: {},
        b1: [],
      }).reason ?? "",
      /bases diferentes/,
    );
  }
});
test("sem certeza não infere consumo de tarifa, injeção de crédito ou desconto de estorno", async () => {
  const a = await partial(
    ...rows.slice(0, 5),
    "Estorno TUSD 7,00-",
    "Multa 5,00",
    "Subtotal 50,00-",
  );
  assert.equal(a.consumed, undefined);
  assert.equal(a.injected, undefined);
  assert.equal(a.offset, undefined);
  assert.equal(discount(a), undefined);
  const b = await partial(net, "ENERGIA ATIVA - KWH HFP 100 399 1 299", solar);
  assert.equal(b.consumed, undefined);
  assert.equal(b.evidence?.consumed.status, "ambíguo");
  assert.equal(b.injected, 180);
  assert.equal(
    (
      await partial(
        "Informações. Saldo utilizado no mês: 13.50 kWh. Saldo atualizado: 3.25 kWh",
      )
    ).offset,
    13.5,
  );
  assert.equal(
    (
      await partial(
        "Saldo atualizado: 13.50 kWh. Créditos a Expirar no próximo mês: 0 kWh",
      )
    ).balance,
    13.5,
  );
});
test("ciclo sem sobreposição, saldos explícitos, cobertura e perfil", () => {
  assert.deepEqual(cycle("2028-02-28", "2028-03-04"), {
    from: "29/02/2028",
    through: "04/03/2028",
    days: 5,
  });
  const msg = (b: Parameters<typeof presented>[0]) =>
    describe(presented(b)).summary;
  assert.match(msg({ consumed: 0, offset: 0 }), /rede foi de 0/);
  assert.match(msg({ consumed: 200, offset: 200 }), /todos.*Outras cobranças/);
  assert.match(msg({ consumed: 200, offset: 0 }), /0 kWh de compensação/);
  assert.doesNotMatch(msg({ consumed: 200 }), /crédito|compensa|%/);
  for (const profile of ["battery", "shared"] as const)
    assert.equal(physical({ ...family[2], profile }), undefined);
  assert.equal(schema.safeParse(family[1]).success, true);
  assert.equal(
    readingSchema.safeParse({ solarCredits: { energy: -50, grid: 10 } })
      .success,
    false,
  );
  const bill = { ...family[2], solarCredits: { energy: 1234, grid: 3300 } };
  const a = presented(bill, explain(bill, undefined, rule));
  assert.equal(a.savings?.saved, 40700);
  assert.equal(discount(bill), 4534);
});

test("cobertura separa uso comprovado, saldo e compensação remota", () => {
  const bill = {
    consumed: 420,
    offset: 260,
    injected: 180,
    before: 100,
    used: 80,
    balance: 20,
    solarCredits: { energy: 11700, grid: 18720 },
    charges: { energy: 7200, grid: 21180, light: 3990 },
    total: 32370,
    taxes: { icms: 11304, pis: 137, cofins: 632 },
  };
  const copy = describe(presented(bill));
  assert.equal(copy.percent, "61,9%");
  assert.match(copy.origin, /180 kWh.*80 kWh vieram/);
  assert.match(copy.text, /160 kWh que os créditos não cobriram/);
  assert.equal(discount(bill), 30420);
  assert.equal(taxTotal(bill), 12073);
  for (const changes of [
    { used: undefined },
    { used: 79 },
    { before: 30 },
    { profile: "shared" as const },
    { offset: undefined },
    { consumed: 0 },
  ])
    assert.equal(describe(presented({ ...bill, ...changes })).origin, "");
});
