// Local HTTP contract fixture for Supabase Auth, never used by the application.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = "http://localhost:3194";
const user = {
  email: "conta@example.invalid",
  id: randomUUID(),
  email_confirmed_at: new Date().toISOString(),
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
};
const log = [];
const proof = randomUUID().replaceAll("-", "").repeat(2);
let enabled = false;
let writes = 0;
const api = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  log.push(url);
  const p = url.pathname;
  res.setHeader("Content-Type", "application/json");
  const respond = (obj) => res.end(JSON.stringify(obj));
  if (p === "/auth/v1/token" || p === "/auth/v1/verify")
    return respond({
      user,
      token_type: "bearer",
      access_token: randomUUID(),
      refresh_token: randomUUID(),
      expires_in: 3600,
    });
  if (p === "/auth/v1/user" || p === "/auth/v1/signup") return respond(user);
  if (p === "/rest/v1/rpc/check_preview_access")
    return respond(enabled && req.headers["x-cc-preview"] === proof);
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
  if (p === "/rest/v1/plans") return respond({ monthly_cents: 100 });
  return respond({});
});
await new Promise((r) => api.listen(0, "127.0.0.1", r));
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3194"],
  {
    env: {
      ...process.env,
      VERCEL_ENV: "preview",
      CC_PREVIEW_PROOF: proof,
      SUPABASE_URL: "http://127.0.0.1:" + api.address().port,
      SUPABASE_PUBLISHABLE_KEY: randomUUID(),
    },
    stdio: "ignore",
  },
);
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
});
try {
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
  await page.goto(base + "/entrar");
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
  await page.locator("input[name=password]").fill(randomUUID());
  await click("Criar nova senha");
  await page.waitForURL("**/app");
  await page.getByText("Testar com exemplo").waitFor();
  await click("Meu acesso");
  await click("Sair");
  await page.waitForURL("**/entrar");
  enabled = false;
  await click("Criar conta");
  await fill();
  await click("Criar conta");
  await page.getByText("Confira seu e-mail").waitFor();
  assert.equal(
    log
      .find((x) => x.pathname === "/auth/v1/signup")
      .searchParams.get("redirect_to"),
    base + "/auth/callback",
  );
  await click("Voltar para entrar");
  await fill();
  await page.getByRole("checkbox").check();
  await click("Entrar");
  await page.getByText("Minha assinatura").waitFor();
  assert.equal(
    (
      await page.request.post(base + "/api/data", {
        headers: { origin: base },
        data: { action: "history" },
      })
    ).status(),
    403,
  );
  const example = async () =>
    page.request.post(base + "/api/data", {
      headers: { origin: base },
      data: { action: "example" },
    });
  assert.equal((await example()).status(), 403);
  enabled = true;
  await page.reload();
  await click("Testar com exemplo");
  await page.getByText(/Simulação fictícia · Não entra/).waitFor();
  await click("Quanto economizei?");
  assert.match(await page.locator(".saved").innerText(), /407,00/);
  assert.equal(writes, 0);
  enabled = false;
  assert.equal((await example()).status(), 403);
  await page.reload();
  await page.getByText("Minha assinatura").waitFor();
  await click("Meu acesso");
  await click("Sair");
  await page.waitForURL("**/entrar");
  assert.equal((await page.request.get(base + "/api/data")).status(), 401);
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
  await page.locator("input[name=password]").fill(randomUUID());
  await click("Criar nova senha");
  await page.waitForURL("**/app");
  await page.getByText("Minha assinatura").waitFor();
  await click("Meu acesso");
  await click("Sair");
  await page.waitForURL("**/entrar");
  await page.goto(base + "/auth/callback?recuperar=1&error=access_denied");
  await page.getByText(/Esse link venceu/).waitFor();
  assert.equal(await page.locator("input[name=password]").count(), 0);
  console.log(
    "OK contrato local de convite, cadastro, login, simulação, revogação, bloqueio, saída e recuperação",
  );
} finally {
  await browser.close();
  server.kill();
  api.close();
}
