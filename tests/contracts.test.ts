import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
test("Sem novas vendas: cancelamento confirmado, falha, consulta externa e recuperação", async (t) => {
  const env = {
    SUPABASE_URL: "http://localhost:54321",
    SUPABASE_PUBLISHABLE_KEY: randomUUID(),
    CC_BILLING_KEY: randomUUID(),
    MP_ACCESS_TOKEN: randomUUID(),
    CC_SALES_ENABLED: "false",
  };
  Object.assign(process.env, env);
  const { refresh, recoverBatch, checkout } = await import("../lib/billing");
  const ref = randomUUID(),
    customer = randomUUID();
  const o = {
    ref,
    customer,
    cycle: "solar-monthly",
    cents: 1490,
    provider_id: "contract",
    state: "authorized",
  };
  const now = new Date().toISOString();
  let status = "authorized",
    confirm = false,
    offline = false,
    puts = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: Request | string, init: RequestInit = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url);
      const answer = (value: unknown) => Response.json(value);
      if (url.hostname === "localhost") {
        const { action, input: data } = JSON.parse(String(init.body));
        if (action === "batch") return answer([ref]);
        if (action === "sync") o.state = data.state;
        return answer(o);
      }
      assert.equal(url.hostname, "api.mercadopago.com");
      if (offline) throw Error("timeout");
      if (url.pathname === "/users/me")
        return answer({ id: 1, site_id: "MLB" });
      if (url.pathname === "/authorized_payments/search")
        return answer({ results: [] });
      assert.equal(url.pathname, "/preapproval/contract");
      if (init.method === "PUT") {
        puts++;
        assert.equal(JSON.parse(String(init.body)).status, "cancelled");
        if (confirm) status = "cancelled";
        return answer({ status: "cancelled" });
      }
      return answer({
        id: "contract",
        collector_id: 1,
        status,
        external_reference: ref,
        last_modified: now,
        auto_recurring: {
          frequency: 1,
          frequency_type: "months",
          currency_id: "BRL",
          transaction_amount: 14.9,
        },
      });
    },
  );
  await assert.rejects(
    checkout(
      customer,
      "x@example.invalid",
      "solar-monthly",
      1490,
      "https://example.invalid",
    ),
  );
  await assert.rejects(refresh(customer, true, randomUUID()));
  assert.equal(puts, 0);
  await assert.rejects(refresh(customer, true, ref));
  assert.equal(o.state, "authorized");
  confirm = true;
  assert.equal((await refresh(customer, true, ref))?.state, "cancelled");
  assert.equal(puts, 2);
  o.state = "authorized";
  offline = true;
  assert.equal((await recoverBatch())[0].status, "rejected");
  offline = false;
  assert.equal((await recoverBatch())[0].status, "fulfilled");
  assert.equal(o.state, "cancelled");
  assert.equal(puts, 2);
});
