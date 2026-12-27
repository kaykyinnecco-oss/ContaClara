import { codes, guard, sender, allowChange, canChange } from "@/lib/auth-flow";
import { salesEnabled, cycleId } from "@/lib/payments";
import { siteOrigin } from "@/lib/auth-origin";
import { account, backend } from "@/lib/backend";
import { cookies } from "next/headers";
import { z } from "zod";
const form = z.object({
  mode: z.enum([
    "login",
    "signup",
    "reset",
    "change",
    "logout",
    "verify",
    "resend",
  ]),
  token: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  purpose: z.enum(["signup", "recovery"]).optional(),
  email: z.string().max(254),
  password: z.string().max(256),
  remember: z.boolean(),
  cycle: z.enum(["solar-annual", "solar-monthly"]).optional(),
});
export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch {
    return Response.json(
      {
        message:
          "Não foi possível conectar. Aguarde um momento e tente novamente.",
      },
      { status: 503 },
    );
  }
}
async function handle(req: Request) {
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
  const { purpose, token } = result.data;
  if ((mode === "verify" || mode === "resend") && (!codes || !purpose))
    return invalid("Atualize a página para continuar.");
  if (!["logout", "change"].includes(mode)) {
    if (!z.email().safeParse(email).success)
      return invalid("Confira seu e-mail.");
    if (mode === "signup" && password.length < 8)
      return invalid("Use 8 caracteres ou mais.");
    const delay = await guard(
      req,
      email,
      mode === "verify" ? "verify" : mode === "login" ? "login" : "send",
    );
    if (delay)
      return Response.json(
        {
          message:
            "Muitas tentativas. Aguarde " +
            (delay <= 60
              ? delay + " segundos"
              : Math.ceil(delay / 60) + " minutos") +
            " e tente novamente.",
          retry: delay,
        },
        { status: 429, headers: { "Retry-After": String(delay) } },
      );
  }
  const jar = await cookies();
  const db = await backend(mode === "change" ? undefined : remember);
  if (mode === "logout") {
    jar.delete("cc-recovery");
    jar.delete("cc-cycle");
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
      !(await canChange(
        (await db.auth.getSession()).data.session?.access_token,
      )) ||
      password.length < 8 ||
      (await db.auth.updateUser({ password })).error
    )
      return invalid(
        "Confira a nova senha. Se o prazo venceu, solicite a recuperação novamente.",
      );
    jar.delete("cc-recovery");
    await db.auth.signOut({ scope: codes ? "global" : "others" });
    return Response.json({});
  }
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
  if (mode === "verify" && purpose) {
    if (!token) return invalid("Digite os seis números.");
    const { data, error } = await db.auth.verifyOtp({
      email,
      token,
      type: purpose,
    });
    if (error?.status === 429)
      return invalid("Limite de tentativas atingido. Aguarde alguns minutos.");
    if (error && (error.status === 0 || Number(error.status) >= 500))
      throw Error("offline");
    // Supabase deliberately combines expired, invalid and consumed OTPs.
    if (error?.code === "otp_expired")
      return invalid(
        "Código incorreto, vencido ou já usado. Solicite outro se o prazo de 10 minutos passou.",
      );
    if (error || !data.session || !data.user?.email_confirmed_at)
      return invalid(
        "Código incorreto, vencido ou já usado. Confira os seis números do e-mail mais recente ou solicite outro código.",
      );
    jar.delete("cc-cycle");
    if (purpose === "recovery") await allowChange(data.session.access_token);
    return Response.json({ ok: true });
  }
  if (mode === "login") {
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password,
    });
    if (error?.status === 429)
      return invalid("Muitas tentativas. Aguarde alguns minutos.");
    if (error && (error.status === 0 || Number(error.status) >= 500))
      throw Error("offline");
    if (error)
      return invalid(
        error.code === "email_not_confirmed"
          ? "Confirme o e-mail antes de entrar."
          : "E-mail ou senha incorretos. Confira também se o cadastro foi confirmado.",
      );
    const customer = await account();
    if (!customer) {
      await db.auth.signOut({ scope: "local" });
      return invalid("E-mail ou senha incorretos ou acesso não autorizado.");
    }
    const cycle = cycleId(data.user?.user_metadata?.selected_cycle);
    return Response.json({
      cycle: !customer.paid && salesEnabled ? cycle : undefined,
    });
  } else {
    const selected = cycleId(result.data.cycle);
    if (mode === "signup" && selected)
      jar.set("cc-cycle", selected, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 86400,
      });
    const auth = codes ? sender().auth : db.auth;
    const { error } =
      mode === "resend" && purpose === "signup"
        ? await auth.resend({ email, type: "signup" })
        : mode === "signup"
          ? await auth.signUp({
              email,
              password,
              options: {
                emailRedirectTo: redirectTo,
                data: { selected_cycle: selected },
              },
            })
          : await auth.resetPasswordForEmail(email, {
              redirectTo: redirectTo + "?recuperar=1",
            });
    if (
      error &&
      !["user_already_exists", "email_exists", "user_not_found"].includes(
        error.code ?? "",
      )
    ) {
      if (error.status === 429)
        return Response.json(
          {
            message: "Limite de envios atingido. Tente novamente mais tarde.",
            retry: 60,
          },
          { status: 429 },
        );
      if (error.status === 0) throw Error("offline");
      return invalid(
        "Não foi possível solicitar o envio. Confira o e-mail e tente novamente em alguns minutos.",
      );
    }
  }
  return Response.json({});
}
