import { recoverBatch } from "@/lib/billing";
export const maxDuration = 120;
export async function GET(req: Request) {
  const key = process.env.CRON_SECRET;
  if (!key || req.headers.get("authorization") !== "Bearer " + key)
    return new Response(null, { status: 401 });
  let checked = 0,
    failed = 0;
  const stop = Date.now() + 75000;
  do {
    const results = await recoverBatch();
    checked += results.length;
    failed += results.filter((r) => r.status === "rejected").length;
    if (results.length < 8) break;
  } while (Date.now() < stop);
  return Response.json({ checked, failed }, { status: failed ? 503 : 200 });
}
