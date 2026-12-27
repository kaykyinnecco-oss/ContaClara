// Embedded, disposable PostgreSQL only. No network client or connection string.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const db = new PGlite();
const root = "supabase/migrations/";
const [owner, other, sa, sb] = Array.from({ length: 4 }, () => randomUUID());
try {
  await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$ select current_setting('request.jwt.claims',true)::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
grant usage on schema auth to authenticated;
insert into auth.users values ('${owner}','owner@example.invalid',now()), ('${other}','other@example.invalid',now());
insert into auth.sessions values ('${sa}','${owner}'), ('${sb}','${other}');`);
  for (const file of readdirSync(root)
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(readFileSync(root + file, "utf8"));
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    assert.deepEqual(
      (
        await db.query(
          "select monthly_cents, annual_cents from public.plans where id='solar'",
        )
      ).rows,
      [{ monthly_cents: 1490, annual_cents: 11880 }],
    );
    await assert.rejects(
      db.query("update public.plans set annual_cents=12000"),
      (e) => e.code === "42501",
    );
    await db.exec("reset role");
  }
  for (const invalid of ["0", "null", "11881", "17880"]) {
    await assert.rejects(
      db.query(
        "update public.plans set annual_cents=" + invalid + " where id='solar'",
      ),
      (e) => e.code === "23514",
    );
  }
  const guardKey = randomUUID() + randomUUID();
  await db.query(
    "insert into cc_private.auth_config(digest) values(sha256(convert_to($1,'UTF8')))",
    [guardKey],
  );
  await db.exec("set role anon");
  const limit = async (kind) =>
    (
      await db.query(
        "select public.auth_guard($1,repeat('a',64),repeat('b',64)) as delay",
        [kind],
      )
    ).rows[0].delay;
  await assert.rejects(limit("send"));
  await db.exec(
    "set request.headers='" + JSON.stringify({ "x-cc-auth": guardKey }) + "'",
  );
  assert.equal(await limit("send"), 0);
  assert.ok((await limit("send")) > 0);
  for (let i = 0; i < 6; i++) assert.equal(await limit("verify"), 0);
  assert.ok((await limit("verify")) > 0);
  await db.exec(
    "reset role;update cc_private.auth_limits set until_at=now();set role anon",
  );
  assert.equal(await limit("send"), 0);
  await db.exec("reset role");
  const key = randomUUID() + randomUUID();
  await db.query(
    "insert into cc_private.billing_credentials(key_hash) values(sha256(convert_to($1,'UTF8')))",
    [key],
  );
  await db.exec("set role anon");
  const command = async (action, input) =>
    (
      await db.query("select public.billing_command($1,$2::jsonb) as result", [
        action,
        JSON.stringify(input),
      ])
    ).rows[0].result;
  await assert.rejects(command("health", {}));
  await db.exec(
    "set request.headers='" + JSON.stringify({ "x-cc-billing": key }) + "'",
  );
  const choice = { customer: other, cycle: "solar-annual", cents: 11880 };
  await assert.rejects(command("reserve", { ...choice, cents: 990 }));
  const order = await command("reserve", choice);
  assert.ok(order.fresh);
  assert.equal((await command("reserve", choice)).fresh, false);
  assert.deepEqual(await command("batch", {}), [order.ref]);
  assert.deepEqual(await command("batch", {}), []);
  const event = {
    ref: order.ref,
    provider_id: "fixture",
    state: "authorized",
    modified: new Date().toISOString(),
    receipts: [],
  };
  assert.equal((await command("sync", event)).paid_until, null);
  const item = {
    invoice: "1",
    payment: "2",
    modified: event.modified,
    due: new Date(Date.now() - 3600000).toISOString(),
    result: "paid",
  };
  const paid = { ...event, receipts: [item] };
  const end = (await command("sync", paid)).paid_until;
  assert.ok(Date.parse(end) > Date.now() + 360 * 86400000);
  assert.equal((await command("sync", paid)).paid_until, end);
  await command("sync", {
    ...event,
    receipts: [{ ...item, result: "reversed" }],
  });
  assert.equal((await command("sync", paid)).paid_until, null);
  await command("sync", { ...event, state: "cancelled" });
  for (const annual of [false, true]) {
    const o = await command(
      "reserve",
      annual ? choice : { ...choice, cycle: "solar-monthly", cents: 1490 },
    );
    assert.ok(o.fresh);
    const months = annual ? 12 : 1;
    await db.exec("reset role");
    await db.query(
      "update cc_private.mp_orders set created=now()-make_interval(months=>$1)-interval '2 days' where ref=$2",
      [months, o.ref],
    );
    const first = (
      await db.query(
        "select now()-make_interval(months=>$1)-interval '1 day' as d",
        [months],
      )
    ).rows[0].d;
    await db.exec("set role anon");
    const base = { ...event, ref: o.ref, provider_id: randomUUID() };
    const charge = async (due, result = "paid") =>
      command("sync", {
        ...base,
        receipts: [
          {
            ...item,
            payment: randomUUID(),
            invoice: randomUUID(),
            due,
            result,
          },
        ],
      });
    assert.ok(Date.parse((await charge(first)).paid_until) < Date.now());
    assert.ok(
      Date.parse((await charge(item.due, "rejected")).paid_until) < Date.now(),
    );
    const renewed = await charge(item.due);
    assert.ok(
      Date.parse(renewed.paid_until) >
        Date.now() + (annual ? 360 : 26) * 86400000,
    );
    assert.equal(
      (await command("sync", { ...base, state: "cancelled" })).paid_until,
      renewed.paid_until,
    );
    assert.equal(
      (await command("sync", { ...base, modified: first })).state,
      "cancelled",
    );
    await assert.rejects(command("reserve", choice));
    await db.exec(
      `reset role;set role authenticated;set request.jwt.claims='${JSON.stringify({ sub: other, session_id: sb })}'`,
    );
    assert.equal(
      (await db.query("select user_id,status,ends_at from subscriptions")).rows
        .length,
      1,
    );
    await db.exec(
      "reset role;update cc_private.mp_receipts set result='reversed';set role anon",
    );
    await command("sync", { ...base, state: "cancelled" });
  }
  await db.exec("reset role");
  const login = (sub, session_id) =>
    db.exec(
      `reset role;set role authenticated;set request.jwt.claims='${JSON.stringify({ sub, session_id })}'`,
    );
  const can = async () =>
    (await db.query("select public.check_owner_access() ok")).rows[0].ok;
  const rows = async () =>
    (await db.query("select month from summaries")).rows.length;
  await login(owner, sa);
  assert.equal(await can(), false);
  await db.exec(
    `reset role;insert into cc_private.owner_access(account_id,email_digest,enabled)select id,sha256(convert_to(email,'UTF8')),true from auth.users where id='${owner}'`,
  );
  await login(owner, sa);
  assert.ok(await can());
  const insert =
    "insert into summaries(unit_hash,month,fields) values (repeat('b',64),'2026-12-01','{}')";
  await db.exec(insert);
  assert.equal(await rows(), 1);
  await login(other, sb);
  assert.equal(await can(), false);
  assert.equal(await rows(), 0);
  for (const q of [
    insert,
    "update cc_private.owner_access set enabled=true",
    "update subscriptions set status='active'",
    "select public.ingest_aneel('{}')",
  ])
    await assert.rejects(db.query(q), (e) => e.code === "42501");
  for (const q of ["update summaries set fields='{}'", "delete from summaries"])
    assert.equal((await db.query(q)).affectedRows, 0);
  await login(owner, sb);
  assert.equal(await can(), false);
  await login(owner, sa);
  assert.equal(await rows(), 1);
  await db.exec(
    "reset role;update cc_private.owner_access set enabled=false;set role authenticated",
  );
  assert.equal(await can(), false);
  assert.equal(await rows(), 0);
  await assert.rejects(db.query(insert));
  console.log(
    "OK PostgreSQL isolado. Vínculo, sessão cruzada, leitura, escrita, privilégios e revogação",
  );
} finally {
  await db.close();
}
