import test from "node:test";
import assert from "node:assert/strict";
import { previewProof } from "../lib/access";
test("a credencial da prévia não pode ativar produção ou ambiente comum", () => {
  const env = { CC_PREVIEW_PROOF: "a".repeat(64) };
  for (const VERCEL_ENV of ["production", "development", undefined])
    assert.equal(previewProof({ ...env, VERCEL_ENV }), undefined);
  assert.equal(previewProof({ VERCEL_ENV: "preview" }), undefined);
  assert.equal(
    previewProof({ ...env, VERCEL_ENV: "preview" }),
    env.CC_PREVIEW_PROOF,
  );
});
