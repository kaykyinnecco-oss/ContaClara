import { z } from "zod";
import { differentBases, type Bill } from "./bill";
export type Provider = {
  cnpj: string;
  agency: {
    name: string;
    alias: string;
    uf: string[];
    legal: string;
    names: string[];
  };
};
export type Period = {
  start: string;
  end: string;
  te: string | null;
  tusd: string | null;
  wire: string | null;
  resolution: string;
};
export type Rates = {
  cnpj: string;
  version: string;
  b1: Period[];
  flags: Record<string, [string, string | null]>;
};
export const memorySchema = z.object({
  method: z.enum(["invoice-v1", "tariff-v1"]).optional(),
  directValue: z.number().int().optional(),
  version: z.string().max(64),
  reason: z.string().max(260).optional(),
  steps: z.array(z.string().max(360)).max(9),
  base: z.number().optional(),
  flag: z.number().optional(),
  wire: z.number().optional(),
  without: z.number().optional(),
  saved: z.number().optional(),
  percent: z.number().optional(),
});
export type Memory = z.infer<typeof memorySchema>;
const round = (n: number) => Math.round(n * 1e9) / 1e9;
const fmt = (n: number) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: 6 });
function tariff(b: Bill, r?: Rates): Memory {
  const m: Memory = { version: r?.version || "vazio", steps: [] };
  const stop = (reason: string) => ({ ...m, reason });
  if (b.category !== "B1")
    return stop(
      "Esta modalidade exige outra regra. Confira o grupo e os postos tarifários na fatura.",
    );
  if (!r || !b.cnpj || r.cnpj !== b.cnpj)
    return stop("Confirme a distribuidora para consultar a tarifa.");
  if (!b.profile)
    return stop(
      "Informe se há bateria ou divisão de créditos para estimar o consumo.",
    );
  if (b.profile !== "local")
    return stop(
      b.profile === "battery"
        ? "Com bateria, é preciso conhecer as cargas, descargas e perdas do ciclo."
        : "Para rateio é preciso conferir os créditos distribuídos a cada unidade.",
    );
  if (differentBases(b))
    return stop(
      "Os impostos usam bases diferentes. Para estimar o total em reais, faltam as regras de tributação e de iluminação pública sem energia solar.",
    );
  const blocks = new Map<Period, number>(),
    months = new Map<string, number>();
  let n = 0,
    base = 0,
    flag = 0,
    wire = 0,
    knownWire = true;
  // Previous reading excluded, current reading included. Never bridge a gap or an ambiguous day.
  for (
    let t = Date.parse(b.start) + 86400000;
    t <= Date.parse(b.end);
    t += 86400000
  ) {
    const d = new Date(t).toISOString().slice(0, 10),
      rows = r.b1.filter((v) => v.start <= d && v.end >= d);
    if (rows.length !== 1)
      return stop(
        rows.length
          ? "Há vigências sobrepostas. Confira a resolução da distribuidora."
          : "Falta uma tarifa B1 vigente em parte do ciclo. Confira as leituras e a distribuidora.",
      );
    const row = rows[0],
      month = d.slice(0, 7) + "-01";
    if (
      !row.te?.trim() ||
      !row.tusd?.trim() ||
      Number(row.te) < 0 ||
      Number(row.tusd) < 0 ||
      !row.resolution?.trim()
    )
      return stop(
        "Falta a resolução ou um componente do preço. Confira a tarifa publicada pela ANEEL.",
      );
    base += (Number(row.te) + Number(row.tusd)) / 1000;
    if (
      !row.wire?.trim() ||
      !Number.isFinite(Number(row.wire)) ||
      Number(row.wire) < 0
    )
      knownWire = false;
    else wire += Number(row.wire) / 1000;
    blocks.set(row, (blocks.get(row) || 0) + 1);
    months.set(month, (months.get(month) || 0) + 1);
    n++;
  }
  if (!n || n > 65 || !Number.isFinite(base) || base <= 0)
    return stop("Confira o período e as tarifas da conta.");
  m.base = round(base / n);
  for (const [v, days] of blocks)
    m.steps.push(
      days +
        " dias · " +
        v.resolution +
        ". TE de R$ " +
        fmt(Number(v.te) / 1000) +
        " e TUSD de R$ " +
        fmt(Number(v.tusd) / 1000) +
        " por kWh, antes dos tributos.",
    );
  if (knownWire) {
    m.wire = round(wire / n);
    m.steps.push(
      "O Fio B representa R$ " + fmt(m.wire) + "/kWh da rede. Já está na TUSD.",
    );
    const y = Number(b.end.slice(0, 4));
    if (
      b.gd === "II" &&
      y >= 2023 &&
      y <= 2028 &&
      b.start.slice(0, 4) === b.end.slice(0, 4)
    )
      m.steps.push(
        "Na transição da GD II, o percentual de referência é " +
          (y - 2022) * 15 +
          "% do Fio B. O valor efetivo depende da compensação e do mínimo faturável.",
      );
  }
  for (const [month, days] of months) {
    const f = r.flags[month];
    if (
      !f ||
      !f[1]?.trim() ||
      !Number.isFinite(Number(f[1])) ||
      Number(f[1]) < 0
    )
      return stop("Falta a bandeira do mês. Confira a competência na conta.");
    flag += (days * Number(f[1])) / 1000;
  }
  m.flag = round(flag / n);
  m.steps.push(
    "Média por dia do ciclo, com adicional de bandeira de R$ " +
      fmt(m.flag) +
      "/kWh antes de impostos.",
  );
  if (b.injected == null || b.generation == null)
    return stop(
      "Use a injeção da conta e a geração das placas nas mesmas datas para calcular o consumo total.",
    );
  if (b.generation < b.injected)
    return stop(
      "A geração deve cobrir a energia enviada à rede no mesmo período.",
    );
  if (
    !b.floor ||
    b.taxPercent == null ||
    b.charges.light == null ||
    !b.constant ||
    b.extra == null
  )
    return stop(
      "Os dados de ligação, impostos ou iluminação ainda não permitem uma estimativa segura em reais.",
    );
  if (!b.city)
    return stop(
      "O município de fornecimento precisa estar na área atendida pela distribuidora.",
    );
  if (
    (b.charges.pending ?? 0) < 0 ||
    (b.charges.other != null && b.charges.other !== b.extra)
  )
    return stop(
      "Confira os lançamentos avulsos e a diferença entre os itens e o total da fatura.",
    );
  const real = b.total - b.extra;
  if (real <= 0 || b.charges.light < 0 || real < b.charges.light)
    return stop("Confira a iluminação e os lançamentos avulsos.");
  const energy = Math.max(b.floor, b.consumed + b.generation - b.injected);
  const without =
    Math.round(
      (((energy * (base + flag)) / n) * 100) / (1 - b.taxPercent / 100),
    ) + b.charges.light;
  if (without <= 0)
    return stop("O total projetado não permite estimar o percentual.");
  m.steps.push(
    "Cenário B1 convencional sem solar · " +
      fmt(energy) +
      " kWh faturáveis, mínimo de " +
      b.floor +
      " kWh. Tributos de " +
      fmt(b.taxPercent) +
      "% por dentro, aplicados uma vez. Iluminação mantida. Lançamentos avulsos excluídos de ambos os totais.",
  );
  m.without = without;
  m.saved = without - real;
  m.percent = Math.round((m.saved * 1000) / without) / 10;
  return m;
}
export const priceNote =
  "Usamos o preço da energia desta conta e mantivemos a iluminação pública. O valor real pode variar.";
export function national(b: Bill, r?: Rates): Memory {
  const primary = tariff(b, r);
  if (primary.without != null) return { ...primary, method: "tariff-v1" };
  const p = b.prices,
    c = b.solarCredits;
  if (
    !p ||
    !c ||
    b.category !== "B1" ||
    b.profile !== "local" ||
    b.injected == null ||
    b.generation == null ||
    b.generation < b.injected ||
    !b.offset ||
    b.consumed <= b.offset ||
    b.start !== p.start ||
    b.end !== p.end ||
    b.charges.light == null ||
    b.charges.light < 0 ||
    b.charges.energy == null ||
    b.charges.grid == null ||
    b.extra ||
    Object.entries(b.charges).some(
      ([k, v]) => v !== 0 && !["energy", "grid", "light"].includes(k),
    ) ||
    Object.values(b.charges).reduce((x, y) => x + y, 0) !== b.total ||
    Math.abs(b.consumed - b.offset - p.quantity) > 1e-7 ||
    b.consumed <= (b.floor ?? 0)
  )
    return primary;
  const scale = 1000000000n;
  const fixed = (s: string) => {
    const [a, f = ""] = s.split(".");
    return BigInt(a + f.padEnd(9, "0"));
  };
  const te = fixed(p.energy),
    tu = fixed(p.grid);
  const units = (v: number) => BigInt(Math.round(v * 1e6));
  const cost = (q: bigint, rate: bigint) =>
    Number((q * rate + scale * 5000n) / (scale * 10000n));
  if (
    te <= 0n ||
    tu <= 0n ||
    Math.abs(cost(units(p.quantity), te) - p.energyValue) > 1 ||
    Math.abs(cost(units(p.quantity), tu) - p.gridValue) > 1 ||
    p.energyValue > b.charges.energy + c.energy ||
    p.gridValue > b.charges.grid + c.grid
  )
    return primary;
  const direct = units(b.generation) - units(b.injected),
    directValue = cost(direct, te + tu),
    credit = c.energy + c.grid,
    saved = credit + directValue,
    without = b.total + saved;
  const br = (n: number) => "R$ " + (n / 100).toFixed(2).replace(".", ",");
  return {
    method: "invoice-v1",
    version: p.source,
    directValue,
    saved,
    without,
    percent: Math.round((saved * 1000) / without) / 10,
    steps: [
      "Preço por kWh com tributos nas linhas de energia consumida faturada. TE de R$ " +
        p.energy.replace(".", ",") +
        " + TUSD de R$ " +
        p.grid.replace(".", ",") +
        " = R$ " +
        (Number(te + tu) / 1e9).toLocaleString("pt-BR", {
          maximumFractionDigits: 9,
        }) +
        ".",
      fmt(b.generation) +
        " − " +
        fmt(b.injected) +
        " = " +
        fmt(Number(direct) / 1e6) +
        " kWh usados em casa. Pelo preço da conta, isso equivale a " +
        br(directValue) +
        ".",
      br(credit) +
        " + " +
        br(directValue) +
        " = " +
        br(saved) +
        " de economia estimada.",
      priceNote,
    ],
  };
}
