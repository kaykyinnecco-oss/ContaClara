"use client";
import { useState, useRef, useEffect } from "react";
import {
  Volume2,
  Pause,
  Play,
  Square,
  Check,
  SunMedium,
  Bookmark,
  FileText,
  PencilLine,
} from "lucide-react";
import {
  money,
  num,
  cycle,
  labels,
  readingSchema,
  type Reading,
  type Charge,
} from "@/lib/bill";
import type { Area, Evidence } from "@/lib/reader";
import {
  coverage,
  describe,
  discount,
  taxTotal,
  type Analysis,
} from "@/lib/analysis";
import type { Provider } from "@/lib/national";

import { priceNote } from "@/lib/national";
function longDate(v: string) {
  return new Date(
    v.split("/").reverse().join("-") + "T12:00Z",
  ).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}
function Audio({ text }: { text: string }) {
  const [state, set] = useState("idle");
  useEffect(() => () => window.speechSynthesis?.cancel(), [text]);
  async function play() {
    const synth = window.speechSynthesis;
    if (!synth) {
      set("error");
      return;
    }
    if (state === "playing") {
      synth.pause();
      set("paused");
      return;
    }
    if (state === "paused") {
      synth.resume();
      set("playing");
      return;
    }
    if (synth.getVoices && !synth.getVoices().length) {
      set("waiting");
      await new Promise<void>((resolve) => {
        const done = () => {
          synth.removeEventListener("voiceschanged", done);
          resolve();
        };
        synth.addEventListener("voiceschanged", done);
        setTimeout(done, 1000);
      });
    }
    if (typeof SpeechSynthesisUtterance === "undefined") {
      set("error");
      return;
    }
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = "pt-BR";
    speech.onend = () => set("idle");
    speech.onerror = () => set("error");
    set("playing");
    try {
      synth.speak(speech);
    } catch {
      set("error");
    }
  }
  return state === "error" ? (
    <button onClick={play}>Tentar ouvir novamente</button>
  ) : (
    <div className="listen">
      <button disabled={state === "waiting"} onClick={play}>
        {state === "playing" ? (
          <>
            <Pause />
            Pausar
          </>
        ) : state === "paused" ? (
          <>
            <Play />
            Continuar
          </>
        ) : (
          <>
            <Volume2 />
            Ouvir explicação
          </>
        )}
      </button>
      {state !== "idle" && (
        <button
          onClick={() => {
            speechSynthesis.cancel();
            set("idle");
          }}
        >
          <Square />
          Parar
        </button>
      )}
    </div>
  );
}

export function Region(props: { file: File; area: Area }) {
  const marker = useRef<HTMLDivElement>(null);
  const [visible, show] = useState(false);
  useEffect(() => {
    const parent = marker.current?.closest("details");
    const update = () => show(parent?.open ?? true);
    update();
    parent?.addEventListener("toggle", update);
    return () => parent?.removeEventListener("toggle", update);
  }, []);
  return <div ref={marker}>{visible && <Excerpt {...props} />}</div>;
}
function Excerpt({ file, area }: { file: File; area: Area }) {
  const dialog = useRef<HTMLDialogElement>(null),
    [zoom, setZoom] = useState(2);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let dead = false;
    async function show() {
      const pdf = await import("pdfjs-dist");
      const task = pdf.getDocument({
        data: await file.arrayBuffer(),
        verbosity: 0,
      });
      try {
        const page = await (await task.promise).getPage(area.page);
        const el = canvas.current;
        if (!el || dead) return;
        const scale = Math.min(9, 1050 / Math.max(1, area.width));
        const viewport = page.getViewport({ scale });
        const [x, y] = viewport.convertToViewportPoint(area.x, area.y);
        const [right, upper] = viewport.convertToViewportPoint(
          area.x + area.width,
          area.y + area.height,
        );
        const pad = 12;
        const left = Math.min(x, right) - pad,
          top = Math.min(upper, y) - pad;
        el.width = Math.ceil(Math.abs(right - x)) + pad * 2;
        el.height = Math.ceil(Math.abs(upper - y) * 1.28) + pad * 2;
        await page.render({
          canvas: el,
          viewport,
          transform: [1, 0, 0, 1, -left, -top],
        }).promise;
        const ctx = el.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, el.width, pad);
          ctx.fillRect(0, el.height - pad, el.width, pad);
          ctx.fillRect(0, 0, pad - 2, el.height);
          ctx.fillRect(el.width - pad + 2, 0, pad - 2, el.height);
          ctx.strokeStyle = "#b85d00";
          ctx.lineWidth = 4;
          ctx.strokeRect(4, 4, el.width - 8, el.height - 8);
        }
      } finally {
        await task.destroy();
      }
    }
    show().catch(() => {
      if (!dead) fail(true);
    });
    return () => {
      dead = true;
    };
  }, [file, area]);
  return failed ? (
    <small>Confira o PDF original na página {area.page}.</small>
  ) : (
    <>
      <button
        className="snippet"
        type="button"
        aria-label="Ampliar trecho"
        onClick={() => {
          const el = dialog.current!.querySelector("canvas")!,
            src = canvas.current!;
          el.width = src.width;
          el.height = src.height;
          el.getContext("2d")?.drawImage(src, 0, 0);
          dialog.current?.showModal();
        }}
      >
        <canvas ref={canvas} aria-label={"Trecho da página " + area.page} />
      </button>
      <dialog ref={dialog} aria-label="Trecho ampliado">
        <button
          type="button"
          className="link"
          onClick={() => dialog.current?.close()}
        >
          Fechar
        </button>
        <label>
          Ampliação
          <input
            type="range"
            min="1"
            max="6"
            value={zoom}
            onChange={(e) => setZoom(+e.target.value)}
          />
        </label>
        <div className="pan">
          <canvas style={{ width: zoom * 100 + "%" }} />
        </div>
      </dialog>
    </>
  );
}
export const prompts = {
  total: "Qual é o valor em “Total a pagar” (R$)?",
  consumed: "Quanto de energia você usou da rede?",
  month: "Qual é o mês de referência da conta?",
  unit: "Qual é o número da instalação ou unidade consumidora?",
  start: "Qual é a data da leitura anterior?",
  end: "Qual é a data da leitura atual?",
  cnpj: "Qual é a distribuidora?",
  category: "Qual é a classificação da conta?",
  injected: "Quanta energia foi enviada à rede (kWh)?",
};
type Field = keyof typeof prompts;
const required: Field[] = [
  "total",
  "month",
  "unit",
  "cnpj",
  "consumed",
  "start",
  "end",
  "category",
];
type Props = {
  data: Analysis;
  owner: string;
  catalog: Provider[];
  file?: File;
  evidence: Evidence;
  busy: boolean;
  saved: boolean;
  exists: boolean;
  edit: () => void;
  run: (b: Reading, save?: boolean, replace?: boolean) => Promise<boolean>;
};
function Question({
  field,
  b,
  owner,
  apply,
  area,
  file,
  catalog,
  busy,
}: {
  field: Field;
  b: Reading;
  apply: (b: Reading) => Promise<boolean>;
  area?: Area;
} & Pick<Props, "owner" | "file" | "catalog" | "busy">) {
  const [error, set] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = String(new FormData(e.currentTarget).get(field) || "").trim();
    const raw = { ...b };
    set("");
    if (field === "unit")
      raw.unit = await (await import("@/lib/reader")).hashUnit(owner, v);
    else if (field === "cnpj") {
      raw.cnpj = v;
      raw.distributor = catalog.find((p) => p.cnpj === v)?.agency.name;
    } else if (
      field === "month" ||
      field === "start" ||
      field === "end" ||
      field === "category"
    )
      Object.assign(raw, { [field]: v });
    else {
      const value = Number(v.replace(",", "."));
      if (
        !/^\d+(?:[,.]\d+)?$/.test(v) ||
        (field === "total" &&
          Math.abs(value * 100 - Math.round(value * 100)) > 1e-6)
      ) {
        set("Digite o valor sem o ponto de milhar.");
        return;
      }
      raw[field] = field === "total" ? Math.round(value * 100) : value;
    }
    const parsed = readingSchema.safeParse(raw);
    if (!parsed.success) {
      set(
        parsed.error.issues.find((i) => i.code === "custom")?.message ||
          "Confira o valor na conta.",
      );
      return;
    }
    await apply(parsed.data);
  }
  return (
    <form onSubmit={submit} className="stack question" key={field}>
      <label>
        {prompts[field]}
        {field === "cnpj" ? (
          <select name={field} required defaultValue="">
            <option value="">Escolha na lista</option>
            {catalog.map((p) => (
              <option key={p.cnpj} value={p.cnpj}>
                {p.agency.name} · {p.agency.uf.join("/")}
              </option>
            ))}
          </select>
        ) : field === "category" ? (
          <select name={field} required defaultValue="">
            <option value="">Veja a classificação no topo da fatura</option>
            <option value="B1">B1 residencial convencional</option>
            <option value="other">Outra classe ou tarifa</option>
          </select>
        ) : (
          <span className={field === "consumed" ? "unitField" : undefined}>
            <input
              name={field}
              required
              type={
                field === "month"
                  ? "month"
                  : field === "start" || field === "end"
                    ? "date"
                    : "text"
              }
              inputMode={field === "unit" ? "numeric" : "decimal"}
              pattern={field === "unit" ? "[0-9]{4,24}" : undefined}
            />
            {field === "consumed" && <b>kWh</b>}
          </span>
        )}
      </label>
      {file && area && (
        <details>
          <summary>Ver no PDF</summary>
          <Region file={file} area={area} />
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="btn" disabled={busy}>
        Atualizar resumo
      </button>
    </form>
  );
}
const readings = {
  consumed: "Consumo da rede",
  offset: "Energia compensada",
  injected: "Energia enviada à rede",
  before: "Saldo anterior",
  used: "Créditos anteriores usados",
  balance: "Saldo atualizado",
  expiring: "Créditos a vencer",
  generation: "Geração das placas",
};
const sources: Record<string, string> = {
  cnpj: "Distribuidora",
  month: "Mês de referência",
  unit: "Instalação",
  category: "Classe",
  total: "Total a pagar",
  start: "Leitura anterior",
  end: "Leitura atual",
  gd: "Geração distribuída",
  "credit-energy": "Desconto de energia (TE)",
  "credit-grid": "Desconto da rede (TUSD)",
  ...readings,
  ...labels,
  pis: "PIS",
  cofins: "Cofins",
  icms: "ICMS",
};
function measurements(b: Reading) {
  return Object.entries(readings).map(([k, label]) => {
    const v = b[k as keyof typeof readings];
    return v == null ? null : (
      <p className="pair" key={k}>
        {label}
        <b>{num(v)} kWh</b>
      </p>
    );
  });
}
function Charges({ bill: b }: { bill: Reading }) {
  return (
    <>
      {Object.entries(b.charges ?? {}).map(([k, v]) => (
        <p className="pair" key={k}>
          {labels[k as Charge]}
          <b>{money(v)}</b>
        </p>
      ))}
      {b.taxes && Object.keys(b.taxes).length > 0 && (
        <>
          <h3>Tributos</h3>
          <p className="pair">
            Já incluídos no total
            {taxTotal(b) != null && <b>{money(taxTotal(b)!)}</b>}
          </p>
          {Object.entries(b.taxes).map(([k, v]) => (
            <p className="pair" key={k}>
              {k.toUpperCase()}
              <b>{money(v)}</b>
            </p>
          ))}
        </>
      )}
    </>
  );
}
function Numbers({ data: a }: { data: Analysis }) {
  const s = a.savings;
  if (!s) return null;
  return (
    <div className="stack physical">
      <p className="pair">
        Uso direto das placas<b>{num(s.direct)} kWh</b>
      </p>
      <p className="pair">
        Consumo total estimado<b>{num(s.consumed)} kWh</b>
      </p>
      {s.saved != null ? (
        <div className="printEstimate">
          <div className="saved">
            Economia estimada no mês
            <strong>
              {money(s.saved)} · {num(s.percent!)}%
            </strong>
          </div>
          {a.memory?.method === "invoice-v1" && (
            <>
              <p className="pair">
                Desconto na fatura<b>{money(discount(a.bill)!)}</b>
              </p>
              <p className="pair">
                Economia estimada pelo uso direto das placas
                <b>{money(a.memory.directValue!)}</b>
              </p>
            </>
          )}
          <p>
            Sem as placas, sua conta seria de cerca de{" "}
            <b>{money(s.without!)}</b>.
          </p>
          {a.memory?.method === "invoice-v1" && <p>{priceNote}</p>}
        </div>
      ) : (
        <p>
          {a.memory?.reason ??
            "Os dados da conta ainda não permitem estimar a economia em reais."}
        </p>
      )}
    </div>
  );
}
export default function Answer(props: Props) {
  const { data: a, run, edit, busy, saved, exists, file, evidence } = props;
  const b = a.bill,
    c = coverage(b),
    copy = describe(a);
  const [mode, modeSet] = useState<"idle" | "save" | "estimate">("idle"),
    [error, setError] = useState("");
  const [profile, setProfile] = useState(b.profile);
  const [remember, rememberSet] = useState(!!b.rememberProfile);
  const [lookup, find] = useState<string>();
  const [skip, dismiss] = useState(false);
  const needs = required.find(
    (k) => b[k] == null && !(k === "cnpj" && b.distributor && exists),
  );
  const missing =
    mode === "save"
      ? needs
      : mode === "estimate"
        ? (["consumed", "start", "end", "injected"] as Field[]).find(
            (k) => b[k] == null,
          )
        : b.total == null
          ? "total"
          : undefined;
  function question(field: Field) {
    return (
      <Question
        {...props}
        key={field}
        b={b}
        field={field}
        area={evidence[field]?.area}
        apply={async (value) => {
          const ok = await run(value);
          if (ok) {
            find(undefined);
            if (mode === "save" && required.every((k) => value[k] != null))
              modeSet("idle");
          }
          return ok;
        }}
      />
    );
  }
  async function calculate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("kwh") ?? "");
    const n = Number(value.replace(",", "."));
    if (
      !/^\d+(?:[,.]\d+)?$/.test(value) ||
      n < (b.injected ?? 0) ||
      n > 100000
    ) {
      setError(
        "Confira as datas e o valor. A geração deve cobrir a energia enviada à rede.",
      );
      return;
    }
    if (
      await run({ ...b, profile, rememberProfile: remember, generation: n })
    ) {
      setError("");
      modeSet("idle");
    }
  }
  const unavailable =
    profile === "battery"
      ? "Com bateria, a economia depende também das cargas, descargas e perdas."
      : profile === "shared"
        ? "Com divisão de créditos, é preciso conferir o que foi destinado a cada imóvel."
        : undefined;
  const period = b.start && b.end ? cycle(b.start, b.end) : undefined;
  const credit = discount(b);
  const detailValues = (
    <>
      {credit != null && b.solarCredits && (
        <>
          <p className="pair">
            Desconto na energia<b>{money(b.solarCredits.energy)}</b>
          </p>
          <p className="pair">
            Desconto no uso da rede<b>{money(b.solarCredits.grid)}</b>
          </p>
          <p className="pair">
            <strong>Créditos aplicados</strong>
            <b>{money(credit)}</b>
          </p>
          <small>Esse desconto já está incluído no valor da sua conta.</small>
        </>
      )}
      {c && (
        <>
          <div className="coverage" aria-hidden="true">
            <div style={{ transform: "scaleX(" + c.percent / 100 + ")" }} />
          </div>
          <p className="pair">
            Consumo da rede coberto<b>{num(c.percent)}%</b>
          </p>
          <small>
            {num(b.offset!)} kWh compensados de {num(b.consumed!)} kWh da rede.
            Restaram {num(c.rest)} kWh sem compensação.
          </small>
        </>
      )}
      {b.gd && b.gd !== "unknown" && (
        <p className="pair">
          Geração distribuída<b>GD {b.gd}</b>
        </p>
      )}
      {b.injected != null && (
        <p className="pair">
          Energia enviada à rede<b>{num(b.injected)} kWh</b>
        </p>
      )}
    </>
  );
  const detailSources = [
    "total",
    "consumed",
    "offset",
    "credit-energy",
    "credit-grid",
    "injected",
    "gd",
  ].filter((k) => evidence[k]?.area);
  return (
    <div className="reading stack">
      <section className="amount">
        <span>{copy.title || "Sua conta de luz"}</span>
        {b.total != null ? (
          <>
            <h1>Quanto veio</h1>
            <strong>{money(b.total)}</strong>
          </>
        ) : (
          <h1>Resumo da fatura</h1>
        )}
        {period && (
          <small>
            {period.from} a {period.through} · {period.days} dias
          </small>
        )}
      </section>
      {b.total == null && !skip && mode === "idle" && (
        <section className="card stack paperOnlyScreen">
          <p>Não consegui ler o total.</p>
          {question("total")}
          <button className="link" onClick={() => dismiss(true)}>
            Continuar sem informar
          </button>
        </section>
      )}
      {copy.summary && (
        <section className="card answer monthly">
          <h2>Resumo do mês</h2>
          <p>
            {(credit != null && c && c.rest > 0
              ? copy.summary.split(" Dos ")[0]
              : copy.summary
            )
              .split(/(R\$ [\d.,]+\d|[\d.,]+ kWh)/g)
              .map((part, i) =>
                i % 2 ? (
                  <strong key={i}>{part.replaceAll(" ", "\u00a0")}</strong>
                ) : (
                  part
                ),
              )}
          </p>
          {(c || credit != null || b.injected != null) && (
            <details className="paperOnlyScreen">
              <summary>
                {credit != null
                  ? "De onde vêm os " + money(credit) + " de desconto?"
                  : "Como chegamos a esse valor?"}
              </summary>
              {detailValues}
              {file && detailSources.length > 0 && (
                <details className="sourceList">
                  <summary>Ver os valores na minha fatura</summary>
                  {detailSources.map((key) => {
                    const region = evidence[key].area!;
                    return (
                      <details key={key}>
                        <summary>
                          {sources[key]} · pág. {region.page}
                        </summary>
                        <b>
                          {key === "total"
                            ? money(b.total!)
                            : key === "gd"
                              ? "GD " + b.gd
                              : key.startsWith("credit-") && b.solarCredits
                                ? money(
                                    key === "credit-grid"
                                      ? b.solarCredits.grid
                                      : b.solarCredits.energy,
                                  )
                                : ["consumed", "offset", "injected"].includes(
                                      key,
                                    ) && Reflect.get(b, key) != null
                                  ? num(Reflect.get(b, key)) + " kWh"
                                  : ""}
                        </b>
                        <Region file={file} area={region} />
                      </details>
                    );
                  })}
                </details>
              )}
            </details>
          )}
        </section>
      )}
      {b.total != null &&
        b.consumed == null &&
        (b.offset != null || evidence.consumed?.status === "ambíguo") &&
        !skip &&
        mode === "idle" && (
          <section className="card stack paperOnlyScreen">
            {evidence.consumed?.status === "ambíguo" && (
              <p>
                Encontrei leituras diferentes. Confira o consumo na tabela do
                medidor.
              </p>
            )}
            {question("consumed")}
            <button className="link" onClick={() => dismiss(true)}>
              Não sei agora
            </button>
          </section>
        )}
      {copy.why && (
        <section className="card answer">
          <h2>
            {b.total != null && b.total > 0
              ? "Por que ainda paguei?"
              : "Cobranças identificadas"}
          </h2>
          {credit != null &&
          c &&
          c.rest > 0 &&
          b.total != null &&
          b.charges?.light != null &&
          !Object.entries(b.charges).some(
            ([k, v]) => v && !["energy", "grid", "light"].includes(k),
          ) ? (
            <>
              <p>
                Dos {num(b.consumed!)} kWh que você usou da rede, os créditos
                cobriram {num(b.offset!)}. Restaram {num(c.rest)} kWh sem
                cobertura.
              </p>
              <p className="pair">
                Energia após os descontos<b>{money(b.charges.energy!)}</b>
              </p>
              <p className="pair">
                Uso da rede após os descontos<b>{money(b.charges.grid!)}</b>
              </p>
              <p className="pair">
                Iluminação pública<b>{money(b.charges.light)}</b>
              </p>
              <p className="pair">
                Total<b>{money(b.total)}</b>
              </p>
              {taxTotal(b) != null && (
                <small>
                  Os {money(taxTotal(b)!)} de impostos já estão incluídos.
                </small>
              )}
            </>
          ) : (
            <p>{copy.why}</p>
          )}
        </section>
      )}
      {copy.comparison && (
        <section className="card answer">
          <h2>O que mudou desde o mês passado?</h2>
          <p>{copy.comparison.replaceAll("R$ ", "R$\u00a0")}</p>
        </section>
      )}
      <Audio text={copy.text} />
      <section className="card stack projection paperOnlyScreen">
        {a.savings && <Numbers data={a} />}
        {mode !== "estimate" && b.profile && b.profile !== "local" && (
          <p>{unavailable}</p>
        )}
        {mode !== "estimate" ? (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              modeSet("estimate");
              setProfile(b.profile);
              setError("");
            }}
          >
            <SunMedium />
            {a.savings ? "Rever geração" : "Estimar economia total"}
          </button>
        ) : (
          <>
            <h2>Estimar economia total</h2>
            <p>
              {credit != null
                ? "A conta mostra o desconto pelos créditos. "
                : ""}
              Para incluir a energia das placas que você usou direto em casa,
              precisamos saber quanto elas geraram nesse período.
            </p>
            {missing && (b.profile === "shared" || b.profile === "battery") ? (
              <p>
                {unavailable} Você pode alterar o tipo de instalação em Corrigir
                dados.
              </p>
            ) : missing ? (
              <>
                {missing === "injected" && (
                  <p>
                    A geração das placas sozinha não indica quanto você usou em
                    casa. Procure “energia injetada” nas medições da conta.
                  </p>
                )}
                {question(missing)}
              </>
            ) : (
              <>
                {(!b.profile || b.profile !== "local") && (
                  <fieldset className="profiles">
                    <legend>Como você usa a energia das placas?</legend>
                    {(["local", "battery", "shared"] as const).map((v, i) => (
                      <label key={v}>
                        <input
                          type="radio"
                          name="profile"
                          checked={profile === v}
                          onChange={() => setProfile(v)}
                        />
                        {
                          [
                            "Só este imóvel, sem bateria",
                            "Tenho bateria",
                            "Divido créditos com outro imóvel",
                          ][i]
                        }
                      </label>
                    ))}
                    <button className="link" onClick={() => modeSet("idle")}>
                      Não sei agora
                    </button>
                  </fieldset>
                )}
                {profile && !b.profile && b.unit && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => rememberSet(e.target.checked)}
                    />
                    Lembrar esta escolha ao salvar o resumo deste imóvel
                  </label>
                )}
                {unavailable ? (
                  <>
                    <p>{unavailable}</p>
                    <button
                      className="secondary"
                      onClick={async () => {
                        if (
                          await run({
                            ...b,
                            profile,
                            rememberProfile: remember,
                            generation: undefined,
                          })
                        )
                          modeSet("idle");
                      }}
                    >
                      Usar este perfil
                    </button>
                  </>
                ) : profile === "local" ? (
                  <form className="stack" onSubmit={calculate}>
                    <label>
                      Quanto suas placas geraram de {longDate(period!.from)} a{" "}
                      {longDate(period!.through)}?
                      <small>
                        Abra o aplicativo das suas placas. Procure Geração ou
                        Produção. Selecione essas datas e digite o total em kWh.
                      </small>
                      <input
                        name="kwh"
                        required
                        inputMode="decimal"
                        defaultValue={
                          b.generation == null
                            ? ""
                            : String(b.generation).replace(".", ",")
                        }
                        placeholder="Geração em kWh"
                      />
                    </label>
                    <details>
                      <summary>Onde encontro esse número?</summary>
                      <p>
                        No histórico do inversor, escolha o período
                        personalizado e veja a produção acumulada em kWh.
                      </p>
                    </details>
                    {b.generation != null && (
                      <button
                        type="button"
                        className="link"
                        onClick={async () => {
                          if (await run({ ...b, generation: undefined }))
                            modeSet("idle");
                        }}
                      >
                        Apagar geração
                      </button>
                    )}
                    {error && <p role="alert">{error}</p>}
                    <button className="btn" disabled={busy}>
                      Calcular economia
                    </button>
                  </form>
                ) : null}
              </>
            )}
            <button className="link" onClick={() => modeSet("idle")}>
              Ver depois
            </button>
          </>
        )}
      </section>
      <div className="card stack paperOnlyScreen">
        {evidence.month?.status === "ambíguo" && !b.month && (
          <p>Confira o mês de referência antes de comparar ou salvar.</p>
        )}
        {mode === "save" ? (
          <>
            {missing ? (
              <>{question(missing)}</>
            ) : (
              <>
                <p>
                  {exists
                    ? "Já existe um resumo deste imóvel neste mês. Substituir o resumo salvo?"
                    : "Salvar este resumo no histórico deste imóvel?"}
                </p>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={async () => {
                    if (await run(b, true, exists)) modeSet("idle");
                  }}
                >
                  {exists ? "Substituir resumo" : "Confirmar e salvar"}
                </button>
              </>
            )}
            <button className="link" onClick={() => modeSet("idle")}>
              Cancelar
            </button>
          </>
        ) : saved ? (
          <p className="saved">
            <Check /> Resumo salvo no histórico
          </p>
        ) : (
          <button
            disabled={busy}
            className="btn"
            onClick={() => {
              if (needs || exists) modeSet("save");
              else void run(b, true);
            }}
          >
            <Bookmark />
            Salvar no histórico
          </button>
        )}
        <button disabled={busy} className="link" onClick={edit}>
          <PencilLine />
          Corrigir dados
        </button>
      </div>
      <div className="card detailList paperOnlyScreen">
        <details>
          <summary>Energia e créditos</summary>
          {measurements(b)}
          <small>
            A energia enviada à rede é a injeção. Só a energia compensada abate
            o consumo deste período.
          </small>
        </details>
        <details>
          <summary>Cobranças e impostos</summary>
          <Charges bill={b} />
          <small>
            A tarifa de uso da rede inclui a distribuição. Impostos já incluídos
            não são somados novamente.
          </small>
        </details>
        {a.savings && (
          <details>
            <summary>Ver o cálculo</summary>
            <p>
              Da geração das placas, descontamos o que foi para a rede. Somamos
              o restante ao consumo da rede.
            </p>
            {a.memory?.steps.map((v, i) => (
              <small key={i}>{v}</small>
            ))}
          </details>
        )}
        {saved && !file && !b.prices && (
          <p className="reread">
            Para conferir os lançamentos originais, toque em “Escolher outra
            fatura” e abra o PDF deste mês novamente.
          </p>
        )}
        {file && (
          <details>
            <summary>
              <FileText />
              Conferir no PDF
            </summary>
            <small>
              Toque nos campos destacados para ver onde aparecem na fatura.
            </small>
            {Object.entries(sources).map(([k, label]) => {
              const origin = evidence[k];
              if (
                !origin?.area &&
                (!origin || origin.status === "ausente") &&
                !(k in prompts)
              )
                return null;
              return (
                <div key={k}>
                  <div className="pair">
                    {origin?.area ? (
                      <button
                        className="link"
                        aria-expanded={lookup === k}
                        onClick={() => find(lookup === k ? undefined : k)}
                      >
                        {label}
                      </button>
                    ) : (
                      <span>{label}</span>
                    )}
                    <small>{origin?.status ?? "ausente"}</small>
                  </div>
                  {lookup === k && origin?.area && (
                    <Region file={file} area={origin.area} />
                  )}
                </div>
              );
            })}
          </details>
        )}
      </div>
      <aside className="print">
        {b.profile && b.profile !== "local" && <p>{unavailable}</p>}
        <h2>Relatório mensal</h2>
        {detailValues}
        <Charges bill={b} />
        {measurements({ ...b, injected: undefined })}
        <Numbers data={a} />
        {a.savings && a.memory?.steps.map((v, i) => <small key={i}>{v}</small>)}
      </aside>
    </div>
  );
}
