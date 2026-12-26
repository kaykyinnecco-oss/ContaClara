import { validSignature } from "@/lib/mercado";
import { reconcile } from "@/lib/billing";
export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = q.get("data.id") ?? "";
  if (
    q.getAll("data.id").length !== 1 ||
    !validSignature(req.headers, id, process.env.MP_WEBHOOK_SECRET ?? "")
  )
    return new Response(null, { status: 401 });
  if (Number(req.headers.get("content-length")) > 32768)
    return new Response(null, { status: 413 });
  const data = await req.json().catch(() => null);
  if (
    !data?.data ||
    String(data.data.id) !== id ||
    typeof data.type !== "string" ||
    (q.has("type") && q.get("type") !== data.type)
  )
    return new Response(null, { status: 400 });
  if (data.live_mode === false) return new Response(null, { status: 200 });
  try {
    await reconcile(data.type, id);
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
