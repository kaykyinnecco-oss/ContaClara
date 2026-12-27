import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
export async function audit({
  base,
  page,
  click,
  fill,
  otp,
  valid,
  reset,
  subscribe,
  enable,
}) {
  const stages = [],
    dir =
      "tmp/mobile/" +
      process.env.MOBILE_AUDIT +
      "/" +
      (process.argv.includes("--webkit") ? "webkit" : "chrome");
  mkdirSync(dir, { recursive: true });
  const sizes = [
    [320, 568],
    [360, 640],
    [375, 667],
    [375, 812],
    [390, 844],
    [393, 852],
    [412, 915],
    [430, 932],
    [768, 1024],
    [1440, 900],
    [844, 390],
    [390, 450],
    [390, 750],
    [320, 568, 200],
    [390, 844, 200],
    [844, 390, 200],
  ];
  const snap = async (name) => {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    for (const [width, height, zoom = 100] of sizes) {
      await page.setViewportSize({ width, height });
      const dims = await page.evaluate((z) => {
        const el = document.documentElement;
        el.style.fontSize = z + "%";
        window.scrollTo({ top: 0, behavior: "instant" });
        const vh = visualViewport.height;
        return {
          extra: Math.max(0, Math.ceil(el.scrollHeight - vh)),
          wide: el.scrollWidth - innerWidth,
        };
      }, zoom);
      stages.push({ name, width, height, zoom, ...dims });
      if (zoom === 100 && [568, 640, 844, 900].includes(height))
        await page.screenshot({
          path: dir + "/" + name + "-" + height + ".png",
        });
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ""));
    await page.setViewportSize({ width: 390, height: 844 });
  };
  const enter = async (suffix) => {
    await page.goto(base + "/entrar" + suffix, { waitUntil: "networkidle" });
  };
  const confirm = async () => {
    await page.locator("[name=token]").fill(valid);
    await click("Confirmar código");
  };
  if (!otp) {
    await enter("");
    await snap("login");
    let release;
    const waiting = new Promise((r) => {
      release = r;
    });
    await page.route(
      "**/api/auth",
      async (route) => {
        await waiting;
        await route.fulfill({
          status: 400,
          json: { message: "Confira seu e-mail." },
        });
      },
      { times: 1 },
    );
    await fill();
    await click("Entrar");
    await page.getByText("Entrando…").waitFor();
    await snap("busy");
    release();
    await page.locator("main [role=alert]").waitFor();
    await page.goto(base + "/auth/callback?error=access_denied");
    await page.locator("main [role=alert]").waitFor();
    await snap("error");
    await enter("?recuperar=1");
    await snap("reset");
    await page
      .locator("[name=email]")
      .fill(
        "endereco.muito.longo.para.conferir.quebra.de.linha@example.invalid",
      );
    await click("Enviar link");
    await page.getByText("Confira seu e-mail").waitFor();
    await snap("linkReset");
    for (const [id, label] of [
      ["annual", "anual"],
      ["monthly", "mensal"],
    ]) {
      await page.context().clearCookies();
      await enter("?plano=solar-" + id);
      await snap("signup" + id);
      await fill();
      await click("Criar conta");
      await page.getByText("Confira seu e-mail").waitFor();
      if (id === "annual") await snap("link");
      await page.goto(base + "/auth/callback?code=" + crypto.randomUUID());
      await page.getByText("Confirme o plano " + label).waitFor();
      await snap("plan" + id);
    }
    subscribe();
    await page.goto(base + "/assinatura");
    await page.getByText("Minha assinatura", { exact: true }).waitFor();
    await snap("subscription");
    await click("Cancelar assinatura");
    await page.getByText("Confirmar cancelamento").waitFor();
    await snap("cancel");
    await click("Voltar");
    enable();
    await page.goto(base + "/app");
    await page.locator("input[type=file]").waitFor({ state: "attached" });
    await snap("upload");
    await click("Meu acesso");
    await snap("access");
    await click("Fechar");
    await click("Ajuda");
    await snap("help");
  } else {
    await enter("?plano=solar-annual");
    await fill();
    await click("Criar conta");
    await page.locator("[name=token]").waitFor();
    await snap("otp");
    await page.locator("[name=token]").fill("000000");
    await click("Confirmar código");
    await page.locator("main [role=alert]").waitFor();
    await page.locator("[name=token]").fill("");
    await snap("otpError");
    await click("Já tenho uma conta. Entrar");
    await click("Esqueci minha senha");
    reset("recovery");
    await page.locator("[name=email]").fill("conta@example.invalid");
    await click("Enviar código");
    await page.locator("[name=token]").waitFor();
    await snap("otpReset");
    await confirm();
    await page.getByText("Confirme a nova senha").waitFor();
    await snap("newPassword");
  }
  writeFileSync(
    dir + "/" + (otp ? "otp" : "links") + ".json",
    JSON.stringify(stages),
  );
  console.log(
    stages
      .filter((x) => x.height === 844 && x.zoom === 100)
      .map((x) => [x.name, x.extra]),
    "wide",
    stages.filter((x) => x.wide > 1).length,
  );
  if (process.env.MOBILE_AUDIT !== "before") {
    assert.deepEqual(
      stages.filter((x) => x.wide > 1),
      [],
    );
    assert.deepEqual(
      stages.filter(
        (x) =>
          !["upload", "access", "help", "subscription", "cancel"].includes(
            x.name,
          ) &&
          x.width <= 430 &&
          x.height >= 568 &&
          x.zoom === 100 &&
          x.extra > 1,
      ),
      [],
    );
  }
}
