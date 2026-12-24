import { backend } from "@/lib/backend";
import { cookies } from "next/headers";
import { z } from "zod";
const form = z.object({
  mode: z.enum(["login", "signup", "reset", "change", "logout"]),
  email: z.string().max(254),
  password: z.string().max(256),
  remember: z.boolean(),
});
export async function POST(req: Request) {
  const origin =
    (process.env.NODE_ENV === "production" &&
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get("host") || "")
      ? "https://"
      : "http://") + req.headers.get("host");
  const invalid = (message = "Confira os dados e tente de novo.") =>
    Response.json({ message }, { status: 400 });
  if (
    req.headers.get("origin") !== origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return invalid();
  const result = form.safeParse(await req.json().catch(() => null));
  if (!result.success) return invalid();
  const { email, password, mode, remember } = result.data;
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
    const { data } = await db.auth.getUser();
    if (
      !data.user ||
      password.length < 8 ||
      (await db.auth.updateUser({ password })).error
    )
      return invalid("Confira a nova senha ou solicite outro link.");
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
  } else {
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
          : "Não foi possível enviar o link. O envio de e-mails pode estar limitado nesta prévia.",
      );
  }
  return Response.json({});
}
