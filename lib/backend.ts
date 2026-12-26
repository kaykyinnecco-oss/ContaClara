import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { solarPrices } from "./pricing";
import { accessAllowed } from "./access";
const url = () => process.env.SUPABASE_URL!;
const key = () => process.env.SUPABASE_PUBLISHABLE_KEY!;
export async function planPrices() {
  const { data } = await createClient(url(), key(), {
    auth: { persistSession: false },
  })
    .from("plans")
    .select("monthly_cents,annual_cents")
    .eq("id", "solar")
    .single();
  return solarPrices(data);
}
export async function backend(remember?: boolean, readOnly = false) {
  const jar = await cookies();
  const persistent = remember ?? jar.has("cc-remember");
  return createServerClient(url(), key(), {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(items) {
        if (readOnly) return;
        for (const { name, value, options } of items)
          jar.set(name, value, {
            ...options,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            ...(!persistent && value
              ? { maxAge: undefined, expires: undefined }
              : {}),
          });
      },
    },
  });
}
export async function reviewing() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL ||
    !process.env.LOCAL_REVIEW
  )
    return false;
  return (
    (await headers()).get("host") === "127.0.0.1:3107" &&
    (await cookies()).get("cc-local")?.value === process.env.LOCAL_REVIEW
  );
}
export async function account(readOnly = false) {
  const db = await backend(undefined, readOnly);
  if (await reviewing())
    return { db, id: "local", paid: true, local: true, owner: false };
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  const { data: grant, error } = await db.rpc("check_owner_access");
  const owner = !error && grant === true;
  const subscribed =
    !owner &&
    !!(
      await db
        .from("subscriptions")
        .select("user_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .gt("ends_at", new Date().toISOString())
        .maybeSingle()
    ).data;
  return {
    db,
    id: user.id,
    email: user.email,
    paid: accessAllowed(owner, subscribed),
    local: false,
    owner,
  };
}
