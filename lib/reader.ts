import type { Provider } from "./national";
import {
  matchesMonth,
  readingSchema,
  schema,
  labels,
  type Reading,
  type Charge,
} from "./bill";

export type Fragment = {
  str: string;
  transform: number[];
  width?: number;
  height?: number;
};
export type Area = {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type Origin = {
  status: "lido" | "calculado" | "confirmado" | "ambíguo" | "ausente";
  area?: Area;
};
export type Evidence = Record<string, Origin>;
export type Draft = Reading & { warning?: string; evidence?: Evidence };
type Cell = Area & { text: string };
type Line = { parts: Cell[]; text: string; page: number; y: number };
function clean(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .replace(/[−–]/g, "-")
    .trim();
}
function group(items: Fragment[], page: number): Line[] {
  const out: Line[] = [];
  for (const f of items
    .filter((i) => i.str.trim())
    .sort((a, b) => b.transform[5] - a.transform[5])) {
    const x = f.transform[4],
      y = f.transform[5];
    let row = out.at(-1);
    if (!row || Math.abs(row.y - y) > 1.6) {
      row = { page, y, text: "", parts: [] };
      out.push(row);
    }
    row.parts.push({
      page,
      x,
      y,
      width: f.width ?? 0,
      height: f.height || 8,
      text: f.str.trim(),
    });
  }
  for (const l of out) {
    l.parts.sort((a, b) => a.x - b.x);
    l.text = l.parts.map((v) => v.text).join(" ");
  }
  return out;
}
export function rows(items: Fragment[]) {
  return group(items, 1).map((r) => r.text);
}
export async function hashUnit(owner: string, id: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(owner + ":" + id.replace(/\D/g, "")),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export const decimal = (s: string) =>
  Number(s.replace(/\./g, "").replace(",", "."));
const meterNumber = (s: string) =>
  s.includes(",") || /^\d{1,3}(?:\.\d{3})+$/.test(s) ? decimal(s) : Number(s);
const cents = (s: string) =>
  Math.round(decimal(s.replace(/-/g, "")) * 100) * (s.includes("-") ? -1 : 1);
const amounts = /-?\d[\d.]*,\d{2}-?(?!\d)/g;
const dates = /\b\d{2}\/\d{2}\/20\d{2}\b/g;
const monthToken =
  /(?<![\d/])\b(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ|0[1-9]|1[012])[ /-](20\d\d)\b/;
function ref(s: string) {
  const m = s.match(monthToken);
  if (!m) return;
  const n =
    Number(m[1]) ||
    1 +
      "JAN FEV MAR ABR MAI JUN JUL AGO SET OUT NOV DEZ"
        .split(" ")
        .indexOf(m[1]);
  return m[2] + "-" + String(n).padStart(2, "0");
}
const unitLabel =
  /(?:^|\b)(?:INSTALACAO(?: *\/ *(?:UNID\.?|UNIDADE) CONSUMIDORA)?|UNIDADE CONSUMIDORA|CODIGO DO IMOVEL) *[:#-]? *([\d.-]{4,24})(?!\d|\/)/;
const enel = "33050071000158",
  light = "60444437000146";
function issuer(lines: Line[], providers: Provider[]) {
  const top = lines
    .filter((l) => l.page === 1)
    .slice(0, 32)
    .map((l) => l.text)
    .join("\n");
  const ids = (
    top.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g) || []
  ).map((s) => s.replace(/\D/g, ""));
  const known = Array.from(
    new Set(
      ids.filter(
        (id) =>
          [enel, light].includes(id) || providers.some((p) => p.cnpj === id),
      ),
    ),
  );
  const name =
    /AMPLA ENERGIA E SERVICOS|ENEL (?:DISTRIBUICAO )?(?:RIO|RJ)\b/.test(top)
      ? enel
      : /LIGHT (?:SESA|SERVICOS DE ELETRICIDADE|S\.?A\.?)/.test(top)
        ? light
        : undefined;
  if (name) return !known.length || known.includes(name) ? name : undefined;
  const legal = providers.filter(
    (p) =>
      known.includes(p.cnpj) &&
      p.agency.legal &&
      top.includes(clean(p.agency.legal)),
  );
  return legal.length === 1
    ? legal[0].cnpj
    : known.length === 1
      ? known[0]
      : undefined;
}
const quantities: [keyof Reading, RegExp][] = [
  [
    "consumed",
    /^(?:CONSUMO(?! COMPENSADO)(?: DA REDE| MEDIDO| FATURADO DA REDE)?|ENERGIA ATIVA (?:FORNECIDA|CONSUMIDA))/,
  ],
  [
    "injected",
    /^(?:ENERGIA (?:ATIVA )?INJETADA|INJECAO FISICA|ENERGIA FORNECIDA A REDE)/,
  ],
  [
    "offset",
    /^(?:ENERGIA (?:ATIVA )?COMPENSADA|TOTAL COMPENSADO|CONSUMO COMPENSADO|SALDO UTILIZADO NO MES)/,
  ],
  ["before", /^(?:SALDO ANTERIOR|CREDITOS ANTERIORES)/],
  ["used", /^CREDITOS (?:ANTERIORES )?(?:UTILIZADOS|USADOS)/],
  [
    "balance",
    /^(?:SALDO (?:FINAL|ACUMULADO|ATUALIZADO|ATUAL)|CREDITOS ACUMULADOS)/,
  ],
  ["expiring", /^CREDITOS A (?:VENCER|EXPIRAR)/],
];
function charge(s: string): Charge | undefined {
  if (/^(?:CIP\b|COSIP|ILUMINACAO|CONTRIB.*ILUM)/.test(s)) return "light";
  if (/\bFIO B\b/.test(s)) return "wire";
  if (/^(?:CUSTO DE )?DISPONIBILIDADE/.test(s)) return "minimum";
  if (/^(?:ADICIONAL )?BAND(?:EIRA)?\b/.test(s)) return "flag";
  if (/^TRIBUTOS ADICIONAIS/.test(s)) return "tax";
  if (/^(MULTA|JUROS|OUTROS|AJUSTE|CORRECAO|DESCONTO)/.test(s)) return "other";
  if (/^USO DA REDE/.test(s)) return "grid";
  if (!/^(?:ENERGIA|CONSUMO|CREDITO)/.test(s)) return;
  if (/\bTUSD\b/.test(s)) return "grid";
  if (
    /\bTE\b|^ENERGIA (?:ATIVA (?:FORNECIDA|CONSUMIDA)|NAO COMPENSADA)|^CONSUMO DE ENERGIA/.test(
      s,
    )
  )
    return "energy";
}
function area(c: Cell): Area {
  return { page: c.page, x: c.x, y: c.y, width: c.width, height: c.height };
}
function linesOf(pages: Fragment[][]) {
  return pages
    .flatMap((p, i) => group(p, i + 1))
    .map((l) => ({
      ...l,
      text: clean(l.text),
      parts: l.parts.map((c) => ({ ...c, text: clean(c.text) })),
    }));
}
export async function readLayout(
  pages: Fragment[][],
  owner: string,
  providers: Provider[] = [],
  partial = true,
): Promise<Draft> {
  const lines = linesOf(pages);
  if (!lines.length)
    throw Error(
      "Este PDF parece digitalizado. Baixe a segunda via com texto selecionável ou preencha à mão.",
    );
  const evidence: Evidence = Object.fromEntries(
    [
      ...Object.keys(schema.shape),
      ...Object.keys(labels),
      "pis",
      "cofins",
      "icms",
    ].map((k) => [k, { status: "ausente" }]),
  );
  const data: Reading = {},
    charges: NonNullable<Reading["charges"]> = {},
    taxes: NonNullable<Reading["taxes"]> = {};
  const source = (key: string, c: Cell, status: Origin["status"] = "lido") => {
    evidence[key] = { status, area: area(c) };
  };
  function put<K extends keyof Reading>(
    key: K,
    v: Reading[K],
    c: Cell,
    status: Origin["status"] = "lido",
  ) {
    if (v === undefined || evidence[key]?.status === "ambíguo") return;
    if (data[key] !== undefined && data[key] !== v) {
      delete data[key];
      source(key, c, "ambíguo");
      return;
    }
    data[key] = v;
    source(key, c, status);
  }
  function hint(key: string, c: Cell) {
    if (!evidence[key]?.area)
      evidence[key] = { status: "ausente", area: area(c) };
  }
  const id = issuer(lines, providers),
    rio = id === enel;
  if (id) {
    const p = providers.find((v) => v.cnpj === id),
      c =
        lines.find(
          (l) =>
            l.text.replace(/\D/g, "").includes(id) ||
            /AMPLA ENERGIA|LIGHT |ENEL /.test(l.text),
        )?.parts[0] ?? lines[0].parts[0];
    put("cnpj", id, c);
    put(
      "distributor",
      p?.agency.name ?? (rio ? "Enel Rio" : id === light ? "Light" : undefined),
      c,
    );
  }
  const headings = lines.find(
    (l) => l.page === 1 && /CLASSIFICACAO/.test(l.text),
  );
  const header = lines.find(
    (l) => l.page === 1 && /TOTAL A PAGAR/.test(l.text),
  );
  const pair =
    rio &&
    header &&
    lines.find(
      (l) =>
        l.page === 1 &&
        l.y < header.y &&
        l.y >= header.y - 26 &&
        l.parts.some((c) => /^\d{4,14}\s*\/\s*\d{4,14}$/.test(c.text)),
    );
  const solarCredits: Partial<Record<"energy" | "grid", number>> = {};
  const taxBases: NonNullable<Reading["taxBases"]> = {};
  const rates = new Map<string, { q: number; rate: string; value: number }>();
  let priceX: number | undefined,
    blocked = false;
  const postedRows = new Set<string>();
  let baseColumn: Cell | undefined;
  const embedded = [
    ["offset", /\bSALDO UTILIZADO NO MES\s*:?\s*([\d.,]+)\s*KWH\b/],
    ["balance", /\bSALDO ATUALIZADO\s*:?\s*([\d.,]+)\s*KWH\b/],
    [
      "expiring",
      /\bCREDITOS A (?:EXPIRAR|VENCER) NO PROXIMO MES\s*:?\s*([\d.,]+)\s*KWH\b/,
    ],
    ["injected", /\bENERGIA INJETADA HFP NO MES\s*:?\s*([\d.,]+)\s*KWH\b/],
  ] as const;
  const meterValues = new Map<string, { qty: number; cell: Cell }[]>();
  let page = 0,
    valueColumn: Cell | undefined,
    taxColumn: Cell | undefined,
    historyX = Infinity,
    inHistory = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i],
      p = l.parts,
      c = p[0],
      s = l.text;
    if (page !== l.page) {
      page = l.page;
      valueColumn = taxColumn = baseColumn = undefined;
      priceX = undefined;
      historyX = Infinity;
      inHistory = false;
    }
    const near = lines
      .slice(i + 1, i + 15)
      .filter((v) => v.page === page && l.y - v.y <= 32);
    const next = near[0]?.text ?? "";
    function below(label: Cell, rx: RegExp) {
      const center = label.x + label.width / 2;
      for (const r of near) {
        const candidates = r.parts.filter(
          (t) =>
            rx.test(t.text) &&
            Math.abs(t.x + t.width / 2 - center) <=
              Math.max(17, label.width * 0.65),
        );
        if (candidates.length === 1) return candidates[0];
      }
    }
    if (
      /TARIFA BRANCA|B1 BAIXA RENDA|TARIFA POR HORARIO|DESCONTO ESPECIAL|FAIXA DE CONSUMO|HORARIO DE PONTA/.test(
        s,
      )
    )
      blocked = true;
    const priceLabel = p.find((t) => /^PRECO UNIT/.test(t.text));
    if (
      priceLabel &&
      (/COM TRIBUTOS/.test(s) ||
        near.some((r) =>
          r.parts.some(
            (t) =>
              /COM TRIBUTOS/.test(t.text) && Math.abs(t.x - priceLabel.x) < 20,
          ),
        ))
    )
      priceX = priceLabel.x;
    if (/HISTORICO (?:DE )?CONSUMO/.test(s)) inHistory = true;
    if (/MEDICAO|ITENS DA FATURA|TOTAL A PAGAR/.test(s)) inHistory = false;
    const history = p.find((t) => /^CONSUMO *\/ *KWH/.test(t.text));
    if (history && p.length > 1) historyX = history.x - 32;
    if (!inHistory)
      for (const [key, pattern] of embedded) {
        const found = pattern.exec(s);
        if (!found) continue;
        const target =
          p.find((t) => pattern.test(t.text)) ??
          p.find((t) => t.text.includes(found[1])) ??
          c;
        const qty = found[1].includes(",")
          ? decimal(found[1])
          : Number(found[1]);
        put(key, qty, target);
      }
    if (page === 1 && !inHistory) {
      if (
        (headings && headings.y >= l.y && headings.y - l.y < 24) ||
        (!headings &&
          /^(?:CLASS[E]|SUBGRUPO|GRUPO|B[1-4]\b|RESIDENCIAL B1)/.test(s))
      ) {
        const group = p.find((t) =>
          /\bB[1-4]\b|RESIDENCIAL|TARIFA BRANCA/.test(t.text),
        );
        const supply = p.find((t) =>
          /\b(?:MONOFASIC[AO]|TRIFASIC[AO]|BIFASIC[AO] (?:DE )?[23] FIOS)\b/.test(
            t.text,
          ),
        );
        if (supply)
          put(
            "floor",
            /TRIFASIC/.test(supply.text)
              ? 100
              : /BIFASIC[AO] (?:DE )?3/.test(supply.text)
                ? 50
                : 30,
            supply,
          );
        const classification = s.split(
          /(?:AVISO|SAIBA|INFORMAC|CADASTR|MENSAGEM)/,
        )[0];
        if (
          /\bB1\b/.test(classification) &&
          !/RESIDENCIAL/.test(classification) &&
          /^RESIDENCIAL\b/.test(next)
        )
          put(
            "category",
            /BAIXA RENDA|SOCIAL|BRANCA/.test(next) ? "other" : "B1",
            group ?? c,
          );
        if (
          /(?:BAIXA RENDA|BRANCA|\bB[234]\b)/.test(classification) ||
          (/SOCIAL/.test(classification) &&
            /RESIDENCIAL|CLASSIFICACAO|\bB1\b/.test(classification))
        )
          put("category", "other", group ?? c);
        else if (
          /\bB1\b/.test(classification) &&
          /RESIDENCIAL/.test(classification)
        )
          put("category", "B1", group ?? c);
      }
      if (/^PERFIL (?:SOLAR|DA INSTALACAO)\b *:?/.test(s))
        put(
          "profile",
          /RATEIO|COMPARTILHADA/.test(s) && !s.includes("SEM RATEIO")
            ? "shared"
            : /COM BATERIA/.test(s)
              ? "battery"
              : /LOCAL SEM BATERIA E SEM RATEIO/.test(s)
                ? "local"
                : undefined,
          c,
        );
      const city = s.match(/^MUNICIPIO *:? *([A-Z ]{3,45})$/)?.[1];
      if (city) put("city", city, c);
      const rate = s.match(/^TARIFA (?:COM TRIBUTOS|FINAL).*?(\d+,\d+)/)?.[1];
      if (rate) put("rate", decimal(rate), c);
      if (
        !/CLASSIFICACAO/.test(s) &&
        /INSTALACAO|UNIDADE CONSUMIDORA|CODIGO DO IMOVEL/.test(s)
      ) {
        const label =
          p.find((part) =>
            /INSTALACAO|UNIDADE CONSUMIDORA|CODIGO DO IMOVEL/.test(part.text),
          ) ?? c;
        const cell = below(label, /^\d{4,24}$/);
        hint("unit", label);
        const direct = s.match(unitLabel)?.[1];
        const n =
          direct ?? cell?.text ?? (/^\d{4,24}$/.test(next) ? next : undefined);
        if (n && /^\d{4,24}$/.test(n.replace(/\D/g, "")))
          put(
            "unit",
            await hashUnit(owner, n),
            direct ? label : (cell ?? label),
          );
      }
      if (pair === l) {
        const dual = p.find((t) => /^\d{4,14}\s*\/\s*\d{4,14}$/.test(t.text))!;
        const first = dual.text.split("/")[0].trim();
        if (
          lines.some(
            (r) => r.page > 1 && r.parts.some((z) => z.text === first),
          ) &&
          headings
        )
          put("unit", await hashUnit(owner, first), dual);
        else hint("unit", dual);
      }
      for (const t of p) {
        if (t.x >= historyX) continue;
        if (
          /^(?:REFERENCIA|REF\.?\b|MES *\/ *ANO|CONTA DE|MES DE REFERENCIA|REFERENTE A)/.test(
            t.text,
          )
        ) {
          hint("month", t);
          const value = ref(t.text) ?? ref(p[p.indexOf(t) + 1]?.text ?? "");
          const v = below(t, /^(?:[A-Z]{3}|\d\d)[ /-]20\d\d(?:$| )/);
          if (value) put("month", value, t);
          else if (v) put("month", ref(v.text), v);
          else if (/^(?:[A-Z]{3}|\d\d)[ /-]20\d\d\b/.test(next))
            put("month", ref(next), near[0].parts[0]);
        }
        if (
          /TOTAL A PAGAR|VALOR (?:DA FATURA|A PAGAR|DA CONTA)|TOTAL DA CONTA/.test(
            t.text,
          )
        ) {
          hint("total", t);
          const own = t.text.match(
            /(?:TOTAL A PAGAR|VALOR (?:DA FATURA|A PAGAR|DA CONTA)|TOTAL DA CONTA)(?: EM REAIS)?\s*:?\s*(?:R\$\s*)?([\d.]+,\d\d)\b/,
          )?.[1];
          const adjacent = p[p.indexOf(t) + 1];
          const amount =
            own ?? adjacent?.text.match(/^(?:R\$\s*)?([\d.]+,\d\d)$/)?.[1];
          const v = below(t, /^(?:R\$ *)?[\d.]+,\d{2}$/);
          const following = next.match(
            /^(?:(?:[A-Z]{3}|\d\d)\/20\d\d +)?(?:\d\d\/\d\d\/20\d\d +)?R\$\s*([\d.]+,\d\d)$/,
          )?.[1];
          const raw = amount ?? v?.text.match(amounts)?.[0] ?? following;
          if (raw)
            put(
              "total",
              cents(raw),
              amount ? (own ? t : adjacent) : (v ?? near[0].parts[0]),
            );
        }
        if (/^LEITURA (ANTERIOR|ATUAL)/.test(t.text)) {
          const v = below(t, /^\d\d\/\d\d\/20\d\d$/);
          const key = t.text.startsWith("LEITURA ANTERIOR") ? "start" : "end";
          hint(key, t);
          const own = t.text.match(dates)?.[0];
          if (own) put(key, own.split("/").reverse().join("-"), t);
          else if (v) put(key, v.text.split("/").reverse().join("-"), v);
        }
      }
      if (
        /^(?:PERIODO|LEITURA ANTERIOR)/.test(s) &&
        !/EMISSAO|VENCIMENTO/.test(s)
      ) {
        const d =
          s.match(dates) ?? (s.includes("ATUAL") ? next.match(dates) : null);
        if (d && d.length >= 2) {
          put("start", d[0].split("/").reverse().join("-"), c);
          put("end", d[1].split("/").reverse().join("-"), c);
        }
      }
    }

    if (/TRIBUTOS/.test(s) && p.some((t) => t.text === "VALOR")) {
      taxColumn = p.find((t) => t.text === "VALOR");
      baseColumn = p.find(
        (t) =>
          /^BASE\b/.test(t.text) &&
          t.x < taxColumn!.x &&
          t.x > taxColumn!.x - 95,
      );
    }
    if (/QUANT|PRECO/.test(s) && p.some((t) => /^VALOR\b/.test(t.text)))
      valueColumn = p.find((t) => /^VALOR\b/.test(t.text));
    const taxLabel = p.find(
      (t) =>
        /^(?:PIS(?:\/PASEP)?|COFINS|I ?CMS)$/.test(t.text) &&
        (!taxColumn || (t.x < taxColumn.x && taxColumn.x - t.x < 125)),
    );
    if (taxLabel && taxColumn) {
      const v = p.find(
        (t) =>
          /^-?[\d.]+,\d\d$/.test(t.text) &&
          Math.abs(t.x + t.width / 2 - taxColumn!.x - taxColumn!.width / 2) <
            14,
      );
      if (v) {
        const key = taxLabel.text.startsWith("PIS")
          ? "pis"
          : taxLabel.text === "COFINS"
            ? "cofins"
            : "icms";
        const base =
          baseColumn &&
          p.find(
            (t) =>
              /^[\d.]+,\d\d$/.test(t.text) &&
              t.x > taxLabel.x &&
              t.x < v.x &&
              Math.abs(t.x - baseColumn!.x) < 12,
          );
        if (base) taxBases[key] = cents(base.text);
        taxes[key] = cents(v.text);
        source(key, v);
      }
    }
    const main = p.filter(
      (t) => t.x < historyX && (!taxColumn || t.x < taxColumn.x - 84),
    );
    let text = main.map((t) => t.text).join(" ");
    if (
      /^(?:ENERGIA|CONSUMO|CREDITO)/.test(text) &&
      !/\d/.test(text) &&
      /^(?:(?:TUSD|TE)\s+)?KWH\s+-?\d/.test(next)
    )
      text += " " + next;
    if (!text || inHistory) continue;
    text = text.replace(/(^|\s)-\s+(?=\d)/g, "$1-");
    const posted = /\b(?:HFP|FP|PONTA|UNICO|UNICA)\b/.exec(text);
    if (
      posted &&
      (/ATIVA|KWH|CONSUMO|INJETADA|INJECAO/.test(text) ||
        (rio && text.match(dates)?.length === 2)) &&
      !/NO MES|SALDO/.test(text) &&
      !/\b(?:TE|TUSD)\b/.test(text)
    ) {
      const parts =
        text
          .slice(posted.index + posted[0].length)
          .replace(dates, "")
          .match(/-?[\d]+(?:[.,]\d+)*/g) ?? [];
      if (parts.length >= 4) {
        const [old, now, factor, qty] = parts.map((n, i) =>
            i < 2 ? meterNumber(n) : n.includes(",") ? decimal(n) : Number(n),
          ),
          field = /INJETADA|INJECAO|\bINJ\b/.test(text)
            ? "injected"
            : "consumed";
        if (
          old >= 0 &&
          factor > 0 &&
          now >= old &&
          Math.abs((now - old) * factor - qty) < 0.011
        ) {
          const entries = meterValues.get(field) ?? [];
          const label =
            main.find((t) => /ENERGIA (ATIVA|INJETADA)/.test(t.text)) ??
            main.find((t) => /\bHFP\b/.test(t.text)) ??
            c;
          const last = main.at(-1)!;
          entries.push({
            qty,
            cell: { ...label, width: last.x + last.width - label.x },
          });
          meterValues.set(field, entries);
        } else
          source(
            field,
            main.find((t) => /ENERGIA (?:ATIVA|INJETADA)/.test(t.text)) ?? c,
            "ambíguo",
          );
        continue;
      }
    }
    if (
      /ENERGIA ATIVA - KWH|CONSUMO DA REDE/.test(text) &&
      !/\b(?:TE|TUSD)\b/.test(text)
    )
      hint("consumed", c);
    const descriptor = quantities.find(([, rx]) => rx.test(text));
    if (descriptor) {
      const [k, rx] = descriptor;
      const tail = text.replace(rx, "").trim();
      const m = tail.match(
        /^(?:\(KWH\)|KWH|HFP)?\s*:?\s*(-?[\d.]+(?:,\d+)?-?)\s*(?:KWH)?$/,
      );
      const second =
        /^(?:\(KWH\)|KWH|HFP)? *:?$/.test(tail) &&
        next.match(/^(-?[\d.]+(?:,\d+)?-?) *(?:KWH)?$/);
      const quantity = m?.[1] || (second && second[1]);
      if (quantity) {
        if (quantity.includes("-") && k !== "offset") {
          source(k, c, "ambíguo");
          continue;
        }
        if (
          text.startsWith("SALDO UTILIZADO NO MES") &&
          /KWH/.test(text) &&
          evidence.offset.area
        )
          continue;
        put(
          k,
          Math.abs(meterNumber(quantity.replace("-", ""))),
          m ? c : near[0].parts[0],
        );
        continue;
      }
      // Tariff quantities are billed slices, never a physical meter reading.
      if (k === "offset" && /\b(?:TE|TUSD)\b/.test(text)) {
        const q = text.match(/\bKWH\s+(-?[\d.]+(?:,\d+)?-?)\s/);
        if (q) put("offset", meterNumber(q[1].replace("-", "")), c);
      }
    }
    const k = charge(text);
    if (!k || /INCLUS[OA]|INFORMAC[AO]|SUBTOTAL/.test(text)) continue;
    const eligible =
      (k === "energy" || k === "grid") &&
      /^ENERGIA (?:(?:ATV|ATIVA) )?(?:INJ(?:ETADA)?|COMPENSADA)\b/.test(text) &&
      /\b(?:TE|TUSD)\b/.test(text) &&
      !/ESTORNO|MULTA|JUROS|CANCELAMENTO|REVERSAO/.test(text);
    if (eligible) {
      const grade = text.match(/\bGD\s*([123]|I{1,3})\b/)?.[1];
      if (grade)
        put(
          "gd",
          grade === "1" || grade === "I"
            ? "I"
            : grade === "2" || grade === "II"
              ? "II"
              : "III",
          c,
        );
    }
    const col =
      valueColumn &&
      main.find(
        (t) =>
          /^-?[\d.]+,\d\d-?$/.test(t.text) &&
          Math.abs(
            t.x + t.width / 2 - valueColumn!.x - valueColumn!.width / 2,
          ) < 11,
      );
    const tariff = text.match(
      /\bKWH\s+-?[\d.,]+-?\s+-?[\d.,]+-?\s+(-?[\d.]+,\d\d-?)(?:\s|$)/,
    )?.[1];
    const fields = text.match(amounts);
    if (eligible && valueColumn && !col && main.length > 1) continue;
    const v =
      col?.text ??
      tariff ??
      (fields?.length === 1 && !/KWH/.test(text) ? fields[0] : undefined);
    if (v) {
      const value = cents(v);
      if (/^ENERGIA CONSUMIDA FATURADA (TE|TUSD)\b/.test(text)) {
        const i = main.findIndex((t) => t.text === "KWH"),
          rate = main[i + 2];
        if (
          i < 0 ||
          priceX == null ||
          !col ||
          value <= 0 ||
          !rate ||
          Math.abs(rate.x - priceX) > 23 ||
          !/^\d{1,2},\d{2,9}$/.test(rate.text) ||
          !/^\d+(?:[.,]\d+)?$/.test(main[i + 1].text)
        )
          blocked = true;
        else {
          const entry = {
            q: meterNumber(main[i + 1].text),
            rate: rate.text.replace(",", "."),
            value,
          };
          if (
            rates.has(k) &&
            JSON.stringify(rates.get(k)) !== JSON.stringify(entry)
          )
            blocked = true;
          rates.set(k, entry);
          source("price-" + k, rate);
        }
      }
      if ((k === "energy" || k === "grid") && /\b(?:TE|TUSD)\b/.test(text)) {
        const fingerprint =
          text.split(/\bKWH\b/)[0] +
          "|" +
          meterNumber(text.match(/\bKWH\s+(-?[\d.,]+)/)?.[1] ?? "") +
          "|" +
          value;
        if (postedRows.has(fingerprint)) continue;
        postedRows.add(fingerprint);
      }
      if (
        eligible &&
        value < 0 &&
        (col || tariff) &&
        (k === "energy" || k === "grid")
      ) {
        solarCredits[k] = (solarCredits[k] ?? 0) - value;
        const end = col ?? c;
        source("credit-" + k, { ...c, width: end.x + end.width - c.x });
      }
      charges[k] = (charges[k] ?? 0) + value;
      source(k, col ?? c);
    }
  }

  for (const [field, values] of meterValues)
    for (const v of values)
      put(field as "consumed" | "injected", v.qty, v.cell);
  if (
    data.start &&
    data.end &&
    (data.start >= data.end ||
      Date.parse(data.end) - Date.parse(data.start) > 65 * 86400000)
  ) {
    delete data.start;
    delete data.end;
    evidence.start.status = evidence.end.status = "ambíguo";
  }
  if (data.end && data.month && !matchesMonth(data.month, data.end)) {
    delete data.month;
    evidence.month.status = "ambíguo";
  }
  if (
    data.offset != null &&
    data.consumed != null &&
    data.offset > data.consumed
  ) {
    delete data.offset;
    evidence.offset.status = "ambíguo";
  }
  for (const key of Object.keys(evidence) as (keyof Reading)[])
    if (evidence[key].status === "ambíguo") delete data[key];
  if (Object.keys(taxes).length) data.taxes = taxes;
  if (Object.keys(taxBases).length) data.taxBases = taxBases;
  if (
    solarCredits.energy &&
    solarCredits.grid &&
    data.offset !== 0 &&
    data.consumed !== 0
  ) {
    data.solarCredits = {
      energy: solarCredits.energy,
      grid: solarCredits.grid,
    };
    evidence.solarCredits = { status: "calculado" };
  }
  const te = rates.get("energy"),
    tu = rates.get("grid");
  if (
    !blocked &&
    te &&
    tu &&
    te.q === tu.q &&
    data.start &&
    data.end &&
    data.consumed != null &&
    data.injected != null &&
    meterValues.has("consumed") &&
    meterValues.has("injected")
  ) {
    data.prices = {
      source: "billed-taxed-v1",
      start: data.start,
      end: data.end,
      quantity: te.q,
      energy: te.rate,
      grid: tu.rate,
      energyValue: te.value,
      gridValue: tu.value,
    };
  }
  data.charges = charges;
  for (const [k, v] of Object.entries(data)) {
    const key = k as keyof Reading;
    if (!schema.shape[key].safeParse(v).success) {
      delete data[key];
      evidence[key].status = "ambíguo";
    }
  }
  if (Object.keys(charges).length) evidence.charges = { status: "lido" };
  if (Object.keys(taxes).length) evidence.taxes = { status: "lido" };
  if (!partial) {
    if (!data.cnpj || data.category !== "B1")
      throw Error("Use uma fatura residencial B1 reconhecida.");
    const strict = schema.safeParse(data);
    if (!strict.success) throw Error("Confira os dados da conta.");
    return strict.data;
  }
  if (
    !Object.keys(data).some((k) => k !== "charges") &&
    !Object.keys(charges).length
  )
    throw Error(
      "Não foi possível identificar a fatura. Baixe a segunda via digital ou preencha à mão.",
    );
  if (
    data.total != null &&
    Object.values(charges).reduce((a, v) => a + v, 0) !== data.total
  )
    evidence.pending = { status: "calculado" };
  return {
    ...readingSchema.parse(data),
    evidence,
    warning: schema.safeParse(data).success
      ? undefined
      : "Confira os dados disponíveis.",
  };
}
export function parse(
  lines: string[],
  owner: string,
  providers: Provider[] = [],
  partial = false,
) {
  return readLayout(
    [
      lines.map((str, i) => ({
        str,
        transform: [1, 0, 0, 1, 0, 1000 - i * 15],
      })),
    ],
    owner,
    providers,
    partial,
  );
}
export async function readPdf(
  file: File,
  owner: string,
  progress: (msg: string) => void,
  providers: Provider[] = [],
) {
  if (!file || file.size > 8 * 1024 * 1024)
    throw Error("Escolha um PDF de até 8 MB.");
  if (!/\.pdf$/i.test(file.name) || (await file.slice(0, 5).text()) !== "%PDF-")
    throw Error("Esse arquivo não é um PDF. Baixe a fatura digital.");
  progress("Lendo sua fatura…");
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    verbosity: 0,
    stopAtErrors: true,
  });
  const pages: Fragment[][] = [];
  const timer = setTimeout(() => {
    void task.destroy().catch(() => {});
  }, 30000);
  try {
    const doc = await task.promise;
    if (doc.numPages > 8) throw Error("pages");
    for (let n = 1; n <= doc.numPages; n++) {
      progress("Lendo página " + n + " de " + doc.numPages + "…");
      const content = await (await doc.getPage(n)).getTextContent();
      if (content.items.length > 10000) throw Error("limit");
      pages.push(content.items.filter((item) => "str" in item) as Fragment[]);
    }
  } catch (e) {
    throw Error(
      e instanceof Error && e.name === "PasswordException"
        ? "O PDF está protegido. Use uma cópia sem senha."
        : "PDF incompleto ou incompatível. Baixe novamente, com até 8 páginas.",
    );
  } finally {
    clearTimeout(timer);
    await task.destroy().catch(() => {});
  }
  progress("Conferindo os valores…");
  return readLayout(pages, owner, providers);
}
