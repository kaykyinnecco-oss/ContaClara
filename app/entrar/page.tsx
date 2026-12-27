import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { codes, canChange } from "@/lib/auth-flow";
import { salesEnabled, cycleId } from "@/lib/payments";
import { Brand } from "@/components/common";
import Login from "./login";
import { account } from "@/lib/backend";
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
  const user = await account(true);
  if (!q.nova && user?.paid && !q.erro && !q.recuperar) redirect("/app");
  const cycle = salesEnabled ? cycleId(q.plano) : undefined;
  if (!q.nova && !q.erro && !q.recuperar && user)
    redirect("/assinatura" + (cycle ? "?plano=" + cycle : ""));
  const change =
    q.nova === "1" &&
    !!user &&
    (await canChange(
      (await user.db.auth.getSession()).data.session?.access_token,
    ));
  const error = !!q.erro || (!!q.nova && !change);
  return (
    <main className="auth">
      <header className="authHeader">
        <Link href="/" aria-label="Voltar ao início" className="mobileReturn">
          <ArrowLeft />
        </Link>
        <Brand />
      </header>
      <Login
        initial={
          change
            ? "change"
            : q.recuperar === "1" || !!q.nova
              ? "reset"
              : cycle && !q.login && !error
                ? "signup"
                : "login"
        }
        codes={codes}
        error={error}
        cycle={cycle}
        signup={salesEnabled}
        restricted={!salesEnabled && (!!q.restrito || (!!user && !user.paid))}
      />
    </main>
  );
}
