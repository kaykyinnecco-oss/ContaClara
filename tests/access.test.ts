import test from "node:test";
import assert from "node:assert/strict";
import { accessAllowed, limited } from "../lib/access";
test("Só a identidade confirmada e autorizada passa, mesmo com assinatura", () => {
  for (const result of [null, undefined, "true", false, 1])
    assert.equal(accessAllowed(result, true), false);
  assert.equal(accessAllowed(true, false), true);
});
test("limita tentativas por origem e libera após o intervalo", () => {
  for (let i = 0; i < 10; i++) assert.equal(limited("a", 1), false);
  assert.equal(limited("a", 2), true);
  assert.equal(limited("b", 2), false);
  assert.equal(limited("a", 61000), false);
});
