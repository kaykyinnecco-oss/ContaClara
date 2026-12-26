"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Cycle } from "@/lib/payments";

async function send(data: object) {
  const resp = await fetch("/api/assinatura", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!resp.ok) throw Error();
  return resp.json();
}
export default function Actions({
  cycle,
  cancelRef,
  poll,
  signout,
  resume,
}: {
  cycle?: Cycle;
  cancelRef?: string;
  poll?: boolean;
  signout?: boolean;
  resume?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [confirm, ask] = useState(false),
    [error, say] = useState("");
  useEffect(() => {
    if (!poll) return;
    let stopped = false,
      tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const update = async () => {
      try {
        const data = await send({ action: "refresh" });
        if (!stopped && data.active) {
          location.replace("/app");
          return;
        }
      } catch {}
      if (!stopped && ++tries < 8) timer = setTimeout(update, 9000);
    };
    timer = setTimeout(update, 1200);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [poll]);
  async function run(action: "checkout" | "cancel" | "refresh" | "logout") {
    if (busy) return;
    setBusy(true);
    say("");
    try {
      if (action === "logout") {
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
        if (typeof BroadcastChannel !== "undefined")
          new BroadcastChannel("cc-session").postMessage("logout");
        location.replace("/entrar");
        return;
      }
      const result = await send(
        action === "checkout"
          ? { action, cycle }
          : action === "cancel"
            ? { action, ref: cancelRef }
            : { action },
      );
      if (action === "checkout") {
        location.assign(result.url);
        return;
      }
      location.replace(
        action === "cancel" ? "/assinatura" : "/assinatura?retorno=1",
      );
    } catch {
      say(
        action === "cancel"
          ? "Não foi possível confirmar o cancelamento. Consulte sua assinatura antes de tentar novamente."
          : "Não foi possível concluir a solicitação. Confira a conexão e consulte seu acesso novamente.",
      );
      setBusy(false);
    }
  }
  return (
    <>
      {signout ? (
        <button disabled={busy} className="link" onClick={() => run("logout")}>
          Sair da conta
        </button>
      ) : (
        <>
          {cycle ? (
            <button
              className="btn"
              disabled={busy}
              onClick={() => run("checkout")}
            >
              Continuar no Mercado Pago <ArrowUpRight />
            </button>
          ) : (
            <>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => run("refresh")}
              >
                Consultar pagamento
              </button>
              {resume && (
                <Link className="link" href="/assinatura">
                  Retomar pagamento
                </Link>
              )}
            </>
          )}
          {cancelRef &&
            (confirm ? (
              <div
                className="stack"
                role="group"
                aria-label="Cancelar assinatura"
              >
                <p>
                  Deseja interromper as próximas cobranças? Você mantém o acesso
                  até o fim do período já pago.
                </p>
                <button
                  disabled={busy}
                  className="secondary"
                  onClick={() => run("cancel")}
                >
                  Confirmar cancelamento
                </button>
                <button
                  disabled={busy}
                  className="link"
                  onClick={() => ask(false)}
                >
                  Voltar
                </button>
              </div>
            ) : (
              <button
                className="link"
                disabled={busy}
                onClick={() => ask(true)}
              >
                {cycle ? "Cancelar pedido pendente" : "Cancelar assinatura"}
              </button>
            ))}
        </>
      )}
      {busy && <p role="status">Consultando sua conta…</p>}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
