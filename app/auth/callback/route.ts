import { backend } from "@/lib/backend";
import { redirect } from "next/navigation";
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const db = await backend();
  const code = q.get("code");
  if (!code || (await db.auth.exchangeCodeForSession(code)).error)
    redirect("/entrar?erro=1");
  redirect(q.has("recuperar") ? "/entrar?nova=1" : "/app");
}
