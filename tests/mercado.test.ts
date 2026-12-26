import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import {
  validSignature,
  recurring,
  hosted,
  verifyAgreement,
  receipt,
  type Order,
} from "../lib/mercado";
test("Notificação exige assinatura válida, recurso correto e horário recente", () => {
  const secret = randomUUID(),
    ts = Math.floor(Date.now() / 1000);
  const mac = createHmac("sha256", secret)
    .update("id:abc;request-id:uuid;ts:" + ts + ";")
    .digest("hex");
  const h = new Headers({
    "x-request-id": "uuid",
    "x-signature": "ts=" + ts + ",v1=" + mac,
  });
  assert.ok(validSignature(h, "ABC", secret));
  assert.ok(!validSignature(h, "xyz", secret));
  assert.ok(!validSignature(h, "ABC", secret, Date.now() + 360000));
  assert.ok(!validSignature(h, "ABC", randomUUID()));
  assert.throws(() => hosted("https://example.org/subscriptions/"));
});
test("Recorrência integral sem teste e rejeição de preço ou titular divergente", () => {
  const o = { cycle: "solar-annual", ref: randomUUID(), cents: 11880 } as Order;
  const payload = recurring(o, "buyer@example.invalid", "https://example.org");
  assert.deepEqual(payload.auto_recurring, {
    frequency: 12,
    frequency_type: "months",
    currency_id: "BRL",
    transaction_amount: 118.8,
  });
  assert.equal(
    recurring({ ...o, cycle: "solar-monthly", cents: 1490 }, "a", "b")
      .auto_recurring.frequency,
    1,
  );
  const a = {
    id: "a",
    external_reference: o.ref,
    status: "authorized" as const,
    collector_id: "1",
    last_modified: "",
    auto_recurring: { ...payload.auto_recurring, transaction_amount: 11880 },
  };
  verifyAgreement(o, a, "1");
  assert.throws(() => verifyAgreement(o, a, "2"));
  const invoice = {
    id: "b",
    payment: { id: "c" },
    transaction_amount: 11880,
    currency_id: "BRL",
    debit_date: "",
    preapproval_id: "a",
  };
  const p = {
    id: "c",
    collector_id: "1",
    transaction_amount: 11880,
    currency_id: "BRL",
    status: "pending",
    date_last_updated: "",
    live_mode: true,
  };
  for (const [status, result] of Object.entries({
    approved: "paid",
    rejected: "rejected",
    pending: "pending",
    in_mediation: "reversed",
    charged_back: "reversed",
    refunded: "reversed",
  })) {
    assert.equal(
      receipt(o, a, invoice, {
        ...p,
        status,
        date_approved: new Date().toISOString(),
        status_detail:
          status === "rejected" ? "cc_rejected_card_expired" : "accredited",
      }).result,
      result,
    );
  }
  assert.equal(receipt(o, a, invoice, p).result, "pending");
  assert.throws(() =>
    receipt(o, a, invoice, { ...p, transaction_amount: 990 }),
  );
  assert.throws(() => receipt(o, a, invoice, { ...p, live_mode: false }));
  assert.equal(
    receipt(o, a, invoice, { ...p, transaction_amount_refunded: 1 }).result,
    "reversed",
  );
});
