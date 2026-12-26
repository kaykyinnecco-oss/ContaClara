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
  date,
  labels,
  readingSchema,
  type Reading,
  type Charge,
} from "@/lib/bill";
import type { Area, Evidence } from "@/lib/reader";
import { coverage, describe, type Analysis } from "@/lib/analysis";
import type { Provider } from "@/lib/national";

function Audio({ text }: { text: string }) {
  const [state, set] = useState("idle");
  useEffect(() => () => window.speechSynthesis?.cancel(), [text]);
  function play() {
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
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = "pt-BR";
    speech.onend = () => set("idle");
    speech.onerror = () => set("error");
    set("playing");
    synth.speak(speech);
  }
  return state === "error" ? (
    <small>Leitura em voz alta indisponível neste dispositivo.</small>
  ) : (
    <div className="listen">
      <button onClick={play}>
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

export function Region({ file, area }: { file: File; area: Area }) {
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
        const viewport = page.getViewport({ scale: 4 });
        const [x, y] = viewport.convertToViewportPoint(area.x, area.y);
        el.width = Math.min(1120, viewport.width);
        el.height = 340;
        const left = Math.max(0, Math.min(viewport.width - el.width, x - 220)),
          top = Math.max(0, y - 116);
        await page.render({
          canvas: el,
          viewport,
          transform: [1, 0, 0, 1, -left, -top],
        }).promise;
        const ctx = el.getContext("2d");
        if (ctx) {
          ctx.strokeStyle = "#b85d00";
          ctx.lineWidth = 4;
          ctx.strokeRect(
            x - left - 8,
            y - top - area.height * 4 - 6,
            area.width * 4 + 16,
            area.height * 4 + 18,
          );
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
    <canvas ref={canvas} aria-label={"Trecho da página " + area.page} />
  );
}
export const prompts = {
  total: "Qual é o valor em “Total a pagar” (R$)?",
  consumed: "Quanto veio da rede antes dos créditos (kWh)?",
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
          <h3>Impostos já incluídos</h3>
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
          <p className="pair">
            Conta estimada sem solar<b>{money(s.without!)}</b>
          </p>
          <div className="saved">
            Economia estimada
            <strong>
              {money(s.saved)} · {num(s.percent!)}%
            </strong>
          </div>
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
  const incomplete = b.offset == null && b.injected == null;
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
        {b.start && b.end && (
          <small>
            {date(b.start)} a {date(b.end)}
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
      {(b.consumed != null || b.offset != null || b.injected != null) && (
        <section className="card answer">
          <h2>
            {b.offset == null ? "Energia da rede" : "Quanto o solar abateu"}
          </h2>
          {c ? (
            <>
              <p>
                <b>
                  {num(b.offset!)} de {num(b.consumed!)} kWh
                </b>{" "}
                compensados
              </p>
              <div className="coverage" aria-hidden="true">
                <div style={{ transform: "scaleX(" + c.percent / 100 + ")" }} />
              </div>
              <p>
                {num(c.rest)} kWh sem compensação · {num(c.percent)}% da rede
                compensada.
              </p>
            </>
          ) : (
            <p>{copy.usage}</p>
          )}
          {b.offset == null && (
            <small>
              {incomplete
                ? "Não encontrei a energia compensada nem a enviada à rede nesta fatura."
                : "A energia enviada à rede pode ser diferente da energia compensada. Não foi possível identificar a compensação."}
            </small>
          )}
        </section>
      )}
      {copy.why && (
        <section className="card answer">
          <h2>
            {b.total != null && b.total > 0
              ? "Por que ainda paguei?"
              : "Cobranças identificadas"}
          </h2>
          <p>{copy.why.replaceAll("R$ ", "R$\u00a0")}</p>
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
            {a.savings ? "Rever geração" : "Quanto eu economizei?"}
          </button>
        ) : (
          <>
            <h2>Quanto eu economizei?</h2>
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
                  <label>
                    Como você usa a energia solar?
                    <select
                      name="profile"
                      value={profile ?? ""}
                      onChange={(e) =>
                        setProfile(
                          (e.target.value || undefined) as Reading["profile"],
                        )
                      }
                    >
                      <option value="">Escolha uma opção</option>
                      <option value="local">
                        Um imóvel, sem bateria ou divisão de créditos
                      </option>
                      <option value="battery">Tenho bateria</option>
                      <option value="shared">
                        Divido créditos com outros imóveis
                      </option>
                    </select>
                  </label>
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
                      Quanto suas placas geraram de {date(b.start!)} a{" "}
                      {date(b.end!)}?
                      <small>
                        No aplicativo do inversor, selecione essas datas e copie
                        a geração total em kWh.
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
                    {error && <p role="alert">{error}</p>}
                    <button className="btn" disabled={busy}>
                      Calcular economia
                    </button>
                  </form>
                ) : null}
              </>
            )}
            <button className="link" onClick={() => modeSet("idle")}>
              Continuar sem informar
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
            <summary>Como calculamos</summary>
            <p>
              Da geração das placas, descontamos o que foi para a rede. Somamos
              o restante ao consumo da rede.
            </p>
            {a.memory?.steps.map((v, i) => (
              <small key={i}>{v}</small>
            ))}
          </details>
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
        <Charges bill={b} />
        {measurements(b)}
        <Numbers data={a} />
        {a.savings && a.memory?.steps.map((v, i) => <small key={i}>{v}</small>)}
      </aside>
    </div>
  );
}
