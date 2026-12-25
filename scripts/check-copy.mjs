import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function checkCopy(content, source) {
  const text = content.normalize("NFC").replace(/\s+/g, " ");
  const provisional =
    /simulaç(?:ão|ões) (?:ilustrativa|fictícia)|exemplo fictício|na simulação|versão (?:de|para) (?:demonstração|testes?)|versão beta|modo (?:demo|de teste)|acesso (?:experimental|provisório)|prévia do aplicativo|em desenvolvimento|em breve|preço previsto|vendas (?:ainda )?não (?:estão )?(?:abertas|disponíveis)|assinatura indisponível|revisão local|testar com exemplo|primeira análise (?:gratuita|exige)|produto em desenvolvimento/iu;
  assert.doesNotMatch(
    text,
    provisional,
    "Texto provisório em " +
      source +
      ": " +
      (text.match(provisional)?.[0] ?? ""),
  );
}

export function checkSources() {
  for (const root of ["app", "components", "lib", "public"]) {
    for (const file of readdirSync(root, { recursive: true })) {
      if (!/\.(tsx?|js|webmanifest|svg|html)$/i.test(file)) continue;
      const path = join(root, file);
      checkCopy(readFileSync(path, "utf8"), path);
    }
  }
}
