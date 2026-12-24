"use client";
import { useEffect, useState, useRef, useEffectEvent } from "react";
import { Brand, Plan } from "@/components/common";
import {
  type Summary,
  type Bill,
  titleMonth,
  money,
  date,
  num,
  labels,
  type Charge,
} from "@/lib/bill";
import {
  Printer,
  ArrowUpRight,
  ArrowDownRight,
  FileUp,
  FileText,
  History,
  UserRound,
  Share2,
  Trash2,
  Volume2,
  Pause,
  Play,
  Square,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  SunMedium,
  Wallet,
  ChartNoAxesColumn,
  LogOut,
  X,
  ShieldCheck,
  Check,
  ArrowLeft,
} from "lucide-react";
import Link from "next/link";
type Session = { paid: boolean; id: string; local: boolean; owner: boolean };
type Panel =
  | "Ajuda"
  | "Meu acesso"
  | "Contas anteriores"
  | "Assinatura"
  | "Compartilhar"
  | "Excluir conta do histórico";
async function request(payload?: unknown) {
  const res = await fetch(
    "/api/data",
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : { cache: "no-store" },
  );
  if (res.status === 401) location.replace("/entrar");
  if (res.status === 403)
    throw Error(
      "Acesso indisponível. Entre novamente para conferir sua assinatura.",
    );
  if (!res.ok)
    throw Error(
      res.status === 400
        ? "Confira os dados da fatura e da geração. Verifique o período e a energia injetada."
        : "Não foi possível acessar sua conta. Confira a conexão e tente novamente.",
    );
  return res.json();
}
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
function Answer({
  data,
  estimate,
}: {
  data: Summary;
  estimate: (n: number) => void;
}) {
  const [open, set] = useState(-1);
  const { bill: b, diff, text, heading, previous, savings: s } = data;
  const questions = [
    "Quanto o solar abateu?",
    "O que estou pagando?",
    "Quanto economizei?",
  ];
  const credits = [
    ["Saldo anterior", b.before],
    ["Créditos usados", b.used],
    ["Saldo final", b.balance],
    ["A vencer", b.expiring],
    ["Injeção na rede", b.injected],
  ] as const;
  return (
    <>
      <div className="amount">
        <span>{titleMonth(b.month)}</span>
        <strong>{money(b.total)}</strong>
        <small>
          {diff != null ? (
            <>
              {diff > 0 ? (
                <ArrowUpRight />
              ) : diff < 0 ? (
                <ArrowDownRight />
              ) : null}
              {diff === 0
                ? "Mesmo valor"
                : money(Math.abs(diff)) +
                  (diff > 0 ? " a mais" : " a menos")}{" "}
              que em{" "}
              {previous && titleMonth(previous).split(" ")[0].toLowerCase()}
            </>
          ) : (
            <>Sem mês anterior comparável</>
          )}
        </small>
      </div>
      <article className="card answer">
        <h2>{heading}</h2>
        <p>{text}</p>
        <Audio text={text} />
      </article>
      <div className="card rows">
        {questions.map((q, i) => (
          <div key={q}>
            <button
              className="row"
              aria-expanded={open === i}
              onClick={() => set(open === i ? -1 : i)}
            >
              {
                [
                  <SunMedium key="s" />,
                  <FileText key="f" />,
                  <Wallet key="w" />,
                ][i]
              }
              {q}
              <ChevronDown />
            </button>
            {open === i && (
              <div className="inside stack">
                {i === 0 ? (
                  <>
                    <p>
                      {b.offset == null
                        ? "A conta não separa a energia compensada."
                        : num(b.offset) +
                          " dos " +
                          num(b.consumed) +
                          " kWh vindos da rede foram compensados. Isso não mede toda a produção das placas."}
                    </p>
                    {credits.map(
                      ([l, v]) =>
                        v != null && (
                          <div className="pair" key={l}>
                            {l}
                            <b>{num(v)} kWh</b>
                          </div>
                        ),
                    )}
                    <small>
                      A injeção é a energia que saiu da casa para a rede. Os
                      créditos permitem abater energia da conta.
                    </small>
                  </>
                ) : i === 1 ? (
                  <>
                    {Object.entries(b.charges).map(([k, v]) => (
                      <div className="pair" key={k}>
                        {labels[k as Charge]}
                        <b>{money(v)}</b>
                      </div>
                    ))}
                    <small>
                      O uso da rede inclui o transporte de energia. O Fio B,
                      quando indicado, cobre parte da distribuição. Tributos já
                      incluídos no preço não são somados de novo.
                    </small>
                  </>
                ) : (
                  <>
                    {s && (
                      <>
                        <div className="pair">
                          Uso direto das placas<b>{num(s.direct)} kWh</b>
                        </div>
                        <div className="pair">
                          Consumo estimado<b>{num(s.consumed)} kWh</b>
                        </div>
                        {s.without != null ? (
                          <>
                            <div className="pair">
                              Sem solar<b>{money(s.without)}</b>
                            </div>
                            <div className="saved">
                              Economia estimada
                              <strong>
                                {money(s.saved!)} · {num(s.percent!)}%
                              </strong>
                            </div>
                          </>
                        ) : (
                          <p>
                            Sem uma regra tarifária confirmada para este ciclo,
                            não é possível estimar o valor em reais.
                          </p>
                        )}
                      </>
                    )}
                    {b.injected == null ? (
                      <p>
                        Falta a injeção física na fatura para calcular a
                        economia.
                      </p>
                    ) : (
                      <form
                        className="stack"
                        onSubmit={(e) => {
                          e.preventDefault();
                          estimate(
                            Number(
                              String(
                                new FormData(e.currentTarget).get("kwh"),
                              ).replace(",", "."),
                            ),
                          );
                        }}
                      >
                        <label>
                          Geração do inversor em kWh (opcional)
                          <small>
                            De {date(b.start)} a {date(b.end)}
                          </small>
                          <input
                            required
                            name="kwh"
                            inputMode="decimal"
                            pattern="[0-9]+([,.][0-9]+)?"
                            defaultValue={b.generation}
                          />
                        </label>
                        <details>
                          <summary>Onde encontro esse número?</summary>
                          <p>
                            Abra o app das placas, selecione as datas de leitura
                            acima e copie a geração total do período, em kWh.
                          </p>
                        </details>
                        <button className="secondary">Estimar economia</button>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
async function receive(key: string) {
  return new Promise<File>((resolve, reject) => {
    const channel = new MessageChannel();
    const fail = () =>
      reject(
        Error("Não foi possível receber o PDF. Escolha o arquivo novamente."),
      );
    const timer = setTimeout(fail, 3000);
    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      if (e.data) resolve(e.data);
      else fail();
    };
    navigator.serviceWorker.controller?.postMessage({ key }, [channel.port2]);
  });
}
export default function Workspace({ price }: { price?: number }) {
  const [session, setSession] = useState<Session>(),
    [history, list] = useState<Summary[]>([]),
    [current, select] = useState<Summary>(),
    [bill, setBill] = useState<Bill>(),
    [panel, open] = useState<Panel>(),
    [error, say] = useState(""),
    [busy, wait] = useState("Abrindo sua conta…"),
    [save, remember] = useState(false),
    [compatible, confirm] = useState(false),
    [target, remove] = useState<Bill>(),
    [shared, share] = useState("");
  const [example, setExample] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    started = useRef(false);
  function show(p: Panel) {
    open(p);
    dialog.current?.showModal();
  }
  function reset(s?: Summary) {
    say("");
    setBill(undefined);
    select(s);
    setExample(false);
    remember(!!s);
    confirm(false);
    dialog.current?.close();
    window.scrollTo(0, 0);
  }
  function fail(e: unknown) {
    say(
      e instanceof Error && !(e instanceof TypeError)
        ? e.message
        : "Falha de conexão. Tente de novo.",
    );
  }
  async function load(file: File, a: Session) {
    say("");
    try {
      wait("Verificando assinatura…");
      const fresh = await request();
      if (!fresh.paid || fresh.id !== a.id) {
        location.reload();
        return;
      }
      const { readPdf } = await import("@/lib/reader");
      const result = await readPdf(file, a.id, wait);
      setBill(result);
      confirm(false);
    } catch (e) {
      fail(e);
    } finally {
      wait("");
    }
  }
  const loadShared = useEffectEvent(load);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    async function init() {
      try {
        const a = await request();
        setSession(a);
        if (a.paid) {
          const { history } = await request({ action: "history" });
          list(history);
          reset(history[0]);
          const q = new URLSearchParams(location.search),
            key = q.get("receber");
          if (key || q.has("falha")) {
            window.history.replaceState(null, "", "/app");
            reset();
            if (key) await loadShared(await receive(key), a);
            else say("Escolha novamente o PDF, com até 8 MB.");
          }
        }
      } catch (e) {
        fail(e);
      } finally {
        wait("");
      }
    }
    void init();
  }, []);
  async function simulate() {
    say("");
    wait("Preparando exemplo…");
    try {
      const result = await request({ action: "example" });
      select(result.current);
      setExample(true);
      remember(false);
      window.scrollTo(0, 0);
    } catch (e) {
      fail(e);
    } finally {
      wait("");
    }
  }
  async function analyze(b: Bill) {
    if (example) {
      say(
        "A simulação usa geração fixa de 420 kWh e não altera seu histórico.",
      );
      window.scrollTo(0, 0);
      return;
    }
    say("");
    wait("Conferindo o ciclo e os créditos…");
    try {
      const result = await request({
        action: "analyze",
        bill: b,
        save,
        compatible: compatible || !!current,
      });
      list(result.history);
      select(result.current);
      setBill(undefined);
    } catch (e) {
      fail(e);
    } finally {
      wait("");
    }
  }
  async function erase() {
    if (!target) return;
    dialog.current?.close();
    wait("Excluindo…");
    try {
      const { history } = await request({
        action: "remove",
        unit: target.unit,
        month: target.month,
      });
      list(history);
      reset(history[0]);
    } catch (e) {
      fail(e);
    } finally {
      wait("");
    }
  }
  async function send() {
    if (!current) return;
    const text =
      (example ? "Simulação fictícia · " : "") +
      titleMonth(current.bill.month) +
      " · " +
      money(current.bill.total) +
      "\n" +
      current.text;
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      share("Resumo copiado.");
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      share(text);
    }
    show("Compartilhar");
  }
  const estimates = history.flatMap((s) =>
    s.savings?.saved != null ? [s.savings.saved] : [],
  );
  return (
    <main className="workspace">
      <header>
        <Brand />
        <button className="help" onClick={() => show("Ajuda")}>
          <CircleHelp />
          Ajuda
        </button>
      </header>
      <div className="stack content" aria-busy={!!busy}>
        {error && (
          <div role="alert">
            {error}
            {!session && (
              <button className="link" onClick={() => location.reload()}>
                Tentar de novo
              </button>
            )}
          </div>
        )}
        {busy && (
          <div className="notice" role="status">
            {busy}
          </div>
        )}
        {session && !session.paid && (
          <>
            <h1>Minha assinatura</h1>
            <Plan price={price} checkout />
            <Link className="link" href="/">
              <ArrowLeft />
              Voltar ao início
            </Link>
          </>
        )}
        {session?.paid &&
          (bill ? (
            <section className="card stack">
              <h1>É esta a sua conta?</h1>
              <p>{titleMonth(bill.month)} · Enel Rio</p>
              <h2>{money(bill.total)}</h2>
              <label className="check">
                <input
                  type="checkbox"
                  checked={compatible}
                  onChange={(e) => confirm(e.target.checked)}
                />
                Confirmo que é um único imóvel, sem bateria nem rateio.
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => remember(e.target.checked)}
                />
                Salvar o resumo no histórico e substituir o mesmo mês, se
                existir.
              </label>
              <button
                className="btn"
                disabled={!compatible || !!busy}
                onClick={() => analyze(bill)}
              >
                <Check />
                Sim, explicar minha conta
              </button>
              <button className="link" onClick={() => reset()}>
                Escolher outro arquivo
              </button>
            </section>
          ) : current ? (
            <>
              {example && (
                <p className="notice">
                  Simulação fictícia · Não entra no histórico
                </p>
              )}
              <Answer
                key={current.bill.month + current.bill.unit}
                data={current}
                estimate={(n) => {
                  if (
                    !Number.isFinite(n) ||
                    n < (current.bill.injected ?? 0) ||
                    n > 100000
                  ) {
                    say(
                      "Confira a geração. Ela não pode ser menor que a energia injetada.",
                    );
                    window.scrollTo(0, 0);
                    return;
                  }
                  void analyze({ ...current.bill, generation: n });
                }}
              />
              <button className="btn" onClick={() => reset()}>
                <FileUp />
                Escolher outra fatura
              </button>
              <button className="link" onClick={() => window.print()}>
                <Printer />
                Imprimir relatório ou salvar PDF
              </button>
              <aside className="print">
                <h2>
                  {example ? "Simulação fictícia" : "Relatório mensal"} · Enel
                  Rio
                </h2>
                <p>
                  Leitura de {date(current.bill.start)} a{" "}
                  {date(current.bill.end)}
                </p>
                {Object.entries(current.bill.charges).map(([k, v]) => (
                  <p className="pair" key={k}>
                    {labels[k as Charge]}
                    <b>{money(v)}</b>
                  </p>
                ))}
                {(
                  [
                    ["Consumo da rede", current.bill.consumed],
                    ["Compensação", current.bill.offset],
                    ["Injeção", current.bill.injected],
                    ["Créditos usados", current.bill.used],
                    ["Saldo final", current.bill.balance],
                    ["Geração", current.bill.generation],
                    ["Uso direto", current.savings?.direct],
                    ["Consumo total estimado", current.savings?.consumed],
                  ] as const
                ).map(
                  ([name, v]) =>
                    v != null && (
                      <p className="pair" key={name}>
                        {name}
                        <b>{num(v)} kWh</b>
                      </p>
                    ),
                )}
                <p>
                  {current.savings?.saved != null
                    ? "Sem solar: " +
                      money(current.savings.without!) +
                      " · Economia estimada: " +
                      money(current.savings.saved) +
                      " (" +
                      num(current.savings.percent!) +
                      "%)"
                    : "Dados insuficientes para estimar a economia em reais."}
                </p>
                {session.local && <p>Revisão local para testes</p>}
              </aside>
              <button className="link" onClick={send}>
                <Share2 />
                Compartilhar resumo
              </button>
            </>
          ) : (
            !busy && (
              <section className="card upload stack">
                <div className="uploadIcon">
                  <FileText />
                  <SunMedium />
                </div>
                <h1>Entenda sua conta de luz</h1>
                <p>
                  Escolha a fatura digital da Enel Rio. O PDF fica no seu
                  aparelho.
                </p>
                <label className="btn picker">
                  <FileUp />
                  Escolher fatura em PDF
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void load(file, session);
                    }}
                  />
                </label>
                <small>PDF com texto selecionável · Até 8 MB</small>
                <details>
                  <summary>Onde encontro a fatura?</summary>
                  <p>
                    No WhatsApp ou e-mail, abra o PDF e escolha Salvar em
                    Arquivos ou Baixar. Se tiver a conta em papel, solicite a
                    segunda via digital no site ou app da Enel.
                  </p>
                </details>
                <small>
                  <ShieldCheck /> Somente o resumo pode ser salvo com sua
                  permissão.
                </small>
              </section>
            )
          ))}
        {session?.owner && !example && !bill && !busy && (
          <button className="link" onClick={simulate}>
            Testar com exemplo
          </button>
        )}
        {session && (
          <nav className="bottom">
            {session.paid && (
              <button onClick={() => show("Contas anteriores")}>
                <History />
                Contas anteriores
              </button>
            )}
            <button onClick={() => show("Meu acesso")}>
              <UserRound />
              Meu acesso
            </button>
          </nav>
        )}
      </div>
      <dialog ref={dialog} aria-labelledby="panel">
        <div className="stack">
          <div className="pair">
            <h2 id="panel">{panel}</h2>
            <button aria-label="Fechar" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </div>
          {panel === "Ajuda" && (
            <>
              <p>
                Para ler sua conta, use o PDF original da Enel Rio, residencial
                B1 convencional, sem bateria ou divisão de créditos entre
                imóveis.
              </p>
              <p>
                PDF protegido ou digitalizado? Baixe uma segunda via com texto
                selecionável. A leitura ainda está em validação.
              </p>
              <Link className="link" href="/suporte">
                Mais ajuda
                <ChevronRight />
              </Link>
            </>
          )}
          {panel === "Assinatura" && <Plan price={price} checkout />}
          {panel === "Meu acesso" && (
            <>
              <p>
                {session?.local
                  ? "Revisão local"
                  : session?.owner
                    ? "Acesso privado de avaliação"
                    : session?.paid
                      ? "Assinatura ativa"
                      : "Assinatura pendente"}
              </p>
              {session?.paid && !session.owner && (
                <small>Plano mensal · {price && money(price)}</small>
              )}
              <button className="link" onClick={() => show("Assinatura")}>
                Detalhes da assinatura
                <ChevronRight />
              </button>
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    const r = await fetch("/api/auth", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        mode: "logout",
                        email: "",
                        password: "",
                        remember: false,
                      }),
                    });
                    if (!r.ok) throw Error();
                    location.replace("/entrar");
                  } catch {
                    dialog.current?.close();
                    say("Não foi possível sair. Tente novamente.");
                  }
                }}
              >
                <LogOut />
                Sair
              </button>
            </>
          )}
          {panel === "Compartilhar" && <p>{shared}</p>}
          {panel === "Excluir conta do histórico" && (
            <>
              <p>
                Excluir o resumo de {target && titleMonth(target.month)}? Esta
                ação não pode ser desfeita.
              </p>
              <button className="secondary" onClick={erase}>
                Confirmar exclusão
              </button>
              <button
                className="link"
                onClick={() => show("Contas anteriores")}
              >
                Cancelar
              </button>
            </>
          )}
          {panel === "Contas anteriores" && (
            <>
              {estimates.length > 0 && (
                <div className="notice">
                  <ChartNoAxesColumn />
                  {money(estimates.reduce((a, b) => a + b, 0))} de economia
                  estimada em {estimates.length}{" "}
                  {estimates.length === 1 ? "mês" : "meses"}
                </div>
              )}
              {!history.length && <p>Você ainda não salvou um resumo.</p>}
              {history.map((s) => (
                <div className="pair" key={s.bill.unit + s.bill.month}>
                  <button className="history" onClick={() => reset(s)}>
                    {titleMonth(s.bill.month)}
                    <b>{money(s.bill.total)}</b>
                  </button>
                  <button
                    aria-label={"Excluir " + titleMonth(s.bill.month)}
                    onClick={() => {
                      remove(s.bill);
                      show("Excluir conta do histórico");
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      </dialog>
    </main>
  );
}
