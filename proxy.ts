import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
export async function proxy(req: NextRequest) {
  let response = NextResponse.next({ request: req });
  const db = createServerClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll(items, headers) {
          for (const { name, value } of items) req.cookies.set(name, value);
          response = NextResponse.next({ request: req });
          for (const { name, value, options } of items)
            response.cookies.set(name, value, {
              ...options,
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              ...(!req.cookies.has("cc-remember") && value
                ? { maxAge: undefined, expires: undefined }
                : {}),
            });
          for (const [key, val] of Object.entries(headers))
            response.headers.set(key, val);
        },
      },
    },
  );
  await db.auth.getClaims();
  return response;
}
export const config = { matcher: ["/app", "/entrar", "/assinatura"] };
