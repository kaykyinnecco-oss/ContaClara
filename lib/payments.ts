// Server-only feature switch. Never infer permission from a query string.
export const salesEnabled =
  process.env.CC_SALES_ENABLED === "true" &&
  Boolean(
    process.env.MP_ACCESS_TOKEN &&
    process.env.MP_WEBHOOK_SECRET &&
    process.env.CC_BILLING_KEY &&
    process.env.CC_SITE_URL,
  );
export type Cycle = "solar-monthly" | "solar-annual";
export function cycleId(s: unknown): Cycle | undefined {
  return s === "solar-monthly" || s === "solar-annual" ? s : undefined;
}
