import {
  type Bill,
  type Reading,
  type Summary,
  labels,
  num,
  money,
  titleMonth,
  type Charge,
  readingSchema,
} from "./bill";

export function reconcile(input: Reading): Reading {
  const b = readingSchema.parse(input);
  const { pending: ignored, ...charges } = b.charges ?? {};
  void ignored;
  if (b.total != null) {
    const sum = Object.values(charges).reduce((a, c) => a + c, 0);
    if (sum !== b.total || !Object.keys(charges).length)
      Object.assign(charges, { pending: b.total - sum });
  }
  return readingSchema.parse({ ...b, charges });
}
export function coverage(b: Reading) {
  if (
    b.offset == null ||
    b.consumed == null ||
    b.consumed <= 0 ||
    b.offset > b.consumed
  )
    return;
  return {
    percent: (100 * b.offset) / b.consumed,
    rest: Math.round((b.consumed - b.offset) * 1e6) / 1e6,
  };
}
export function physical(b: Reading) {
  if (
    b.profile !== "local" ||
    !b.start ||
    !b.end ||
    b.consumed == null ||
    b.injected == null ||
    b.generation == null ||
    b.generation < b.injected
  )
    return;
  const direct = b.generation - b.injected;
  return { direct, consumed: b.consumed + direct };
}
export type Analysis = {
  bill: Reading;
  diff: number | null;
  previous?: string;
  comparison?: string;
  savings: Summary["savings"];
  memory?: Summary["memory"];
};
export function presented(b: Reading, s?: Summary): Analysis {
  const valid = b.profile === "local";
  return {
    bill: b,
    diff: s?.diff ?? null,
    previous: s?.previous,
    comparison: s?.diff != null ? s.text : undefined,
    memory: s?.memory,
    savings: valid ? (s?.savings ?? physical(b) ?? null) : null,
  };
}
export function discount(b: Reading) {
  if (
    !b.solarCredits ||
    b.offset === 0 ||
    b.consumed === 0 ||
    b.charges?.energy == null ||
    b.charges.grid == null
  )
    return;
  return b.solarCredits.energy + b.solarCredits.grid;
}
export function taxTotal(b: Reading) {
  const t = b.taxes;
  if (t && t.icms != null && t.pis != null && t.cofins != null)
    return t.icms + t.pis + t.cofins;
}
function network(b: Reading) {
  const c = coverage(b);
  const lines: string[] = [];
  if (b.consumed === 0)
    lines.push(
      "O consumo medido da rede foi de 0 kWh. Outras cobranças podem permanecer.",
    );
  else if (c && b.offset === 0)
    lines.push(
      "Você usou " +
        num(b.consumed!) +
        " kWh da rede. A fatura registra 0 kWh de compensação neste mês.",
    );
  else if (c && c.rest === 0)
    lines.push(
      "Os créditos cobriram todos os " +
        num(b.consumed!) +
        " kWh que você usou da rede. Outras cobranças podem permanecer.",
    );
  else if (c)
    lines.push(
      "Neste mês, sua casa usou " +
        num(b.consumed!) +
        " kWh da rede. Seus créditos solares cobriram " +
        num(b.offset!) +
        " kWh. Os outros " +
        num(c.rest) +
        " kWh foram cobrados.",
    );
  else if (b.consumed != null)
    lines.push(
      "Você usou " +
        num(b.consumed) +
        " kWh da rede." +
        (b.injected != null ? " A fatura não discrimina a compensação." : ""),
    );
  else if (b.offset != null)
    lines.push(
      "A fatura registra " +
        num(b.offset) +
        " kWh de compensação. Falta o consumo da rede para calcular a cobertura.",
    );
  else if (b.injected != null)
    lines.push(
      "A fatura registra envio de energia à rede, mas não informa quanto foi compensado.",
    );
  return lines.join(" ");
}
export function describe(a: Analysis) {
  const b = a.bill,
    c = coverage(b);
  const title = [b.distributor, b.month && titleMonth(b.month)]
    .filter(Boolean)
    .join(" · ");
  const total = b.total == null ? "" : "Fatura de " + money(b.total) + ".";
  const saved = discount(b);
  const headline =
    saved == null
      ? ""
      : "Sua conta ficou " +
        money(saved) +
        " mais barata com os créditos solares.";
  const usage = network(b);
  const percent = c ? num(Math.round(c.percent * 10) / 10) + "%" : "";
  const origin =
    c &&
    b.profile !== "shared" &&
    b.used != null &&
    b.used > 0 &&
    b.injected != null &&
    b.injected > 0 &&
    (b.before == null || b.before >= b.used) &&
    Math.abs(b.used + b.injected - b.offset!) < 1e-6
      ? "Dos " +
        num(b.offset!) +
        " kWh que você usou em créditos, " +
        num(b.injected) +
        " kWh vieram da energia enviada à rede neste mês e " +
        num(b.used) +
        " kWh vieram de créditos que você já tinha."
      : "";
  const summary = [headline, usage, origin].filter(Boolean).join(" ");
  const shareDetails = [
    c ? percent + " da energia da rede compensada." : "",
    !origin && b.injected != null
      ? "Energia enviada à rede de " + num(b.injected) + " kWh."
      : "",
    taxTotal(b) != null
      ? "Tributos já incluídos no total de " + money(taxTotal(b)!) + "."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const known = (Object.entries(b.charges ?? {}) as [Charge, number][]).filter(
    ([k, v]) => k !== "pending" && v !== 0,
  );
  const parts = known.map(
    ([k, v]) =>
      money(v) +
      (k === "grid"
        ? " pelo uso da rede"
        : k === "energy"
          ? " de energia"
          : " de " + (k === "wire" ? labels[k] : labels[k].toLowerCase())),
  );
  const why = parts.length
    ? ["A conta inclui " + new Intl.ListFormat("pt-BR").format(parts) + "."]
    : [];
  const simple =
    c &&
    c.rest > 0 &&
    saved != null &&
    b.charges?.light &&
    b.charges.grid &&
    b.charges.energy &&
    !Object.entries(b.charges).some(
      ([k, v]) => v && !["energy", "grid", "light"].includes(k),
    );
  const intro =
    simple &&
    b.charges!.grid! >
      Math.round(
        ((b.charges!.grid! + b.solarCredits!.grid) * c.rest) / b.consumed!,
      )
      ? "Além dos " +
        num(c.rest) +
        " kWh que os créditos não cobriram, ficou uma parte do custo de uso da rede e a iluminação pública."
      : "";
  if (intro) why.unshift(intro);
  const rest = b.charges?.pending;
  if (rest && known.length)
    why.push(
      rest > 0
        ? "A conta tem mais " + money(rest) + " sem detalhamento."
        : "Há uma diferença de " + money(rest) + " sem detalhamento.",
    );
  const comparison =
    a.diff == null || !a.previous
      ? ""
      : (a.diff === 0
          ? "Mesmo valor"
          : money(Math.abs(a.diff)) + (a.diff > 0 ? " a mais" : " a menos")) +
        " que em " +
        titleMonth(a.previous).toLowerCase() +
        ". " +
        a.comparison;
  const savings = a.savings;
  const estimate = savings
    ? "Uso direto de " +
      num(savings.direct) +
      " kWh. Consumo total estimado de " +
      num(savings.consumed) +
      " kWh." +
      (savings.saved != null
        ? " Economia estimada no mês de " +
          money(savings.saved) +
          " (" +
          num(savings.percent!) +
          "%) sobre a conta sem solar de " +
          money(savings.without!) +
          "." +
          (a.memory?.method === "invoice-v1"
            ? " O uso direto representa " +
              money(a.memory.directValue!) +
              " dessa economia. Usamos o preço desta conta e mantivemos a iluminação pública. O valor real pode variar."
            : "")
        : " " +
          (a.memory?.reason ??
            "Os dados da conta ainda não permitem estimar a economia em reais."))
    : b.profile === "battery" || b.profile === "shared"
      ? (a.memory?.reason ?? "")
      : "";
  return {
    title,
    headline,
    usage,
    origin,
    percent,
    intro,
    estimate,
    summary,
    why: why.join(" "),
    comparison,
    text: [
      title,
      total,
      summary,
      why.join(" "),
      shareDetails,
      comparison,
      estimate,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
export function reuseProfile(b: Reading, history: Bill[]) {
  if (b.profile || !b.unit || !b.cnpj) return b;
  const previous = history.find((x) => x.unit === b.unit && x.cnpj === b.cnpj);
  return previous?.rememberProfile && previous.profile
    ? { ...b, profile: previous.profile, rememberProfile: true }
    : b;
}
