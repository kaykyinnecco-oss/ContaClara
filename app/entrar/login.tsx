"use client";
import { useState } from "react";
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
  initial,
  error,
  restricted,
  cycle,
  signup,
}: {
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
          ? "Esse link venceu ou foi aberto em outro navegador. Peça outro link e abra-o neste navegador."
          : "",
    ),
    [sent, setSent] = useState(false);
  function change(m: Mode) {
    setMode(m);
    toggle(false);
    say("");
    setSent(false);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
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
          mode,
          cycle,
          email: String(f.get("email") || "").trim(),
          password: f.get("password") || "",
          remember: f.has("remember"),
        }),
      });
      if (!res.ok) {
        say((await res.json()).message);
        return;
      }
      if (mode === "login" || mode === "change") {
        location.replace(cycle ? "/assinatura?plano=" + cycle : "/app");
        return;
      }
      setSent(true);
    } catch {
      say("Confira a conexão e tente novamente.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card stack">
      <h1>{sent ? "Confira seu e-mail" : titles[mode]}</h1>
      {sent ? (
        <p>
          Para{" "}
          {mode === "signup" ? "confirmar sua conta" : "redefinir sua senha"},
          abra o link mais recente neste navegador. Se não encontrar a mensagem,
          confira a pasta de spam.
        </p>
      ) : (
        <>
          {mode === "login" && (
            <p>Consulte suas faturas e acompanhe sua economia.</p>
          )}
          {cycle && (mode === "login" || mode === "signup") && (
            <p>
              <strong>
                Plano {cycle === "solar-annual" ? "anual" : "mensal"}
              </strong>{" "}
              · Você confirma o valor antes do pagamento.
            </p>
          )}
          {mode === "signup" && (
            <p>
              Use seu e-mail e crie uma senha de pelo menos 8 caracteres.
              Enviaremos um link para confirmar sua conta.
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
              Digite o e-mail da sua conta para receber o link de recuperação.
            </p>
          )}
          <form className="stack" onSubmit={submit}>
            {mode !== "change" && (
              <label>
                E-mail
                <input
                  name="email"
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
                Manter o acesso neste aparelho pessoal
              </label>
            )}
            {msg && <p role="alert">{msg}</p>}
            <button disabled={busy} className="btn">
              {busy
                ? {
                    login: "Entrando…",
                    reset: "Enviando link…",
                    change: "Salvando senha…",
                    signup: "Criando conta…",
                  }[mode]
                : mode === "reset"
                  ? "Enviar link"
                  : titles[mode]}
              <ArrowRight />
            </button>
          </form>
        </>
      )}
      {mode === "login" ? (
        <>
          {signup && (
            <button className="secondary" onClick={() => change("signup")}>
              Criar conta
            </button>
          )}
          <button className="link" onClick={() => change("reset")}>
            Esqueci minha senha
          </button>
        </>
      ) : (
        <button className="link" onClick={() => change("login")}>
          Voltar para entrar
        </button>
      )}
      <Link href="/" className="link">
        <ArrowLeft />
        Voltar ao início
      </Link>
    </section>
  );
}
