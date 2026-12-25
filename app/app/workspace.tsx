"use client";
import { useEffect, useState, useRef, useEffectEvent } from "react";
import { Brand } from "@/components/common";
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
} from "lucide-react";
import Review from "./review";
import type { Draft } from "@/lib/reader";
import type { Provider } from "@/lib/national";
import Link from "next/link";
type Session = { paid: boolean; id: string; local: boolean; owner: boolean };
type Panel =
  | "Ajuda"
  | "Meu acesso"
  | "Contas anteriores"
  | "Compartilhar"
  | "Excluir resumo do histórico";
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
  if (res.status === 401 || res.status === 403) {
    document.querySelector("main")?.setAttribute("hidden", "");
    location.replace("/entrar" + (res.status === 403 ? "?restrito=1" : ""));
    throw Error("Entre de novo para continuar.");
  }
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
        <span>
          Quanto veio · <span>{titleMonth(b.month)}</span>
        </span>
        <strong aria-label={"Quanto veio, " + money(b.total)}>
          {money(b.total)}
        </strong>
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
            <>Sem dados do mês anterior para comparar</>
          )}
        </small>
      </div>
      <article className="card answer">
        <small>{b.distributor} · Quanto a energia solar abateu</small>
        <h2 style={{ marginTop: 6 }}>
          {b.offset == null
            ? "Compensação não informada"
            : b.offset === b.consumed && b.consumed > 0
              ? "Cobriu todo o consumo da rede"
              : num(b.offset) + " de " + num(b.consumed) + " kWh"}
        </h2>
        {b.offset != null && (
          <p>
            {num(b.consumed - b.offset)} kWh sem compensação
            {b.consumed > 0
              ? " · " +
                num((100 * b.offset) / b.consumed) +
                "% do consumo da rede compensado"
              : ""}
            .
          </p>
        )}
      </article>
      <article className="card answer">
        <h2>
          {b.cnpj && diff == null && b.total > 0
            ? "Por que ainda paguei?"
            : heading}
        </h2>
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
                      Energia injetada é a parte da geração que vai para a rede.
                      Os créditos ajudam a abater o consumo da rede na conta de
                      luz.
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
                    {data.memory?.reason && <p>{data.memory.reason}</p>}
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
                        ) : data.memory ? null : (
                          <p>
                            Sem uma regra tarifária confirmada para este ciclo,
                            não é possível estimar o valor em reais.
                          </p>
                        )}
                      </>
                    )}
                    {data.memory && (
                      <details>
                        <summary>Como calculamos</summary>
                        <div className="stack">
                          <p>
                            Da energia gerada pelas placas, descontamos o que
                            foi para a rede. O restante foi usado em casa.
                            Somamos esse valor ao consumo da rede para estimar o
                            consumo total.
                          </p>
                          {data.memory.steps.map((step, i) => (
                            <small key={i}>{step}</small>
                          ))}
                          <small>
                            Base ANEEL · {data.memory.version.slice(0, 10)}
                          </small>
                        </div>
                      </details>
                    )}
                    {b.profile && b.profile !== "local" ? null : b.injected ==
                      null ? (
                      <p>
                        Para estimar a economia, precisamos saber quanta energia
                        voltou para a rede. Procure “Energia injetada” na
                        fatura.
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
                            No aplicativo das placas, selecione as duas datas de
                            leitura acima e copie o total gerado no período, em
                            kWh.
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
    navigator.serviceWorker?.controller?.postMessage({ key }, [channel.port2]);
  });
}
export default function Workspace() {
  const [session, setSession] = useState<Session>(),
    [history, list] = useState<Summary[]>([]),
    [current, select] = useState<Summary>(),
    [bill, setBill] = useState<Draft>(),
    [providers, setProviders] = useState<Provider[]>([]),
    [panel, open] = useState<Panel>(),
    [error, say] = useState(""),
    [busy, wait] = useState("Abrindo sua conta…"),
    [save, remember] = useState(false),
    [target, remove] = useState<Bill>(),
    [shared, share] = useState("");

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

    remember(!!s);

    dialog.current?.close();
    window.scrollTo(0, 0);
  }
  function fail(e: unknown) {
    say(
      e instanceof Error && !(e instanceof TypeError)
        ? e.message
        : "Confira sua conexão e tente novamente.",
    );
  }
  async function load(file: File, a: Session, available = providers) {
    say("");
    try {
      wait("Preparando sua fatura…");
      const fresh = await request();
      if (!fresh.paid || fresh.id !== a.id) {
        location.reload();
        return;
      }
      const { readPdf } = await import("@/lib/reader");
      const result = await readPdf(file, a.id, wait, available);
      setBill(result);
    } catch (e) {
      fail(e);
    } finally {
      wait("");
    }
  }
  const loadShared = useEffectEvent(load);
  useEffect(() => {
    if (error) document.getElementById("invoice-error")?.focus();
  }, [error]);
  useEffect(() => {
    const main = document.querySelector("main");
    const hide = () => {
      document.querySelector("dialog[open]")?.removeAttribute("open");
      if (main) main.hidden = true;
      window.speechSynthesis?.cancel();
    };
    const back = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("cc-session")
        : null;
    if (channel)
      channel.onmessage = () => {
        hide();
        location.replace("/entrar");
      };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", back);
    return () => {
      channel?.close();
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", back);
    };
  }, []);
  useEffect(() => {
    if (!session) return;
    const validate = async () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        try {
          const a = await request();
          if (a.id !== session.id) location.reload();
        } catch {}
      }
    };
    document.addEventListener("visibilitychange", validate);
    return () => document.removeEventListener("visibilitychange", validate);
  }, [session]);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    async function init() {
      try {
        const a = await request();
        setSession(a);
        if (a.paid) {
          const [{ history }, agencies] = await Promise.all([
            request({ action: "history" }),
            request({ action: "catalog" }),
          ]);
          setProviders(
            agencies.sort((a: Provider, b: Provider) =>
              a.agency.name.localeCompare(b.agency.name, "pt-BR"),
            ),
          );
          list(history);
          reset(a.local ? history[0] : undefined);
          const q = new URLSearchParams(location.search),
            key = q.get("receber");
          if (key || q.has("falha")) {
            window.history.replaceState(null, "", "/app");
            reset();
            if (key) await loadShared(await receive(key), a, agencies);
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
  async function analyze(b: Bill, persist = save) {
    say("");
    wait("Conferindo o período e os créditos…");
    try {
      const result = await request({
        action: "analyze",
        bill: b,
        save: persist,
        compatible: true,
      });
      list(result.history);
      if (bill) window.scrollTo(0, 0);
      remember(persist);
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
    wait("Excluindo resumo…");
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
      titleMonth(current.bill.month) +
      " · Fatura de " +
      money(current.bill.total) +
      "\n" +
      current.text +
      (current.savings?.saved != null
        ? "\nEconomia estimada de " + money(current.savings.saved) + "."
        : "");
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
          <div role="alert" id="invoice-error" tabIndex={-1}>
            {error}
            {(!session || !providers.length) && (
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
        {session?.paid &&
          (bill ? (
            <Review
              draft={bill}
              catalog={providers}
              save={save}
              owner={session.id}
              busy={!!busy}
              onClose={() => reset()}
              onSubmit={analyze}
            />
          ) : current ? (
            <>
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
              {current.bill.cnpj && (
                <button
                  className="secondary"
                  onClick={() => {
                    say("");
                    setBill(current.bill);
                    window.scrollTo(0, 0);
                  }}
                >
                  Revisar dados da fatura
                </button>
              )}
              <button className="btn" onClick={() => reset()}>
                <FileUp />
                Escolher outra fatura
              </button>
              <button className="link" onClick={() => window.print()}>
                <Printer />
                Imprimir relatório ou salvar PDF
              </button>
              <aside className="print">
                <h2>Relatório mensal · {current.bill.distributor}</h2>
                <p>
                  Período de leitura de {date(current.bill.start)} a{" "}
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
                    ["Energia enviada à rede", current.bill.injected],
                    ["Créditos usados", current.bill.used],
                    ["Saldo final", current.bill.balance],
                    ["Energia gerada pelas placas", current.bill.generation],
                    ["Uso direto da energia solar", current.savings?.direct],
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
                {current.savings?.saved != null ? (
                  <div className="printEstimate">
                    <p className="pair">
                      Conta estimada sem energia solar
                      <b>{money(current.savings.without!)}</b>
                    </p>
                    <p className="pair">
                      Economia estimada
                      <b>
                        {money(current.savings.saved)} (
                        {num(current.savings.percent!)}%)
                      </b>
                    </p>
                  </div>
                ) : (
                  <p>
                    Os dados da fatura e da geração não permitem estimar a
                    economia em reais.
                  </p>
                )}
                {!!current.memory?.steps.length && <h3>Como calculamos</h3>}
                {current.memory?.steps.map((v, i) => (
                  <small key={i}>{v}</small>
                ))}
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
                  Escolha a fatura digital da distribuidora. O PDF fica no seu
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
                <button
                  className="secondary"
                  onClick={() => {
                    say("");
                    setBill({});
                  }}
                >
                  Preencher manualmente
                </button>
                <details>
                  <summary>Onde encontro a fatura?</summary>
                  <p>
                    No WhatsApp ou e-mail, abra o PDF e escolha Salvar em
                    Arquivos ou Baixar. Se tiver a conta em papel, solicite a
                    segunda via digital no site ou app da distribuidora.
                  </p>
                </details>
                <small>
                  <ShieldCheck /> Somente o resumo pode ser salvo com sua
                  permissão.
                </small>
              </section>
            )
          ))}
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
                Escolha o PDF original da distribuidora. Se não for possível ler
                os dados, toque em Preencher manualmente. A estimativa em reais
                depende do tipo de conta e dos dados informados.
              </p>
              <p>
                Se o arquivo pedir senha ou for uma imagem, baixe uma segunda
                via sem senha e com texto selecionável.
              </p>
              <Link className="link" href="/suporte">
                Mais ajuda
                <ChevronRight />
              </Link>
            </>
          )}
          {panel === "Meu acesso" && (
            <>
              <p>Se você compartilha o aparelho, saia ao terminar.</p>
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
                    document.querySelector("main")?.setAttribute("hidden", "");
                    navigator.serviceWorker?.controller?.postMessage({
                      clear: true,
                    });
                    if (typeof BroadcastChannel !== "undefined")
                      new BroadcastChannel("cc-session").postMessage("logout");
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
          {panel === "Excluir resumo do histórico" && (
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
              {!history.length && (
                <p>
                  Ao conferir a fatura, marque Salvar no histórico para ver o
                  resumo aqui.
                </p>
              )}
              {history.map((s) => (
                <div className="pair" key={s.bill.unit + s.bill.month}>
                  <button className="history" onClick={() => reset(s)}>
                    {titleMonth(s.bill.month)}
                    <small>{s.bill.distributor}</small>
                    <b>{money(s.bill.total)}</b>
                  </button>
                  <button
                    aria-label={"Excluir " + titleMonth(s.bill.month)}
                    onClick={() => {
                      remove(s.bill);
                      show("Excluir resumo do histórico");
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
