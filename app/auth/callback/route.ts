import { allowChange } from "@/lib/auth-flow";
import { cookies } from "next/headers";
import { salesEnabled, cycleId } from "@/lib/payments";
import { backend } from "@/lib/backend";
import { redirect } from "next/navigation";
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const db = await backend();
  const code = q.get("code");
  const failure =
    q.get("recuperar") === "1"
      ? "/entrar?erro=1&recuperar=1"
      : "/entrar?erro=1";
  if (q.has("error") || !code || q.getAll("code").length !== 1)
    redirect(failure);
  const { data, error } = await db.auth.exchangeCodeForSession(code);
  if (error || !data.session) redirect(failure);
  if ("redirectType" in data && data.redirectType === "recovery") {
    await allowChange(data.session.access_token);
    redirect("/entrar?nova=1");
  }
  const jar = await cookies();
  const cycle =
    cycleId(jar.get("cc-cycle")?.value) ??
    cycleId((await db.auth.getUser()).data.user?.user_metadata.selected_cycle);
  jar.delete("cc-cycle");
  if (salesEnabled && cycle && !q.has("recuperar"))
    redirect("/assinatura?plano=" + cycle);
  redirect("/app");
}
