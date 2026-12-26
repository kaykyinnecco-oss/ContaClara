import { z } from "zod";
import { account, planPrices } from "@/lib/backend";
import { salesEnabled } from "@/lib/payments";
import { siteOrigin } from "@/lib/auth-origin";
import { limited } from "@/lib/access";
import { checkout, refresh } from "@/lib/billing";
const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("checkout"),
    cycle: z.enum(["solar-monthly", "solar-annual"]),
  }),
  z.strictObject({ action: z.literal("refresh") }),
  z.strictObject({ action: z.literal("cancel"), ref: z.uuid() }),
]);
export async function POST(req: Request) {
  const origin = siteOrigin(req.headers.get("host"));
  const reject = (status: number) => Response.json({ ok: false }, { status });
  if (
    req.headers.get("origin") !== origin ||
    req.headers.get("host") !== new URL(origin).host ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reject(403);
  if (Number(req.headers.get("content-length")) > 1024) return reject(413);
  const parsed = command.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reject(400);
  const user = await account();
  if (!user) return reject(401);
  if (user.owner || user.local || !user.email) return reject(403);
  const cmd = parsed.data;
  if (limited("billing:" + cmd.action + ":" + user.id)) return reject(429);
  try {
    if (cmd.action === "checkout") {
      if (!salesEnabled) return reject(403);
      if (user.paid) return reject(409);
      const prices = await planPrices();
      if (!prices) return reject(503);
      const plan =
        cmd.cycle === prices.annual.id ? prices.annual : prices.monthly;
      const url = await checkout(
        user.id,
        user.email,
        plan.id,
        plan.cycleCents,
        origin,
      );
      return Response.json({ url });
    }
    await refresh(
      user.id,
      cmd.action === "cancel",
      cmd.action === "cancel" ? cmd.ref : undefined,
    );
    return Response.json({ active: !!(await account())?.paid });
  } catch {
    return reject(503);
  }
}
