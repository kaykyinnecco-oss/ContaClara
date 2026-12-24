"use client";
import { useEffect } from "react";

// Direct Supabase invites and dashboard recovery links use the hash instead of PKCE.
// Consume it once, before leaving the page. Never forward it in a URL or store it.
export default function OwnerLink() {
  useEffect(() => {
    function consume() {
      const data = new URLSearchParams(location.hash.slice(1));
      if (
        !data.has("access_token") &&
        !data.has("error") &&
        !data.has("error_code")
      )
        return;
      history.replaceState(null, "", location.pathname);
      const fail = () => location.replace("/entrar?erro=1");
      const type = data.get("type");
      if (
        (type !== "invite" && type !== "recovery") ||
        !data.get("access_token") ||
        !data.get("refresh_token")
      ) {
        fail();
        return;
      }
      void fetch("/api/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access_token: data.get("access_token"),
          refresh_token: data.get("refresh_token"),
        }),
      })
        .then((res) => (res.ok ? location.replace("/entrar?nova=1") : fail()))
        .catch(fail);
    }
    consume();
    window.addEventListener("hashchange", consume);
    return () => window.removeEventListener("hashchange", consume);
  }, []);
  return null;
}
