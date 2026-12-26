"use client";
import { useEffect, useState, useRef, useEffectEvent } from "react";
import { Brand } from "@/components/common";
import { type Summary, type Bill, titleMonth, money } from "@/lib/bill";
import {
  Printer,
  FileUp,
  FileText,
  History,
  UserRound,
  Share2,
  Trash2,
  ChevronRight,
  CircleHelp,
  SunMedium,
  ChartNoAxesColumn,
  LogOut,
  X,
  ShieldCheck,
} from "lucide-react";
import { presented, describe, type Analysis } from "@/lib/analysis";
import type { Reading } from "@/lib/bill";
import type { Evidence } from "@/lib/reader";
import Answer from "./answer";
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
  if (res.status === 409)
    throw Error(
      "Este mês já foi salvo. Reabra o histórico antes de substituir o resumo.",
    );
  if (!res.ok)
    throw Error(
      res.status === 400
        ? "Confira os dados da fatura e da geração. Verifique o período e a energia injetada."
        : "Não foi possível acessar sua conta. Confira a conexão e tente novamente.",
    );
  return res.json();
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
    [current, select] = useState<Analysis>(),
    [file, keepFile] = useState<File>(),
    [evidence, track] = useState<Evidence>({}),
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
    select(s ? presented(s.bill, s) : undefined);
    keepFile(undefined);
    track({});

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
      wait("Lendo sua fatura…");
      const fresh = await request();
      if (!fresh.paid || fresh.id !== a.id) {
        location.reload();
        return;
      }
      const { readPdf } = await import("@/lib/reader");
      const result = await readPdf(file, a.id, wait, available);
      const { evidence: origins, warning, ...reading } = result;
      void warning;
      const checked = await request({ action: "analyze", bill: reading });
      select(checked.current);
      list(checked.history);
      remember(false);
      keepFile(file);
      track(origins ?? {});
      window.scrollTo(0, 0);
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
  async function analyze(b: Reading, persist = false, replace = false) {
    if (busy) return false;
    say("");
    wait(persist ? "Salvando resumo…" : "Conferindo os dados…");
    try {
      const result = await request(
        persist
          ? { action: "save", bill: b, replace }
          : { action: "analyze", bill: b },
      );
      list(result.history);
      if (bill) window.scrollTo(0, 0);
      const sources = { ...evidence };
      for (const k of Object.keys(b)) {
        if (Reflect.get(b, k) !== Reflect.get(current?.bill ?? {}, k))
          sources[k] = {
            ...sources[k],
            status: Reflect.get(b, k) == null ? "ausente" : "confirmado",
          };
      }
      for (const key of Object.keys(sources) as (keyof NonNullable<
        Reading["charges"]
      >)[]) {
        if (key === "pending")
          sources[key] = {
            status:
              result.current.bill.charges?.pending != null
                ? "calculado"
                : "ausente",
          };
        else if (b.charges?.[key] !== current?.bill.charges?.[key])
          sources[key] = {
            ...sources[key],
            status: b.charges?.[key] == null ? "ausente" : "confirmado",
          };
      }
      for (const k of ["energy", "grid"] as const)
        if (b.solarCredits?.[k] !== current?.bill.solarCredits?.[k]) {
          sources["credit-" + k] = {
            ...sources["credit-" + k],
            status: b.solarCredits ? "confirmado" : "ausente",
          };
        }
      track(sources);
      remember(persist);
      select(result.current);
      setBill(undefined);
      return true;
    } catch (e) {
      fail(e);
      return false;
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
    const text = describe(current).text;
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
  const selectedUnit =
    current?.bill.unit ??
    (new Set(history.map((s) => s.bill.unit)).size === 1
      ? history[0]?.bill.unit
      : undefined);
  const estimates = history
    .filter((s) => s.bill.unit === selectedUnit)
    .flatMap((s) => (s.savings?.saved != null ? [s.savings.saved] : []));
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
            {error}{" "}
            {!current &&
              !bill &&
              providers.length > 0 &&
              " Use a segunda via digital sem senha ou escolha Preencher manualmente."}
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
              manual={!current}
              owner={session.id}
              busy={!!busy}
              onClose={() => {
                setBill(undefined);
                say("");
              }}
              onSubmit={analyze}
            />
          ) : current ? (
            <>
              <Answer
                key={current.bill.unit + ":" + current.bill.month}
                data={current}
                file={file}
                evidence={evidence}
                owner={session.id}
                catalog={providers}
                run={analyze}
                busy={!!busy}
                saved={save}
                exists={history.some(
                  (s) =>
                    s.bill.unit === current.bill.unit &&
                    s.bill.month === current.bill.month,
                )}
                edit={() => {
                  say("");
                  setBill(current.bill);
                  window.scrollTo(0, 0);
                }}
              />
              <button
                className="secondary"
                disabled={!!busy}
                onClick={() => reset()}
              >
                <FileUp />
                Escolher outra fatura
              </button>
              <button
                className="link"
                onClick={async () => {
                  const logo =
                    document.querySelector<HTMLImageElement>(".print img");
                  await Promise.all([
                    document.fonts.ready,
                    logo?.decode().catch(() => undefined),
                  ]);
                  window.print();
                }}
              >
                <Printer />
                Imprimir relatório ou salvar PDF
              </button>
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
          <nav className="bottom" inert={!!busy}>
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
              {session?.owner ? (
                <p>
                  <strong>Acesso do proprietário</strong>
                  <br />
                  Seu acesso não depende de uma assinatura.
                </p>
              ) : (
                !session?.local && (
                  <Link href="/assinatura" className="secondary">
                    Plano, pagamentos e renovação <ChevronRight />
                  </Link>
                )
              )}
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
                  estimada neste imóvel em {estimates.length}{" "}
                  {estimates.length === 1 ? "mês" : "meses"}
                </div>
              )}
              {!history.length && (
                <p>
                  Toque em “Salvar no histórico” no resumo da fatura para
                  encontrá-lo aqui.
                </p>
              )}
              {history.map((s) => (
                <div className="pair" key={s.bill.unit + s.bill.month}>
                  <button className="history" onClick={() => reset(s)}>
                    {titleMonth(s.bill.month)}
                    <small>
                      {s.bill.distributor} · Imóvel{" "}
                      {s.bill.unit.slice(0, 4).toUpperCase()}
                    </small>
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
