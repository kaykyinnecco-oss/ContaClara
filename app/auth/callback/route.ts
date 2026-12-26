import { cookies } from "next/headers";
import { salesEnabled, cycleId } from "@/lib/payments";
import { backend } from "@/lib/backend";
import { redirect } from "next/navigation";
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const db = await backend();
  const code = q.get("code");
  if (
    q.has("error") ||
    !code ||
    q.getAll("code").length !== 1 ||
    (await db.auth.exchangeCodeForSession(code)).error
  )
    redirect("/entrar?erro=1");
  const jar = await cookies();
  const cycle =
    cycleId(jar.get("cc-cycle")?.value) ??
    cycleId((await db.auth.getUser()).data.user?.user_metadata.selected_cycle);
  jar.delete("cc-cycle");
  if (salesEnabled && cycle && !q.has("recuperar"))
    redirect("/assinatura?plano=" + cycle);
  redirect(q.get("recuperar") === "1" ? "/entrar?nova=1" : "/app");
}
