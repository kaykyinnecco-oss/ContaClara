import { test } from "node:test";
import assert from "node:assert/strict";
import { family, rule } from "./family";
import { explain, estimate, schema } from "../lib/bill";
import { decimal, parse, rows } from "../lib/reader";
import { webhook } from "../lib/payments";
const [oct, nov, dec] = family;
test("três ciclos, créditos e totais em centavos", () => {
  let balance = 0;
  for (const b of family) {
    assert.equal(b.before, balance);
    balance += b.injected! - b.offset!;
    assert.equal(b.balance, balance);
    assert.equal(
      schema.parse(b).total,
      Math.round((300 - b.offset!) * 110 + b.offset! * 25 + 2000),
    );
  }
  assert.equal(explain(oct).diff, null);
  assert.equal(explain(nov, oct).diff, 0);
  const answer = explain(dec, nov, rule);
  assert.equal(answer.diff, 6800);
  assert.equal(
    answer.text,
    "Você usou a mesma quantidade de energia da rede que em novembro. Naquele mês, seus últimos créditos reduziram a conta em R$ 68,00. Em dezembro, o saldo já tinha acabado.",
  );
  assert.deepEqual(answer.savings, {
    direct: 200,
    consumed: 500,
    without: 57000,
    saved: 40700,
    percent: 71.4,
    version: "exemplo",
  });
});
test("sem extrapolar imóvel, vigência, taxas ou campos ausentes", () => {
  assert.equal(explain(dec, { ...nov, unit: "b".repeat(64) }).diff, null);
  assert.equal(explain(dec, oct).diff, null);
  assert.equal(estimate({ ...dec, generation: undefined }, rule), null);
  assert.equal(estimate({ ...dec, injected: undefined }, rule), null);
  for (const r of [
    undefined,
    { ...rule, valid_until: "2026-12-01" },
    { ...rule, municipality: "OUTRA" },
  ])
    assert.equal(estimate(dec, r)?.saved, undefined);
  assert.equal(
    estimate({ ...dec, charges: { ...dec.charges, other: 1 } }, rule)?.saved,
    undefined,
  );
  assert.equal(schema.safeParse({ ...dec, total: 150 }).success, false);
  assert.equal(schema.safeParse({ ...dec, generation: 100 }).success, false);
  assert.match(
    explain({ ...dec, rate: 1.23 }, { ...nov, rate: 1.1 }).text,
    /tarifa/,
  );
});
test("tabela NF3e e colunas tributárias, sem somar imposto duas vezes", async () => {
  assert.equal(decimal("1.298,04"), 1298.04);
  assert.deepEqual(
    rows([
      { str: "80", transform: [0, 0, 0, 0, 42, 12] },
      { str: "TE", transform: [0, 0, 0, 0, 6, 12.5] },
    ]),
    ["TE 80"],
  );
  const lines = [
    "Ampla Energia e Serviços S.A.",
    "B1 Residencial",
    "INSTALAÇÃO / UNID. CONSUMIDORA",
    "99990001",
    "MÊS/ANO DE REFERÊNCIA VENCIMENTO TOTAL A PAGAR",
    "12/2026 10/01/2027 R$163,00",
    "LEITURA ANTERIOR LEITURA ATUAL DIAS",
    "15/11/2026 15/12/2026 30 15/01/2027",
    "Consumo TE kWh 80 1,100000 88,00 14,00 0,89000",
    "Consumo TUSD kWh 220 0,250000 55,00 11,00 0,18000",
    "CIP 20,00",
    "ICMS 25,00",
    "123456 Energia Ativa FP 100 400 1,00 300 30",
  ];
  const result = await parse(lines, "local");
  assert.equal(result.total, 16300);
  assert.equal(result.consumed, 300);
  assert.equal(result.injected, undefined);
  assert.equal(result.offset, undefined);
  await assert.rejects(
    parse(lines.slice(0, -3).concat(lines.slice(-1)), "local"),
  );
  await assert.rejects(parse([], "local"), /digitalizado/);
  await assert.rejects(parse(["Outra conta"], "local"), /residencial/);
});
test("sem gateway não processa eventos", async () => {
  await assert.rejects(
    webhook(new Uint8Array(), new Headers(), {
      applyOnce: async () => {
        throw Error();
      },
    }),
    /desativada/,
  );
});
