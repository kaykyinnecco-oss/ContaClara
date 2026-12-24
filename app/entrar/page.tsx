import { Brand } from "@/components/common";
import Login from "./login";
import { backend } from "@/lib/backend";
import { redirect } from "next/navigation";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const q = await searchParams;
  const db = await backend(undefined, true);
  if (!q.nova && (await db.auth.getUser()).data.user) redirect("/app");
  return (
    <main className="auth">
      <Brand />
      <Login initial={q.nova ? "change" : "login"} error={!!q.erro} />
    </main>
  );
}
