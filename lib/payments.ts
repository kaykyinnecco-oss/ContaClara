export const salesEnabled = false;
export interface Provider {
  createCheckout(userId: string, plan: string): Promise<URL>;
  query(reference: string): Promise<string>;
  renew(reference: string): Promise<void>;
  cancel(reference: string): Promise<void>;
  verify(
    body: Uint8Array,
    headers: Headers,
  ): Promise<{
    id: string;
    provider: string;
    ref: string;
    status: "active" | "past_due" | "pending" | "cancelled";
    start: string;
    end: string;
    occurred: string;
  }>;
}
// The future adapter must claim the event and change the subscription in one transaction.
export interface Ledger {
  applyOnce(
    event: Awaited<ReturnType<Provider["verify"]>>,
  ): Promise<"applied" | "duplicate" | "stale">;
}
export async function webhook(
  body: Uint8Array,
  headers: Headers,
  ledger: Ledger,
  provider?: Provider,
) {
  if (!salesEnabled || !provider) throw Error("Cobrança desativada");
  return ledger.applyOnce(await provider.verify(body, headers));
}
