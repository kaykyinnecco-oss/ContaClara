import { limited } from "@/lib/access";
import { salesEnabled, cycleId } from "@/lib/payments";
import { siteOrigin } from "@/lib/auth-origin";
import { account, backend } from "@/lib/backend";
import { cookies } from "next/headers";
import { z } from "zod";
const form = z.object({
  mode: z.enum(["login", "signup", "reset", "change", "logout"]),
  email: z.string().max(254),
  password: z.string().max(256),
  remember: z.boolean(),
  cycle: z.enum(["solar-annual", "solar-monthly"]).optional(),
});
export async function POST(req: Request) {
  const origin = siteOrigin(req.headers.get("host"));
  const invalid = (message = "Confira os dados e tente de novo.") =>
    Response.json({ message }, { status: 400 });
  if (
    req.headers.get("origin") !== origin ||
    req.headers.get("host") !== new URL(origin).host ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return invalid();
  if (Number(req.headers.get("content-length")) > 4096) return invalid();
  const result = form.safeParse(await req.json().catch(() => null));
  if (!result.success) return invalid();
  const { email, password, mode, remember } = result.data;
  if (mode === "signup" && !salesEnabled)
    return Response.json({ message: "Cadastro fechado." }, { status: 403 });
  if (
    ["login", "reset", "signup"].includes(mode) &&
    limited(req.headers.get("x-vercel-forwarded-for") || "direct")
  )
    return Response.json(
      { message: "Aguarde um minuto e tente novamente." },
      { status: 429 },
    );
  const jar = await cookies();
  const db = await backend(mode === "change" ? undefined : remember);
  if (mode === "logout") {
    await db.auth.signOut({ scope: "local" });
    for (const item of jar.getAll())
      if (item.name.startsWith("sb-") || item.name === "cc-remember")
        jar.delete(item.name);
    if (process.env.NODE_ENV === "development") jar.delete("cc-local");
    return Response.json({});
  }
  if (mode === "change") {
    const current = await account();
    if (
      !current ||
      (!current.paid && !salesEnabled) ||
      password.length < 8 ||
      (await db.auth.updateUser({ password })).error
    )
      return invalid("Confira a nova senha ou solicite outro link.");
    await db.auth.signOut({ scope: "others" });
    return Response.json({});
  }
  if (!z.email().safeParse(email).success)
    return invalid("Confira seu e-mail.");
  if (remember)
    jar.set("cc-remember", "1", {
      path: "/",
      maxAge: 31536000,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  else jar.delete("cc-remember");
  const redirectTo = origin + "/auth/callback";
  if (mode === "login") {
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error)
      return invalid(
        error.code === "email_not_confirmed"
          ? "Confirme o e-mail antes de entrar."
          : "E-mail ou senha incorretos. Confira também se o cadastro foi confirmado.",
      );
    const customer = await account();
    if (!customer || (!customer.paid && !salesEnabled)) {
      await db.auth.signOut({ scope: "local" });
      return invalid("E-mail ou senha incorretos ou acesso não autorizado.");
    }
  } else {
    const selected = cycleId(result.data.cycle);
    if (mode === "signup" && selected)
      jar.set("cc-cycle", selected, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 3600,
      });
    if (mode === "signup" && password.length < 8)
      return invalid("Use 8 caracteres ou mais.");
    const { error } =
      mode === "signup"
        ? await db.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: redirectTo },
          })
        : await db.auth.resetPasswordForEmail(email, {
            redirectTo: redirectTo + "?recuperar=1",
          });
    if (error)
      return invalid(
        error.status === 429
          ? "Limite de envios atingido. Tente novamente mais tarde."
          : "Não foi possível enviar o link. Confira o e-mail e tente novamente em alguns minutos.",
      );
  }
  return Response.json({});
}
