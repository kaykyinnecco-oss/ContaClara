import { test } from "node:test";
import assert from "node:assert/strict";
import { siteOrigin } from "../lib/auth-origin";
test("a prévia usa a origem canônica HTTPS em todos os retornos", () => {
  const env = {
    VERCEL: "1",
    VERCEL_ENV: "preview",
    CC_SITE_URL: "https://app.example.org/",
  };
  for (const host of ["localhost:3000", "outra.example.org", null])
    assert.equal(siteOrigin(host, env), "https://app.example.org");
  for (const value of [
    "",
    "http://localhost:3000",
    "https://localhost",
    "https://127.0.0.1",
    "https://app.example.org/entrar",
    "https://outra.example.org@app.example.org",
  ])
    assert.throws(() =>
      siteOrigin("localhost:3000", { ...env, CC_SITE_URL: value }),
    );
  assert.equal(siteOrigin("localhost:3194", {}), "http://localhost:3194");
  assert.equal(siteOrigin("app.example.org", {}), "https://app.example.org");
});
