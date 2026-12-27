import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
export const codes = process.env.CC_EMAIL_OTP === "true";
const key = process.env.CC_AUTH_KEY;
function digest(value: string) {
  if (!key) throw Error("Missing auth configuration");
  return createHmac("sha256", key).update(value).digest("hex");
}
export function sender() {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}
export async function guard(req: Request, email: string, kind: string) {
  if (!key) throw Error("Missing auth configuration");
  const db = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "x-cc-auth": key } },
    },
  );
  const { data, error } = await db.rpc("auth_guard", {
    kind,
    recipient: digest("mail:" + email.toLowerCase()),
    source: digest(
      "ip:" + (req.headers.get("x-vercel-forwarded-for") || "direct"),
    ),
  });
  if (error || !Number.isInteger(data)) throw Error("Auth guard unavailable");
  return Number(data);
}
export async function allowChange(token: string) {
  const expires = Date.now() + 600000;
  (await cookies()).set(
    "cc-recovery",
    expires + "." + digest("reset:" + expires + ":" + token),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 600,
      path: "/",
    },
  );
}
export async function canChange(token?: string) {
  const [expires, proof] = (
    (await cookies()).get("cc-recovery")?.value ?? ""
  ).split(".");
  return (
    !!token &&
    Number(expires) > Date.now() &&
    proof === digest("reset:" + expires + ":" + token)
  );
}
