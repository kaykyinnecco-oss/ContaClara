import { Brand } from "@/components/common";
import Login from "./login";
import { backend } from "@/lib/backend";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { siteOrigin } from "@/lib/auth-origin";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const q = await searchParams;
  const host = (await headers()).get("host");
  const origin = siteOrigin(host);
  if (host !== new URL(origin).host)
    redirect(origin + "/entrar" + (q.recuperar === "1" ? "?recuperar=1" : ""));
  const db = await backend(undefined, true);
  const user = (await db.auth.getUser()).data.user;
  if (!q.nova && user && !q.erro && !q.recuperar) redirect("/app");
  const change = q.nova === "1" && !!user?.email_confirmed_at;
  const error = !!q.erro || (!!q.nova && !change);
  return (
    <main className="auth">
      <Brand />
      <Login
        initial={
          change ? "change" : q.recuperar === "1" || error ? "reset" : "login"
        }
        error={error}
      />
    </main>
  );
}
