import type { Provider } from "./national";
import { schema, type Bill, type Charge } from "./bill";
export type Fragment = { str: string; transform: number[] };
export function rows(items: Fragment[]) {
  const lines: { y: number; parts: Fragment[] }[] = [];
  for (const part of items
    .filter((x) => x.str.trim())
    .sort((a, b) => b.transform[5] - a.transform[5])) {
    const y = part.transform[5],
      last = lines.at(-1);
    if (last && Math.abs(last.y - y) < 2) last.parts.push(part);
    else lines.push({ y, parts: [part] });
  }
  return lines.map((l) =>
    l.parts
      .sort((a, b) => a.transform[4] - b.transform[4])
      .map((x) => x.str)
      .join(" ")
      .trim(),
  );
}
export const decimal = (s: string) =>
  Number(s.replace(/\./g, "").replace(",", "."));
const iso = (s: string) => s.split("/").reverse().join("-");
const br = /\d{2}\/\d{2}\/20\d\d/g;
const invalid =
  "Não encontrei todos os dados. Confira os campos com sua fatura.";
const mapping: [RegExp, Charge][] = [
  [
    /^(?:ENERGIA ATIVA (?:FORNECIDA|CONSUMIDA)|CONSUMO (?:DE ENERGIA|TE)|ENERGIA (?:TE|NAO COMPENSADA)|CREDITO TE)/,
    "energy",
  ],
  [
    /^(?:USO DA REDE|CREDITO TUSD|CONSUMO TUSD|ENERGIA (?:COMPENSADA TUSD|TUSD))/,
    "grid",
  ],
  [/^(?:TUSD )?FIO B/, "wire"],
  [/^(?:CUSTO DE )?DISPONIBILIDADE/, "minimum"],
  [/^(?:ILUMINACAO|CONTRIB.*ILUM|CIP\b|COSIP)/, "light"],
  [/^(?:ADICIONAL )?BAND(EIRA)?\b/, "flag"],
  [/^TRIBUTOS ADICIONAIS/, "tax"],
  [/^(MULTA|JUROS|OUTROS|AJUSTE|CORRECAO)/, "other"],
];
export type Draft = Partial<Bill> & { warning?: string };
export async function hashUnit(owner: string, id: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(owner + ":" + id.replace(/\D/g, "")),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function parse(
  lines: string[],
  owner: string,
  providers: Provider[] = [],
  partial = false,
): Promise<Draft> {
  const a = lines.map((l) =>
    l
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/\s+/g, " ")
      .trim(),
  );
  const all = a.join("\n");
  if (!all.trim())
    throw Error(
      "Este PDF parece digitalizado. Baixe a versão com texto selecionável.",
    );
  const rio = /ENEL (?:DISTRIBUICAO )?RIO\b|AMPLA ENERGIA E SERVICOS/.test(all);
  const light = /LIGHT (?:SESA|SERVICOS DE ELETRICIDADE|S\.?A\.?)/.test(all);
  const cnpjs = (
    all.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g) || []
  ).map((v) => v.replace(/\D/g, ""));
  const matches = providers.filter((p) => cnpjs.includes(p.cnpj));
  const cnpj =
    matches.length === 1
      ? matches[0].cnpj
      : matches.length
        ? undefined
        : rio
          ? "33050071000158"
          : light
            ? "60444437000146"
            : undefined;
  const provider = providers.find((p) => p.cnpj === cnpj);
  const other = /BAIXA RENDA|TARIFA BRANCA|TARIFA SOCIAL|DESCONTO SOCIAL/.test(
    all,
  );
  const household = /\bB1\b/.test(all) && /\bRESIDENCIAL\b/.test(all);
  if (!partial && (!cnpj || !household || other))
    throw Error("Use uma fatura residencial B1 reconhecida.");
  const profile = /RATEIO|GERACAO COMPARTILHADA/.test(all)
    ? "shared"
    : /BATERIA/.test(all)
      ? "battery"
      : undefined;
  const id = all.match(
    /(?:INSTALACAO(?: *\/ *UNID\.? CONSUMIDORA)?|UNIDADE CONSUMIDORA|CODIGO DA INSTALACAO|N[ºO° ]* DA INSTALACAO|NUMERO DA INSTALACAO|CODIGO DO IMOVEL)\s*[:#]?\s*([\d.-]{4,24})/,
  )?.[1];
  const ref =
    all.match(
      /(?:REFERENCIA|REF\.?|MES\/ANO|CONTA DE)\s*:?\s*([A-Z]{3}|\d{2})[ /-](20\d{2})/,
    ) || all.match(/\b([A-Z]{3}|\d\d)\/(20\d\d)\s+(?:(?:R\$ )?[\d,.]+|\d\d\/)/);
  const total =
    all.match(
      /(?:TOTAL A PAGAR|VALOR (?:DA FATURA|A PAGAR)|TOTAL DA CONTA|VALOR DA CONTA|TOTAL A PAGAR EM REAIS)\s*:?\s*(?:R\$\s*)?([\d.]+,\d\d)\b/,
    )?.[1] ??
    a
      .find((l) =>
        /\b(?:[A-Z]{3}|\d\d)\/20\d\d\b.*\b\d\d\/\d\d\/20\d\d/.test(l),
      )
      ?.match(/R\$\s*([\d.]+,\d\d)/)?.[1];
  const cycle =
    a
      .find((l) => /PERIODO|LEITURA/.test(l) && (l.match(br)?.length ?? 0) >= 2)
      ?.match(br) ??
    a[a.findIndex((l) => /LEITURA ANTERIOR.*ATUAL/.test(l)) + 1]?.match(br);
  const incomplete = !id || !ref || !total || !cycle || cycle.length < 2;
  if (!partial && incomplete) throw Error(invalid);
  const mm =
    Number(ref?.[1]) ||
    1 +
      [
        "JAN",
        "FEV",
        "MAR",
        "ABR",
        "MAI",
        "JUN",
        "JUL",
        "AGO",
        "SET",
        "OUT",
        "NOV",
        "DEZ",
      ].indexOf(ref?.[1] ?? "");
  const quantity = (label: string) => {
    const str = all.match(
      new RegExp(
        "^(?:" +
          label +
          ") *(?:\\(KWH\\)|KWH)? *:? *([\\d.]+(?:,\\d+)?) *(?:KWH)? *$",
        "m",
      ),
    )?.[1];
    return str ? decimal(str) : undefined;
  };
  const charges: Partial<Record<Charge, number>> = {};
  const meter = (pattern: RegExp) => {
    const row = a.find(
      (l) =>
        pattern.test(l) && /\b(?:FP|PONTA|FORA PONTA|UNICO|UNICA)\b/.test(l),
    );
    if (!row) return undefined;
    const fields = row
      .split(/\b(?:FP|PONTA|UNICO|UNICA)\b/)
      .at(-1)
      ?.match(/[\d.]+(?:,\d+)?/g);
    if (!fields || fields.length < 4) return undefined;
    const [prev, now, mult, qty] = fields.map(decimal);
    return Math.abs((now - prev) * mult - qty) < 1 ? qty : undefined;
  };
  const head = a.find((l) => /QUANT.*(?:VALOR|TOTAL)/.test(l));
  for (const line of a) {
    const tariffRow =
      /^(?:CONSUMO|ENERGIA ATIVA|ENERGIA INJ|ENERGIA COMPENSADA|ENERGIA FORNECIDA|ENERGIA ELETRICA)/.test(
        line,
      );
    const k =
      tariffRow && /\bTUSD\b/.test(line) && !/FIO B/.test(line)
        ? "grid"
        : tariffRow && /\bTE\b/.test(line)
          ? "energy"
          : mapping.find(([p]) => p.test(line))?.[1];
    if (!k || /INCLUS[OA]|INFORMAC[AO]|KWH$/.test(line)) continue;
    const values = line.match(/-?[\d.]+,\d{2}-?(?=\s|$)/g);
    const tariffValue = line.match(
      /\bKWH\s+[\d.,]+\s+[\d.,]+\s+(-?[\d.]+,\d\d-?)(?:\s|$)/,
    )?.[1];
    const field =
      tariffValue ??
      (head && /VALOR.*ICMS/.test(head) ? values?.[0] : values?.at(-1));
    if (!field) continue;
    charges[k] =
      (charges[k] ?? 0) +
      Math.round(decimal(field.replace("-", "")) * 100) *
        (field.includes("-") ? -1 : 1);
  }
  const unit = id ? await hashUnit(owner, id) : undefined;
  const rate = all.match(/^TARIFA (?:COM TRIBUTOS|FINAL).*?(\d+,\d+)/m)?.[1];
  const candidate: Draft = {
    month: ref && mm ? ref[2] + "-" + String(mm).padStart(2, "0") : undefined,
    start: cycle?.[0] ? iso(cycle[0]) : undefined,
    end: cycle?.[1] ? iso(cycle[1]) : undefined,
    unit,
    distributor:
      provider?.agency.name ?? (rio ? "Enel Rio" : light ? "Light" : undefined),
    cnpj,
    profile,
    category: other ? "other" : household ? "B1" : undefined,
    city: all.match(/^MUNICIPIO *:? *([A-Z ]{3,45})$/m)?.[1],
    total: total ? Math.round(decimal(total) * 100) : undefined,
    charges,
    consumed:
      quantity(
        "CONSUMO (?:DA REDE|MEDIDO|KWH|FATURADO DA REDE)|ENERGIA ATIVA FORNECIDA|ENERGIA ATIVA CONSUMIDA|CONSUMO",
      ) ?? meter(/(?:ENERGIA ATIVA(?! INJETADA)|CONSUMO|ATIVA KWH)/),
    offset: quantity(
      "ENERGIA (?:ATIVA )?COMPENSADA|TOTAL COMPENSADO|CONSUMO COMPENSADO",
    ),
    injected:
      quantity(
        "ENERGIA (?:ATIVA )?INJETADA|INJECAO FISICA|ENERGIA FORNECIDA A REDE",
      ) ?? meter(/INJETADA|INJECAO/),
    before: quantity("SALDO ANTERIOR|CREDITOS ANTERIORES"),
    used: quantity("CREDITOS (?:UTILIZADOS|USADOS)"),
    balance: quantity("SALDO (?:FINAL|ACUMULADO|ATUAL)|CREDITOS ACUMULADOS"),
    expiring: quantity("CREDITOS A (?:VENCER|EXPIRAR)"),
    rate: rate ? decimal(rate) : undefined,
  };
  const result = schema.safeParse(candidate);
  if (partial && (!result.success || incomplete || !cnpj))
    return {
      ...candidate,
      warning:
        "Confira os campos preenchidos e complete os que faltam. Compare cada valor com o PDF.",
    };
  if (!result.success)
    throw Error(
      result.error.issues.find((i) => i.code === "custom")?.message ?? invalid,
    );
  return result.data;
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
  progress("Abrindo o PDF…");
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    verbosity: 0,
    stopAtErrors: true,
  });
  const lines: string[] = [];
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
      lines.push(
        ...rows(content.items.filter((item) => "str" in item) as Fragment[]),
      );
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
  return parse(lines, owner, providers, true);
}
