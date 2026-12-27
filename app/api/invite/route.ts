import { allowChange } from "@/lib/auth-flow";
import { siteOrigin } from "@/lib/auth-origin";
import { backend, account } from "@/lib/backend";

import { z } from "zod";
const body = z.strictObject({
  access_token: z.string().min(1).max(6000),
  refresh_token: z.string().min(1).max(500),
});
export async function POST(req: Request) {
  const reject = () => Response.json({ ok: false }, { status: 403 });
  if (
    Number(req.headers.get("content-length")) > 8000 ||
    req.headers.get("origin") !== siteOrigin(req.headers.get("host")) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reject();
  const data = body.safeParse(await req.json().catch(() => null));
  if (!data.success) return reject();
  const db = await backend();
  const result = await db.auth.setSession(data.data);
  if (result.error || !result.data.session) return reject();
  const access = await account();
  if (!access?.owner) {
    await db.auth.signOut({ scope: "local" });
    return reject();
  }
  await allowChange(result.data.session.access_token);
  return Response.json({ ok: true });
}
