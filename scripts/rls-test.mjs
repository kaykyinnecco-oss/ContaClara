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
