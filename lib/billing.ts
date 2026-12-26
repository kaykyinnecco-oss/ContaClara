import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { salesEnabled, type Cycle } from "./payments";
import {
  agreementSchema,
  invoiceSchema,
  paymentSchema,
  verifyAgreement,
  receipt,
  hosted,
  recurring,
  type Order,
  type Invoice,
} from "./mercado";

export async function ledger(action: string, input: Record<string, unknown>) {
  const secret = process.env.CC_BILLING_KEY;
  if (!secret) throw Error("billing key unavailable");
  const db = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "x-cc-billing": secret } },
    },
  );
  const { data, error } = await db.rpc("billing_command", { action, input });
  if (error) throw Error("ledger unavailable");
  return data as Order | null;
}
class GatewayError extends Error {
  constructor(readonly status: number) {
    super("gateway unavailable");
  }
}
async function mp(path: string, method = "GET", body?: unknown, key?: string) {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) throw Error("gateway unavailable");
  const res = await fetch("https://api.mercadopago.com" + path, {
    method,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      ...(key ? { "X-Idempotency-Key": key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new GatewayError(res.status);
  return res.json() as Promise<unknown>;
}
async function merchant() {
  const me = z
    .object({
      id: z.union([z.string(), z.number().int()]),
      site_id: z.literal("MLB"),
    })
    .parse(await mp("/users/me"));
  return String(me.id);
}
export function current(customer: string) {
  return ledger("current", { customer });
}
async function findAgreement(order: Order) {
  if (order.provider_id)
    return agreementSchema.parse(await mp("/preapproval/" + order.provider_id));
  const { results } = z
    .object({
      results: z.array(
        z.object({
          id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
          external_reference: z.string().nullish(),
        }),
      ),
    })
    .parse(await mp("/preapproval/search?external_reference=" + order.ref));
  const matches = results.filter((r) => r.external_reference === order.ref);
  if (matches.length !== 1) throw Error("pending reconciliation");
  return agreementSchema.parse(await mp("/preapproval/" + matches[0].id));
}
async function invoices(filter: string) {
  return z
    .object({ results: z.array(invoiceSchema) })
    .parse(await mp("/authorized_payments/search?limit=15&" + filter)).results;
}
type Agreement = z.infer<typeof agreementSchema>;
async function sync(
  o: Order,
  a: Agreement,
  specific?: Invoice,
  contractOnly = false,
) {
  verifyAgreement(o, a, await merchant());
  const charges = specific
    ? [specific]
    : contractOnly || a.status === "pending"
      ? []
      : await invoices("preapproval_id=" + a.id);
  const recent = charges
    .filter((i) => i.payment?.id)
    .sort((x, y) => Date.parse(y.debit_date) - Date.parse(x.debit_date))
    .slice(0, 3);
  const receipts = await Promise.all(
    recent.map(async (i) => {
      const payment = paymentSchema.parse(
        await mp("/v1/payments/" + i.payment!.id),
      );
      return receipt(o, a, i, payment);
    }),
  );
  return ledger("sync", {
    ref: o.ref,
    provider_id: a.id,
    state: a.status,
    modified: a.last_modified,
    next_charge: a.next_payment_date ?? null,
    receipts,
  });
}
export async function checkout(
  customer: string,
  email: string,
  cycle: Cycle,
  cents: number,
  origin: string,
) {
  if (!salesEnabled) throw Error("sales disabled");
  const o = await ledger("reserve", { customer, cycle, cents });
  if (
    !o ||
    o.cycle !== cycle ||
    o.cents !== cents ||
    !["creating", "pending"].includes(o.state)
  )
    throw Error("existing agreement");
  let agreement: Agreement;
  if (o.fresh) {
    try {
      agreement = agreementSchema.parse(
        await mp("/preapproval", "POST", recurring(o, email, origin), o.ref),
      );
    } catch (e) {
      // A timeout can mean a successful creation. Never repeat the POST blindly.
      if (e instanceof GatewayError && [400, 401, 403, 422].includes(e.status))
        await ledger("failed", { ref: o.ref });
      throw e;
    }
  } else agreement = await findAgreement(o);
  const saved = await sync(o, agreement, undefined, true);
  if (agreement.status !== "pending" || saved?.state !== "pending")
    throw Error("already submitted");
  return hosted(agreement.init_point);
}
export async function refresh(
  customer: string,
  cancel = false,
  expected?: string,
) {
  const order = await current(customer);
  if (cancel && (!order || order.state === "failed" || order.ref !== expected))
    throw Error("agreement changed");
  if (!order || order.state === "failed") return order;
  let a = await findAgreement(order);
  if (cancel && a.status !== "cancelled") {
    if (order.ref !== expected) throw Error("agreement changed");
    verifyAgreement(order, a, await merchant());
    await mp("/preapproval/" + a.id, "PUT", { status: "cancelled" });
    a = await findAgreement(order);
    if (a.status !== "cancelled") throw Error("not confirmed");
  }
  const saved = await sync(order, a, undefined, cancel);
  if (cancel && saved?.state !== "cancelled") throw Error("not confirmed");
  return saved;
}
export async function reconcile(topic: string, resource: string) {
  let i: Invoice | undefined;
  if (topic === "subscription_authorized_payment") {
    i = invoiceSchema.parse(await mp("/authorized_payments/" + resource));
    if (i.id !== resource) throw Error("wrong invoice");
  } else if (topic === "payment") {
    const list = await invoices("payment_id=" + resource);
    i = list.find((item) => item.payment?.id === resource);
    if (!i) {
      const p = paymentSchema.parse(await mp("/v1/payments/" + resource));
      if (
        p.external_reference &&
        z.uuid().safeParse(p.external_reference).success &&
        (await ledger("lookup", { ref: p.external_reference }))
      )
        throw Error("invoice not ready");
      return;
    }
  } else if (topic !== "subscription_preapproval") return;
  const id = i?.preapproval_id ?? resource;
  const a = agreementSchema.parse(await mp("/preapproval/" + id));
  if (a.id !== id || !z.uuid().safeParse(a.external_reference).success) return;
  const order = await ledger("lookup", { ref: a.external_reference });
  if (order) await sync(order, a, i);
}
export async function recoverBatch() {
  const refs = z.array(z.uuid()).parse(await ledger("batch", {}));
  return Promise.allSettled(
    refs.map(async (ref) => {
      const o = await ledger("lookup", { ref });
      if (o && o.state !== "failed") await sync(o, await findAgreement(o));
    }),
  );
}
