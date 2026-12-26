// Local HTTP contract fixture for Supabase Auth, never used by the application.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { catalogPrice, checkPlans } from "./plans.mjs";
let plans = catalogPrice;
const base = "http://localhost:3194";
const user = {
  email: "conta@example.invalid",
  id: randomUUID(),
  email_confirmed_at: new Date().toISOString(),
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
};
const typography = process.argv.includes("--typography")
  ? await import("./typography.mjs")
  : null;
const log = [];
const commercial = process.argv.includes("--commercial");
let enabled = false;
let failedDelivery = false;
let writes = 0;
const api = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  log.push(url);
  const p = url.pathname;
  res.setHeader("Content-Type", "application/json");
  const respond = (obj) => res.end(JSON.stringify(obj));
  if (p === "/auth/v1/recover" && failedDelivery) {
    res.statusCode = 400;
    return respond({ message: "delivery error" });
  }
  if (p === "/auth/v1/token" || p === "/auth/v1/verify")
    return respond({
      user,
      token_type: "bearer",
      access_token: randomUUID(),
      refresh_token: randomUUID(),
      expires_in: 3600,
    });
  if (p === "/auth/v1/user" || p === "/auth/v1/signup") return respond(user);
  if (p === "/rest/v1/rpc/billing_command") return respond(null);
  if (p === "/rest/v1/rpc/check_owner_access") return respond(enabled);
  if (typography && typography.fixture(req, url, respond)) return;
  if (p === "/rest/v1/summaries" && req.method !== "GET") writes++;
  if (
    [
      "/rest/v1/summaries",
      "/rest/v1/tariff_rules",
      "/rest/v1/energy_catalog",
    ].includes(p)
  )
    return respond([]);
  if (p === "/rest/v1/subscriptions") return respond([]);
  if (p === "/rest/v1/plans") return respond(plans);
  return respond({});
});
await new Promise((r) => api.listen(0, "127.0.0.1", r));
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3194"],
  {
    env: {
      ...process.env,
      ...(commercial
        ? {
            CC_SALES_ENABLED: "true",
            CC_BILLING_KEY: randomUUID(),
            MP_ACCESS_TOKEN: randomUUID(),
            MP_WEBHOOK_SECRET: randomUUID(),
            CC_SITE_URL: " ",
          }
        : {}),
      VERCEL_ENV: "production",
      SUPABASE_URL: "http://127.0.0.1:" + api.address().port,
      SUPABASE_PUBLISHABLE_KEY: randomUUID(),
    },
    stdio: "ignore",
  },
);
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
});
async function testAuth() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(6000);
  const click = (s) =>
    page.getByRole("button", { name: s, exact: true }).click();
  const fill = async () => {
    await page.locator("input[name=email]").fill(user.email);
    await page.locator("input[name=password]").fill(randomUUID());
  };
  for (let i = 0; i < 30; i++) {
    try {
      await fetch(base + "/api/data");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  if (commercial) {
    for (const [id, label] of [
      ["annual", "anual"],
      ["monthly", "mensal"],
    ]) {
      await page.context().clearCookies();
      await page.goto(base + "/entrar?plano=solar-" + id);
      await fill();
      await click("Criar conta");
      await page.getByText("Confira seu e-mail").waitFor();
      await page.goto(base + "/auth/callback?code=" + randomUUID());
      await page.getByText("Confirme o plano " + label).waitFor();
      await page.screenshot({
        path: "tmp/confirm-" + id + ".png",
        fullPage: true,
      });
      assert.equal((await page.request.get(base + "/api/data")).status(), 403);
      assert.equal(
        (
          await page.request.post(base + "/api/assinatura", {
            headers: { origin: base },
            data: { action: "checkout", cycle: "solar-" + id, cents: 1 },
          })
        ).status(),
        400,
      );
    }
    console.log("OK signup + PKCE + confirmed plan + unpaid and price guards");
    return;
  }
  if (typography) {
    enabled = true;
    return typography.check(browser, base, user.email);
  }
  await page.goto(base + "/?monthly_cents=1&annual_cents=12");
  await checkPlans(page);
  assert.ok(
    log.some(
      (url) =>
        url.pathname === "/rest/v1/plans" &&
        url.searchParams.get("select") === "monthly_cents,annual_cents" &&
        url.searchParams.get("id") === "eq.solar",
    ),
  );
  for (const invalid of [
    { monthly_cents: 990 },
    { monthly_cents: 0, annual_cents: 11880 },
  ]) {
    plans = invalid;
    await page.goto(base + "/");
    await page.locator("#plano .cycles").waitFor({ state: "detached" });
    assert.doesNotMatch(await page.locator("#plano").innerText(), /R\$/);
    assert.equal(
      await page.locator("#plano a").getAttribute("href"),
      "/entrar",
    );
  }
  plans = catalogPrice;
  await page.locator("#plano a").click();
  await page.waitForURL("**/entrar");
  const fixtureToken = [
    { alg: "HS256", typ: "JWT" },
    { sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 },
    randomUUID(),
  ]
    .map((v) => Buffer.from(JSON.stringify(v)).toString("base64url"))
    .join(".");
  const access = { access_token: fixtureToken, refresh_token: randomUUID() };
  const invite = () =>
    page.request.post(base + "/api/invite", {
      headers: { origin: base },
      data: access,
    });
  enabled = true;
  user.email_confirmed_at = null;
  assert.equal((await invite()).status(), 403);
  user.email_confirmed_at = new Date().toISOString();
  await page.goto(base + "/entrar?nova=1");
  await page.getByText("Recuperar senha", { exact: true }).waitFor();
  await page.goto(base + "/entrar");
  await page.getByText("Esqueci minha senha").waitFor();
  await page.goto(
    base + "/entrar#" + new URLSearchParams({ ...access, type: "recovery" }),
  );
  await page.waitForURL("**/entrar?nova=1");
  assert.equal(await page.evaluate(() => location.hash), "");
  {
    const next = randomUUID();
    await page.locator("input[name=password]").fill(next);
    await page.locator("input[name=confirm]").fill(next);
    await click("Criar nova senha");
  }
  await page.waitForURL("**/app");
  const home = () => page.getByText("Escolher fatura em PDF").waitFor();
  await home();
  const post = async (action, origin = base) =>
    page.request.post(base + "/api/data", {
      headers: { origin },
      data: { action },
    });
  assert.equal((await post("example")).status(), 400);
  assert.equal(
    (await post("history", "https://invalid.example")).status(),
    403,
  );
  assert.equal((await post("history")).status(), 200);
  for (const [payload, expected] of [
    [{ action: "analyze", bill: { total: 12000 } }, 200],
    [{ action: "analyze", bill: { total: 12000 }, save: true }, 400],
    [{ action: "save", bill: { total: 12000 }, replace: false }, 400],
  ])
    assert.equal(
      (
        await page.request.post(base + "/api/data", {
          headers: { origin: base },
          data: payload,
        })
      ).status(),
      expected,
    );
  assert.equal(writes, 0);
  await page.reload();
  await home();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await home();
  const received = await page.evaluate(async () => {
    const data = new FormData();
    data.set(
      "fatura",
      new File(["%PDF-1.4"], "test.pdf", { type: "application/pdf" }),
    );
    const r = await fetch("/receber", { method: "POST", body: data });
    const key = new URL(r.url).searchParams.get("receber");
    const get = () =>
      new Promise((resolve) => {
        const c = new MessageChannel();
        c.port1.onmessage = (e) => resolve(e.data?.size || 0);
        navigator.serviceWorker.controller.postMessage({ key }, [c.port2]);
      });
    return [await get(), await get()];
  });
  assert.deepEqual(received, [8, 0]);
  await page.context().setOffline(true);
  await page.goto(base + "/app");
  await page.getByText("Sem conexão", { exact: true }).waitFor();
  await page.context().setOffline(false);
  await page.reload();
  await home();
  await page.evaluate(async () => {
    for (const reg of await navigator.serviceWorker.getRegistrations())
      await reg.unregister();
  });
  await page.reload();
  await home();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await click("Meu acesso");
  await click("Sair");
  await page.waitForURL("**/entrar");
  assert.equal((await page.request.get(base + "/api/data")).status(), 401);
  await page.goBack();
  assert.equal(await page.locator(".upload").count(), 0);
  await page.goto(base + "/entrar");
  assert.equal(
    (
      await page.request.post(base + "/api/auth", {
        headers: { origin: base },
        data: {
          mode: "signup",
          email: user.email,
          password: randomUUID(),
          remember: false,
        },
      })
    ).status(),
    403,
  );
  enabled = false;
  await fill();
  await click("Entrar");
  await page.waitForURL("**/assinatura");
  assert.equal((await post("history")).status(), 403);
  await page.context().clearCookies();
  await page.goto(base + "/entrar");
  enabled = true;
  await fill();
  await page.getByRole("checkbox").check();
  await click("Entrar");
  await home();
  assert.ok(
    (await page.context().cookies()).some(
      (c) => c.name.startsWith("sb-") && c.httpOnly && c.expires > 0,
    ),
  );
  enabled = false;
  for (const action of ["history", "analyze", "save", "catalog", "remove"])
    assert.equal((await post(action)).status(), 403);
  await page.reload();
  await page.waitForURL("**/assinatura");
  enabled = true;
  await page.context().clearCookies();
  await page.goto(base + "/app");
  await page.waitForURL("**/entrar");
  await click("Esqueci minha senha");
  await page.locator("input[name=email]").fill(user.email);
  await click("Enviar link");
  await page.getByText("Confira seu e-mail").waitFor();
  const link = log
    .find((x) => x.pathname === "/auth/v1/recover")
    .searchParams.get("redirect_to");
  assert.equal(link, base + "/auth/callback?recuperar=1");
  assert.ok(
    (await page.context().cookies()).some(
      (c) => c.name.includes("code-verifier") && c.httpOnly,
    ),
  );
  await page.setViewportSize({ width: 360, height: 820 });
  await page.goto(link + "&code=" + randomUUID());
  {
    const next = randomUUID();
    await page.locator("input[name=password]").fill(next);
    await page.locator("input[name=confirm]").fill(next);
    await click("Criar nova senha");
  }
  await page.waitForURL("**/app");
  await home();
  await click("Meu acesso");
  await click("Sair");
  await page.waitForURL("**/entrar");
  await page.goto(base + "/auth/callback?recuperar=1&error=access_denied");
  await page.getByText(/Esse link venceu/).waitFor();
  assert.equal(await page.locator("input[name=password]").count(), 0);
  failedDelivery = true;
  await page.locator("input[name=email]").fill(user.email);
  await click("Enviar link");
  await page
    .getByText(/Confira o e-mail e tente novamente em alguns minutos/)
    .waitFor();
  assert.ok(
    await page.getByRole("button", { name: "Enviar link" }).isEnabled(),
  );
  console.log(
    "OK contrato local de recuperação, cadastro bloqueado, login, PWA, revogação, bloqueio, saída e recuperação",
  );
}
try {
  await testAuth();
} finally {
  await browser.close();
  server.kill();
  api.close();
}
