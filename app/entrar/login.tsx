"use client";
import { useState, useEffect, useRef } from "react";
import { Eye, EyeOff, ArrowRight, ArrowLeft } from "lucide-react";
import Link from "next/link";
const titles = {
  login: "Entrar",
  signup: "Criar conta",
  reset: "Recuperar senha",
  change: "Criar nova senha",
};
type Mode = keyof typeof titles;
export default function Login({
  codes,
  initial,
  error,
  restricted,
  cycle,
  signup,
}: {
  codes: boolean;
  initial: Mode;
  error: boolean;
  restricted: boolean;
  cycle?: string;
  signup: boolean;
}) {
  const [mode, setMode] = useState(initial),
    [show, toggle] = useState(false),
    [busy, wait] = useState(false),
    [msg, say] = useState(
      restricted
        ? "Acesso não autorizado. Use a conta do titular."
        : error
          ? initial === "reset"
            ? "Esse link venceu ou foi aberto em outro navegador. Solicite a recuperação novamente."
            : "Não foi possível iniciar a sessão com esse link. Se já confirmou seu e-mail, entre com sua senha."
          : "",
    ),
    [sent, setSent] = useState(false);
  const [email, setEmail] = useState(""),
    [left, count] = useState(0),
    plan = cycle;
  const input = useRef<HTMLInputElement>(null);
  const pending = "cc-email-step";
  const purpose = mode === "reset" ? "recovery" : "signup";
  useEffect(() => {
    if (!codes || error || initial === "change") return;
    const id = setTimeout(() => {
      try {
        const state = JSON.parse(sessionStorage.getItem(pending) || "null");
        if (
          !state ||
          state.until < Date.now() - 600000 ||
          state.plan !== cycle ||
          !["reset", "signup"].includes(state.mode) ||
          (initial === "reset" && state.mode !== "reset") ||
          (state.mode === "signup" && !signup)
        )
          return;
        setEmail(state.email);
        setMode(state.mode);
        setSent(true);
        count(Math.max(0, Math.ceil((state.until - Date.now()) / 1000)));
      } catch {}
    }, 0);
    return () => clearTimeout(id);
  }, [initial, codes, error, cycle, signup]);
  useEffect(() => {
    if (!sent || !codes || left <= 0) return;
    const timer = setTimeout(() => count(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left, sent, codes]);
  function clear() {
    try {
      sessionStorage.removeItem(pending);
    } catch {}
  }
  function start(address: string, seconds = 60) {
    count(seconds);
    setSent(true);
    setEmail(address);
    if (!codes) return;
    try {
      sessionStorage.setItem(
        pending,
        JSON.stringify({
          mode,
          email: address,
          plan,
          until: Date.now() + seconds * 1000,
        }),
      );
    } catch {}
  }
  function change(m: Mode) {
    clear();
    setMode(m);
    toggle(false);
    say("");
    setSent(false);
  }
  async function submit(e?: React.FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    if (busy) return;
    const f = e ? new FormData(e.currentTarget) : new FormData();
    const address = sent ? email : String(f.get("email") || "").trim();
    const action = sent ? (e ? "verify" : "resend") : mode;
    if (mode === "change" && f.get("confirm") !== f.get("password")) {
      say("As senhas não coincidem. Confira os dois campos.");
      return;
    }
    wait(true);
    say("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: action,
          cycle: plan,
          email: address,
          ...(sent ? { purpose, token: f.get("token") || undefined } : {}),
          password: f.get("password") || "",
          remember: f.has("remember"),
        }),
      });
      if (!res.ok) {
        const info = await res.json();
        say(info.message);
        if (action === "resend" && info.retry) start(address, info.retry);
        if (action === "verify") input.current?.select();
        return;
      }
      if (action === "resend") {
        start(address);
        say(
          "Confira a caixa de entrada e o spam. Use apenas o código mais recente.",
        );
        return;
      }
      if (action === "verify" || mode === "login" || mode === "change") {
        clear();
        if (action === "verify" && purpose === "recovery") {
          location.replace("/entrar?nova=1" + (plan ? "&plano=" + plan : ""));
          return;
        }
        if (mode === "change" && codes) {
          location.replace(
            "/entrar" + (plan ? "?plano=" + plan + "&login=1" : ""),
          );
          return;
        }
        const selected =
          cycle ?? (mode === "login" ? (await res.json()).cycle : undefined);
        location.replace(selected ? "/assinatura?plano=" + selected : "/app");
        return;
      }
      start(address);
    } catch {
      say("Confira a conexão e tente novamente.");
    } finally {
      wait(false);
    }
  }
  return (
    <section
      className="card stack"
      data-step={sent ? "sent" : mode}
      aria-busy={busy}
    >
      <h1 aria-live="polite">
        {sent
          ? codes
            ? mode === "reset"
              ? "Recupere sua senha"
              : "Confirme seu e-mail"
            : "Confira seu e-mail"
          : titles[mode]}
      </h1>
      {sent ? (
        <>
          <p>
            {codes
              ? "Digite o código recebido em"
              : "Se a solicitação puder ser atendida, abra o link neste mesmo navegador."}
            <strong style={{ display: "block", overflowWrap: "anywhere" }}>
              {email}
            </strong>
          </p>
          {codes && (
            <form className="stack" onSubmit={submit}>
              <label>
                Código de seis números
                <input
                  ref={input}
                  name="token"
                  type="text"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  enterKeyHint="done"
                  required
                  pattern="[0-9]{6}"
                  onPaste={(event) => {
                    const digits = event.clipboardData
                      .getData("text")
                      .replace(/\s/g, "");
                    if (/^\d{6}$/.test(digits)) {
                      event.preventDefault();
                      event.currentTarget.value = digits;
                    }
                  }}
                  maxLength={6}
                  placeholder="000000"
                  aria-describedby={msg ? "codeFeedback" : undefined}
                  style={{
                    fontSize: "clamp(1.5rem,7vw,2rem)",
                    letterSpacing: ".17em",
                    textAlign: "center",
                    fontWeight: 700,
                    minHeight: 64,
                  }}
                  onInput={(e) => {
                    e.currentTarget.value = e.currentTarget.value
                      .replace(/\D/g, "")
                      .slice(0, 6);
                  }}
                />
              </label>
              <button className="btn" disabled={busy}>
                {busy ? "Aguarde…" : "Confirmar código"}
              </button>
              <button
                className="secondary"
                type="button"
                style={
                  left > 0
                    ? { opacity: 1, color: "#405775", background: "#eef4fc" }
                    : undefined
                }
                disabled={busy || left > 0}
                onClick={() => submit()}
              >
                Reenviar código{left > 0 ? " (" + left + " s)" : ""}
              </button>
            </form>
          )}
          {msg && (
            <p id="codeFeedback" role="alert">
              {msg}
            </p>
          )}
          <p className="deliveryTip">
            Confira também o spam.{" "}
            {mode === "signup"
              ? "Se já criou uma conta, entre com sua senha."
              : "Se não reconhecer o pedido, ignore o e-mail."}
          </p>
          <button disabled={busy} className="link" onClick={() => change(mode)}>
            Corrigir meu e-mail
          </button>
        </>
      ) : (
        <>
          {mode === "login" && (
            <p className="intro">
              Consulte suas faturas e acompanhe sua economia.
            </p>
          )}
          {cycle && (mode === "login" || mode === "signup") && (
            <p className="selectedPlan">
              <strong>
                Plano {cycle === "solar-annual" ? "anual" : "mensal"}
              </strong>
              <span> · Você confirma o valor antes do pagamento.</span>
            </p>
          )}
          {mode === "signup" && (
            <p>
              <span className="passwordHint">
                Use seu e-mail e crie uma senha de pelo menos 8 caracteres.{" "}
              </span>
              {codes
                ? "Você vai precisar de um código para confirmar o e-mail."
                : "Confirme o e-mail antes de entrar."}
            </p>
          )}
          {mode === "change" && (
            <p>
              Use pelo menos 8 caracteres. Escolha uma senha que você não use em
              outros sites.
            </p>
          )}
          {mode === "reset" && (
            <p>
              Digite o e-mail da sua conta para solicitar{" "}
              {codes ? "o código" : "o link"} de recuperação.
            </p>
          )}
          <form className="stack" onSubmit={submit}>
            {mode !== "change" && (
              <label>
                E-mail
                <input
                  name="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  defaultValue={email}
                  autoComplete="email"
                  type="email"
                  required
                  placeholder="Seu e-mail"
                />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                {mode === "change" ? "Nova senha" : "Senha"}
                <span className="pass">
                  <input
                    name="password"
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    required
                    type={show ? "text" : "password"}
                    minLength={mode === "login" ? 1 : 8}
                    placeholder={
                      mode === "login" ? "Sua senha" : "8 caracteres ou mais"
                    }
                  />
                  <button
                    type="button"
                    onClick={() => toggle(!show)}
                    aria-label={show ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </span>
              </label>
            )}
            {mode === "change" && (
              <label>
                Confirme a nova senha
                <input
                  type="password"
                  name="confirm"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>
            )}
            {mode === "login" && (
              <label className="check">
                <input type="checkbox" name="remember" />
                <span>
                  Manter<span className="desktopNote"> o</span> acesso neste
                  aparelho<span className="desktopNote"> pessoal</span>
                </span>
              </label>
            )}
            {msg && <p role="alert">{msg}</p>}
            <button disabled={busy} className="btn">
              {busy
                ? {
                    login: "Entrando…",
                    reset: "Aguarde…",
                    change: "Salvando senha…",
                    signup: "Criando conta…",
                  }[mode]
                : mode === "reset"
                  ? codes
                    ? "Enviar código"
                    : "Enviar link"
                  : titles[mode]}
              <ArrowRight />
            </button>
          </form>
        </>
      )}
      {mode === "login" ? (
        <>
          {signup && (
            <button
              disabled={busy}
              className="secondary"
              onClick={() => change("signup")}
            >
              Criar conta
            </button>
          )}
          <button
            disabled={busy}
            className="link"
            onClick={() => change("reset")}
          >
            Esqueci minha senha
          </button>
        </>
      ) : (
        <button
          disabled={busy}
          className="link"
          onClick={() => change("login")}
        >
          {mode === "signup"
            ? "Já tenho uma conta. Entrar"
            : "Voltar para entrar"}
        </button>
      )}
      <Link href="/" className="link authReturn">
        <ArrowLeft />
        Voltar ao início
      </Link>
    </section>
  );
}
