import { Brand } from "@/components/common";
import Invite from "./invite";
import { previewProof } from "@/lib/access";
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
      {previewProof(process.env) && !q.nova && (
        <div className="card" style={{ width: "min(440px,100%)" }}>
          <Invite host={new URL(process.env.SUPABASE_URL!).origin} />
        </div>
      )}
    </main>
  );
}
