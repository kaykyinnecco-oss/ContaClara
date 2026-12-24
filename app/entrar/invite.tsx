"use client";
import { useEffect, useState } from "react";
async function confirmInvite(fields: Record<string, string>) {
  const res = await fetch("/api/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
  if (!res.ok) throw Error();
  location.replace("/entrar?nova=1");
}
export default function Invite({ host }: { host: string }) {
  const [message, set] = useState("");
  const fail = () =>
    set(
      "Convite inválido ou expirado. Confira se copiou o link original inteiro.",
    );
  useEffect(() => {
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (!fragment.has("access_token")) return;
    history.replaceState(null, "", location.pathname);
    if (fragment.get("type") === "invite")
      void confirmInvite({
        access_token: fragment.get("access_token")!,
        refresh_token: fragment.get("refresh_token") || "",
      }).catch(fail);
  }, []);
  return (
    <>
      <details>
        <summary>Recebi um convite</summary>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            try {
              const u = new URL(String(new FormData(form).get("url")).trim());
              form.reset();
              if (
                u.origin !== host ||
                u.pathname !== "/auth/v1/verify" ||
                u.searchParams.get("type") !== "invite"
              )
                throw Error();
              set("Validando convite…");
              await confirmInvite({
                token_hash: u.searchParams.get("token") || "",
              });
            } catch {
              fail();
            }
          }}
        >
          <small>
            No e-mail, mantenha o botão de convite pressionado e copie o link
            sem abri-lo. Cole aqui para validar e criar sua senha.
          </small>
          <label>
            Link do convite
            <input type="password" name="url" autoComplete="off" required />
          </label>
          <button className="secondary">Validar convite</button>
        </form>
      </details>
      {message && <p role="status">{message}</p>}
    </>
  );
}
