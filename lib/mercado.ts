import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Cycle } from "./payments";

export type Order = {
  ref: string;
  customer: string;
  cycle: Cycle;
  cents: number;
  provider_id: string | null;
  state:
    "creating" | "failed" | "pending" | "authorized" | "paused" | "cancelled";
  next_charge: string | null;
  paid_until: string | null;
  payment: "pending" | "paid" | "reversed" | "rejected" | null;
  fresh: boolean;
};
const id = z
  .union([
    z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
    z.number().int().positive(),
  ])
  .transform(String);
const date = z.string().refine((s) => Number.isFinite(Date.parse(s)));
const amount = z
  .union([z.number(), z.string()])
  .transform(String)
  .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/))
  .transform((n) => Math.round(Number(n) * 100));
export const agreementSchema = z.object({
  id,
  collector_id: id,
  external_reference: z.string(),
  status: z.enum(["authorized", "pending", "cancelled", "paused"]),
  auto_recurring: z.object({
    frequency: z.number(),
    frequency_type: z.string(),
    transaction_amount: amount,
    currency_id: z.string(),
    free_trial: z.unknown().nullish(),
  }),
  last_modified: date,
  next_payment_date: date.nullish(),
  init_point: z.string().nullish(),
});
export const invoiceSchema = z.object({
  id,
  preapproval_id: id,
  external_reference: z.string().nullish(),
  transaction_amount: amount,
  currency_id: z.string(),
  debit_date: date,
  payment: z.object({ id: id.nullish() }).nullish(),
});
export const paymentSchema = z.object({
  id,
  collector_id: id,
  external_reference: z.string().nullish(),
  transaction_amount: amount,
  currency_id: z.string(),
  status: z.string(),
  status_detail: z.string().nullish(),
  live_mode: z.boolean(),
  transaction_amount_refunded: amount.nullish(),
  date_last_updated: date,
  date_approved: date.nullish(),
});
type Agreement = z.infer<typeof agreementSchema>;
export type Invoice = z.infer<typeof invoiceSchema>;

export function validSignature(
  headers: Headers,
  resource: string,
  secret: string,
  now = Date.now(),
) {
  const requestId = headers.get("x-request-id");
  const raw = headers.get("x-signature");
  if (
    !secret ||
    !requestId ||
    !/^[\w-]{1,150}$/.test(requestId) ||
    !raw ||
    !id.safeParse(resource).success
  )
    return false;
  const parts = raw.split(",").map((v) => v.trim());
  const ts = parts.filter((p) => p.startsWith("ts=")),
    mac = parts.filter((p) => p.startsWith("v1="));
  if (
    ts.length !== 1 ||
    mac.length !== 1 ||
    !/^ts=\d{10}(\d{3})?$/.test(ts[0]) ||
    !/^v1=[\da-f]{64}$/i.test(mac[0])
  )
    return false;
  const t = ts[0].slice(3);
  if (Math.abs(now - Number(t) * (t.length === 10 ? 1000 : 1)) > 300000)
    return false;
  const manifest =
    "id:" +
    resource.toLowerCase() +
    ";request-id:" +
    requestId +
    ";ts:" +
    t +
    ";";
  return timingSafeEqual(
    createHmac("sha256", secret).update(manifest).digest(),
    Buffer.from(mac[0].slice(3), "hex"),
  );
}
export function recurring(order: Order, email: string, origin: string) {
  const annual = order.cycle === "solar-annual";
  return {
    reason: "Conta Clara – Plano " + (annual ? "anual" : "mensal"),
    external_reference: order.ref,
    payer_email: email,
    back_url: origin + "/assinatura?retorno=1",
    auto_recurring: {
      frequency: annual ? 12 : 1,
      frequency_type: "months",
      transaction_amount: order.cents / 100,
      currency_id: "BRL",
    },
    status: "pending",
  };
}
export function hosted(url?: string | null) {
  if (!url) throw Error("missing checkout");
  const u = new URL(url);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    ![
      "www.mercadopago.com.br",
      "www.mercadopago.com",
      "mercadopago.com.br",
    ].includes(u.hostname) ||
    !u.pathname.startsWith("/subscriptions/")
  )
    throw Error("invalid destination");
  return u.href;
}
export function verifyAgreement(o: Order, a: Agreement, merchant: string) {
  const rate = a.auto_recurring;
  if (
    a.collector_id !== merchant ||
    a.external_reference !== o.ref ||
    (o.provider_id && o.provider_id !== a.id) ||
    rate.frequency !== (o.cycle === "solar-annual" ? 12 : 1) ||
    rate.frequency_type !== "months" ||
    rate.currency_id !== "BRL" ||
    rate.transaction_amount !== o.cents ||
    rate.free_trial != null
  )
    throw Error("contract mismatch");
}
export function receipt(
  o: Order,
  a: Agreement,
  i: Invoice,
  p: z.infer<typeof paymentSchema>,
) {
  if (
    i.preapproval_id !== a.id ||
    i.payment?.id !== p.id ||
    p.collector_id !== a.collector_id ||
    !p.live_mode ||
    [i, p].some(
      (x) =>
        x.currency_id !== "BRL" ||
        x.transaction_amount !== o.cents ||
        (x.external_reference && x.external_reference !== o.ref),
    )
  )
    throw Error("payment mismatch");
  const reversed =
    !!p.transaction_amount_refunded ||
    ["refunded", "charged_back", "in_mediation", "cancelled"].includes(
      p.status,
    );
  const approved =
    p.status === "approved" &&
    p.status_detail === "accredited" &&
    p.date_approved &&
    Date.parse(p.date_approved) <= Date.now();
  return {
    payment: p.id,
    invoice: i.id,
    modified: p.date_last_updated,
    due: i.debit_date,
    result: reversed
      ? "reversed"
      : approved
        ? "paid"
        : p.status === "rejected"
          ? "rejected"
          : "pending",
  };
}
