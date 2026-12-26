import type { Memory } from "./national";
import { z } from "zod";
const kwh = z.number().min(0).max(100000);
export const labels = {
  energy: "Energia da rede",
  grid: "Uso da rede",
  wire: "Fio B",
  minimum: "Disponibilidade",
  light: "Iluminação pública",
  flag: "Bandeira tarifária",
  tax: "Tributos à parte",
  other: "Outros lançamentos",
  pending: "Valor sem detalhamento",
};
export type Charge = keyof typeof labels;
const cents = z.number().int().min(-10000000).max(10000000);
const fields = z.strictObject({
  unit: z.string().regex(/^[a-f0-9]{64}$/),
  month: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/),
  distributor: z.string().min(2).max(70),
  cnpj: z
    .string()
    .regex(/^\d{14}$/)
    .optional(),
  profile: z.enum(["local", "battery", "shared"]).optional(),
  gd: z.enum(["I", "II", "III", "unknown"]).optional(),
  floor: z.union([z.literal(30), z.literal(50), z.literal(100)]).optional(),
  taxPercent: z.number().min(0).max(65).optional(),
  constant: z.boolean().optional(),
  extra: cents.optional(),
  category: z.enum(["B1", "other"]),
  city: z
    .string()
    .regex(/^[A-Z ]{3,45}$/)
    .optional(),
  start: z.iso.date(),
  end: z.iso.date(),
  total: cents.nonnegative(),
  charges: z.partialRecord(z.enum(Object.keys(labels) as Charge[]), cents),
  consumed: kwh,
  injected: kwh.optional(),
  offset: kwh.optional(),
  before: kwh.optional(),
  used: kwh.optional(),
  balance: kwh.optional(),
  expiring: kwh.optional(),
  rate: z.number().positive().max(20).optional(),
  generation: kwh.optional(),
  rememberProfile: z.boolean().optional(),
  prices: z
    .strictObject({
      source: z.literal("billed-taxed-v1"),
      start: z.iso.date(),
      end: z.iso.date(),
      quantity: kwh,
      energy: z.string().regex(/^\d{1,2}\.\d{2,9}$/),
      grid: z.string().regex(/^\d{1,2}\.\d{2,9}$/),
      energyValue: cents.positive(),
      gridValue: cents.positive(),
    })
    .optional(),
  solarCredits: z
    .strictObject({
      energy: cents.positive(),
      grid: cents.positive(),
    })
    .optional(),
  taxBases: z
    .strictObject({
      pis: cents.optional(),
      cofins: cents.optional(),
      icms: cents.optional(),
    })
    .optional(),
  taxes: z
    .strictObject({
      pis: cents.optional(),
      cofins: cents.optional(),
      icms: cents.optional(),
    })
    .optional(),
});
export function differentBases(b: Pick<Reading, "taxBases">) {
  return (
    new Set(Object.values(b.taxBases ?? {}).filter((v) => v != null)).size > 1
  );
}
export function cycle(start: string, end: string) {
  const first = Date.parse(start) + 86400000;
  return {
    from: date(new Date(first).toISOString().slice(0, 10)),
    through: date(end),
    days: (Date.parse(end) - first) / 86400000 + 1,
  };
}
export function matchesMonth(ref: string, end: string) {
  const diff = months(ref) - months(end.slice(0, 7));
  return diff === 0 || diff === 1;
}
export const readingSchema = fields
  .partial()
  .refine(
    (b) =>
      !b.start ||
      !b.end ||
      (days({ start: b.start, end: b.end }) > 0 &&
        days({ start: b.start, end: b.end }) <= 65),
    "Confira as datas de leitura.",
  )
  .refine(
    (b) => !b.month || !b.end || matchesMonth(b.month, b.end),
    "Confira o mês da conta.",
  )
  .refine(
    (b) => b.offset == null || b.consumed == null || b.offset <= b.consumed,
    "A compensação supera o consumo da rede.",
  )
  .refine(
    (b) =>
      b.generation == null ||
      !!(
        b.start &&
        b.end &&
        b.injected != null &&
        b.consumed != null &&
        b.profile === "local" &&
        b.generation >= b.injected
      ),
    "Confira o período, a geração e a energia injetada.",
  );
export type Reading = z.infer<typeof readingSchema>;
export const schema = fields
  .refine(
    (b) =>
      days(b) > 0 &&
      days(b) <= 65 &&
      b.end.slice(0, 7) <= b.month &&
      months(b.month) - months(b.end.slice(0, 7)) <= 1,
    "Confira o período de leitura.",
  )
  .refine(
    (b) =>
      Object.keys(b.charges).length > 0 &&
      Object.values(b.charges).reduce((a, c) => a + c, 0) === b.total,
    "A soma dos itens não confere com o total. Baixe a fatura completa.",
  )
  .refine(
    (b) => b.offset === undefined || b.offset <= b.consumed,
    "A compensação supera a energia da rede.",
  )
  .refine(
    (b) =>
      b.generation === undefined ||
      b.injected === undefined ||
      b.generation >= b.injected,
    "A geração deve cobrir a energia injetada. Confira as datas.",
  );
export type Bill = z.infer<typeof schema>;
export const money = (c: number) =>
  new Intl.NumberFormat("pt-BR", { currency: "BRL", style: "currency" })
    .format(c / 100)
    .replace(/\u00a0/g, " ");
export const num = (x: number) =>
  x.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
export const date = (s: string) => s.split("-").reverse().join("/");
export const month = (s: string) =>
  new Date(s + "-01T12:00Z").toLocaleString("pt-BR", {
    month: "long",
    timeZone: "UTC",
  });
export const titleMonth = (s: string) =>
  month(s).replace(/^./, (l) => l.toUpperCase()) + " de " + s.slice(0, 4);
function months(s: string) {
  return +s.slice(0, 4) * 12 + Number(s.slice(5, 7));
}
function days(b: { start: string; end: string }) {
  return (Date.parse(b.end) - Date.parse(b.start)) / 86400000;
}
export const ruleSchema = z.object({
  version: z.string(),
  valid_from: z.iso.date(),
  valid_until: z.iso.date(),
  municipality: z.string(),
  distributor: z.string(),
  category: z.string(),
  verified: z.literal(true),
  terms: z.strictObject({
    model: z.literal("linear-tax-inclusive-v1"),
    full: z.number().positive(),
    compensated: z.number().nonnegative(),
    floorKwh: kwh,
    lightingCents: cents.nonnegative(),
  }),
});
export type Rule = z.infer<typeof ruleSchema>;
export function estimate(b: Bill, r?: Rule) {
  if (
    b.profile !== "local" ||
    (b.generation != null && b.injected != null && b.generation < b.injected) ||
    b.injected == null ||
    b.generation == null
  )
    return null;
  const direct = b.generation - b.injected,
    consumed = direct + b.consumed;
  if (
    !r ||
    !r.verified ||
    differentBases(b) ||
    r.distributor !== b.distributor ||
    r.category !== b.category ||
    !b.city ||
    r.municipality !== b.city ||
    r.valid_from > b.start ||
    r.valid_until < b.end ||
    b.offset == null
  )
    return { direct, consumed };
  const t = r.terms;
  // Only a verified all-inclusive linear tariff with fixed lighting is supported.
  if (
    b.charges.light !== t.lightingCents ||
    b.charges.pending ||
    b.charges.flag ||
    b.charges.tax ||
    b.charges.minimum ||
    b.charges.wire ||
    b.charges.other ||
    Math.round((b.consumed - b.offset) * t.full) !== b.charges.energy ||
    Math.round(b.offset * t.compensated) !== b.charges.grid
  )
    return { direct, consumed };
  const without =
    Math.round(Math.max(consumed, t.floorKwh) * t.full) + t.lightingCents;
  if (!without) return { direct, consumed };
  return {
    direct,
    consumed,
    without,
    saved: without - b.total,
    percent: Math.round((1000 * (without - b.total)) / without) / 10,
    version: r.version,
  };
}
export function explain(b: Bill, prev?: Bill, rule?: Rule, memory?: Memory) {
  const p =
    prev &&
    prev.unit === b.unit &&
    prev.cnpj === b.cnpj &&
    prev.category === b.category &&
    months(b.month) - months(prev.month) === 1 &&
    prev.end === b.start
      ? prev
      : undefined;
  const diff = p ? b.total - p.total : null;
  const heading =
    diff != null && diff > 0
      ? "Por que minha conta subiu?"
      : b.total > 0 && b.offset
        ? "Por que ainda paguei?"
        : "O que aconteceu neste mês?";
  const physical = estimate(b, rule);
  const savings =
    physical &&
    memory?.without != null &&
    memory.without > 0 &&
    (!differentBases(b) || memory.method === "invoice-v1") &&
    memory.saved != null &&
    memory.percent != null &&
    memory.saved === memory.without - (b.total - (b.extra ?? 0)) &&
    memory.percent === Math.round((memory.saved * 1000) / memory.without) / 10
      ? {
          ...physical,
          without: memory.without,
          saved: memory.saved,
          percent: memory.percent,
        }
      : physical;
  const charges = (Object.entries(b.charges) as [Charge, number][])
    .filter(([k, v]) => k !== "pending" && v > 0)
    .sort((a, c) => c[1] - a[1]);
  let text =
    "Você usou " +
    num(b.consumed) +
    " kWh da rede" +
    (b.offset != null
      ? " e compensou " + num(b.offset) + " kWh."
      : ". A fatura não identifica quanto foi compensado.");
  if (charges.length)
    text +=
      (b.charges.pending
        ? " Entre os itens identificados, o maior foi "
        : " O maior item foi ") +
      labels[charges[0][0]].toLowerCase() +
      " (" +
      money(charges[0][1]) +
      ").";
  if (b.charges.pending)
    text +=
      " Faltam detalhes de " + money(b.charges.pending) + " em cobranças.";
  if (p && diff !== null) {
    const same = p.consumed === b.consumed;
    const energyDiff =
      (b.charges.energy ?? 0) +
      (b.charges.grid ?? 0) -
      (p.charges.energy ?? 0) -
      (p.charges.grid ?? 0);
    const old = estimate(p, rule);
    if (
      same &&
      diff > 0 &&
      p.used &&
      p.before === p.used &&
      p.balance === 0 &&
      b.before === 0 &&
      b.injected === p.injected &&
      b.offset != null &&
      p.offset === b.offset + p.used &&
      energyDiff === diff &&
      old?.without &&
      savings?.without &&
      rule &&
      Math.round(p.used * (rule.terms.full - rule.terms.compensated)) === diff
    ) {
      text =
        "Você usou a mesma quantidade de energia da rede que em " +
        month(p.month) +
        ". Naquele mês, seus últimos créditos reduziram a conta em " +
        money(diff) +
        ". Em " +
        month(b.month) +
        ", o saldo já tinha acabado.";
    } else {
      text = same
        ? "Você usou os mesmos " +
          num(b.consumed) +
          " kWh da rede que em " +
          month(p.month) +
          "."
        : "O consumo da rede passou de " +
          num(p.consumed) +
          " para " +
          num(b.consumed) +
          " kWh.";
      if (days(b) !== days(p))
        text += " O ciclo passou de " + days(p) + " para " + days(b) + " dias.";
      if (b.rate != null && p.rate != null && b.rate !== p.rate)
        text +=
          " A tarifa por kWh mudou de R$ " +
          num(p.rate) +
          " para R$ " +
          num(b.rate) +
          ".";
      else if (b.offset != null && p.offset != null && b.offset !== p.offset)
        text +=
          " A compensação passou de " +
          num(p.offset) +
          " para " +
          num(b.offset) +
          " kWh.";
      else {
        const change = charges.find(
          ([k, v]) => p.charges[k] != null && p.charges[k] !== v,
        );
        if (change)
          text +=
            " " +
            labels[change[0]] +
            " passou de " +
            money(p.charges[change[0]]!) +
            " para " +
            money(change[1]) +
            ".";
        else text += " Confira os itens da cobrança para comparar os valores.";
      }
    }
  }
  return { bill: b, heading, text, diff, previous: p?.month, savings, memory };
}
export type Summary = ReturnType<typeof explain>;
