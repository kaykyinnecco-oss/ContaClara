import { backend, account } from "@/lib/backend";
import { previewProof } from "@/lib/access";
import { z } from "zod";
const body = z.union([
  z.strictObject({ token_hash: z.string().min(16).max(300) }),
  z.strictObject({
    access_token: z.string().max(6000),
    refresh_token: z.string().max(500),
  }),
]);
export async function POST(req: Request) {
  const reject = () => Response.json({ ok: false }, { status: 403 });
  if (
    !previewProof(process.env) ||
    req.headers.get("origin") !== "https://" + req.headers.get("host") ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reject();
  const data = body.safeParse(await req.json().catch(() => null));
  if (!data.success) return reject();
  const db = await backend();
  const result =
    "token_hash" in data.data
      ? await db.auth.verifyOtp({
          type: "invite",
          token_hash: data.data.token_hash,
        })
      : await db.auth.setSession(data.data);
  if (result.error || !result.data.session) return reject();
  const access = await account();
  if (!access?.owner) {
    await db.auth.signOut({ scope: "local" });
    return reject();
  }
  return Response.json({ ok: true });
}
