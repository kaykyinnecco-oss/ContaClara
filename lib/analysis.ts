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
export function describe(a: Analysis) {
  const b = a.bill,
    c = coverage(b);
  const title = [b.distributor, b.month && titleMonth(b.month)]
    .filter(Boolean)
    .join(" · ");
  const total = b.total == null ? "" : "Fatura de " + money(b.total) + ".";
  const usage = [
    b.consumed != null ? "Consumo da rede de " + num(b.consumed) + " kWh." : "",
    b.offset != null ? "Energia compensada de " + num(b.offset) + " kWh." : "",
    c
      ? num(c.rest) +
        " kWh sem compensação. Cobertura de " +
        num(c.percent) +
        "% da rede."
      : "",
    b.injected != null
      ? "Energia enviada à rede de " + num(b.injected) + " kWh."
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
        ? " Economia estimada de " +
          money(savings.saved) +
          " (" +
          num(savings.percent!) +
          "%) sobre a conta sem solar de " +
          money(savings.without!) +
          "."
        : " " +
          (a.memory?.reason ??
            "Os dados da conta ainda não permitem estimar a economia em reais."))
    : b.profile === "battery" || b.profile === "shared"
      ? (a.memory?.reason ?? "")
      : "";
  return {
    title,
    usage,
    why: why.join(" "),
    comparison,
    text: [title, total, usage, why.join(" "), comparison, estimate]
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
