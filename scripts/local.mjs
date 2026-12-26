import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
const secret = randomUUID();
const origin = "http://127.0.0.1:3107";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "-H",
    "127.0.0.1",
    "-p",
    "3107",
  ],
  { env: { ...process.env, LOCAL_REVIEW: secret }, stdio: "inherit" },
);
const stop = () => server.kill();
process.on("exit", stop);
process.on("SIGINT", () => process.exit());
for (let i = 0; i < 90; i++) {
  try {
    if ((await fetch(origin + "/api/data")).status === 401) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 500));
}
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
  headless: process.argv.includes("--capture"),
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: "pt-BR",
  reducedMotion: "reduce",
});
await context.addCookies([
  {
    name: "cc-local",
    value: secret,
    url: origin,
    httpOnly: true,
    sameSite: "Strict",
  },
]);
const page = await context.newPage();
page.on("pageerror", (e) => console.error(e.message));
await page.goto(origin + "/app");
await page.getByText("O que mudou desde o mês passado?").waitFor();
if (process.argv.includes("--capture")) {
  const { default: sharp } = await import("sharp");
  const shot = async (name, h = 770) => {
    await page.evaluate(() => document.fonts.ready);
    await sharp(
      await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: h } }),
    )
      .webp({ quality: 94 })
      .toFile("public/" + name + ".webp");
  };
  await page.screenshot({ path: "tmp/resultado.png", fullPage: true });
  await page.getByText("Escolher outra fatura", { exact: true }).click();
  await page.locator("input[type=file]").waitFor({ state: "attached" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "tmp/inicio.png", fullPage: true });
  if (!process.argv.includes("--test")) await shot("escolha");
  if (process.argv.includes("--test")) {
    await (await import("./reading.mjs")).regression(browser, origin, secret);
    await (await import("./flow.mjs")).default(page);
  }
  await browser.close();
  stop();
} else {
  console.log(
    "Revisão local com dados fictícios. Feche a janela para encerrar.",
  );
  browser.on("disconnected", stop);
}
