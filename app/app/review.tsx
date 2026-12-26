"use client";
import { useState } from "react";
import {
  differentBases,
  labels,
  readingSchema,
  type Reading,
  type Charge,
} from "@/lib/bill";
import type { Draft } from "@/lib/reader";
import type { Provider } from "@/lib/national";
import { Check } from "lucide-react";
const kwhFields = {
  injected: "Energia injetada",
  offset: "Energia compensada",
  before: "Créditos anteriores",
  used: "Créditos usados",
  balance: "Saldo final",
  expiring: "Créditos a vencer",
};
function number(input: FormData, name: string) {
  const raw = String(input.get(name) || "").trim();
  if (!raw) return undefined;
  if (!/^-?\d+(?:[.,]\d+)?$/.test(raw))
    throw Error("Digite o valor sem o ponto dos milhares, como 1250,30.");
  return Number(raw.replace(",", "."));
}
function cents(f: FormData, name: string) {
  const v = number(f, name);
  if (v === undefined) return;
  if (Math.abs(v * 100 - Math.round(v * 100)) > 1e-6)
    throw Error("Use no máximo duas casas decimais nos valores em reais.");
  return Math.round(v * 100);
}
function value(v?: number) {
  return v == null ? "" : String(v).replace(".", ",");
}
type Props = {
  draft: Draft;
  owner: string;
  catalog: Provider[];
  manual: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (b: Reading) => void;
};
export default function Review({
  draft: b,
  owner,
  catalog,
  manual,
  busy,
  onClose,
  onSubmit,
}: Props) {
  const [error, set] = useState(""),
    [cnpj, choose] = useState(b.cnpj || "");
  const provider = catalog.find((p) => p.cnpj === cnpj);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const id = String(f.get("installation") || "");
      const unit = id
        ? await (await import("@/lib/reader")).hashUnit(owner, id)
        : b.unit;
      const total = cents(f, "total");
      const charges: NonNullable<Reading["charges"]> = {};
      for (const key of Object.keys(labels) as Charge[]) {
        const v = cents(f, "item-" + key);
        if (v != null) charges[key] = v;
      }
      const readings = Object.fromEntries(
        Object.keys(kwhFields).map((k) => [k, number(f, k)]),
      );
      const energy = cents(f, "credit-energy"),
        grid = cents(f, "credit-grid");
      if ((energy == null) !== (grid == null))
        throw Error(
          "Informe os dois abatimentos ou deixe os dois campos em branco.",
        );
      if (
        energy != null &&
        grid != null &&
        (energy <= 0 || grid <= 0 || readings.offset === 0)
      )
        throw Error(
          "Confira a compensação e os descontos. Informe os abatimentos sem o sinal de menos.",
        );
      const input = {
        unit,
        month: f.get("month") || undefined,
        start: f.get("start") || undefined,
        end: f.get("end") || undefined,
        consumed: number(f, "consumed"),
        prices:
          b.unit === unit &&
          b.cnpj === cnpj &&
          b.start === f.get("start") &&
          b.end === f.get("end") &&
          b.injected === readings.injected
            ? b.prices
            : undefined,
        taxes: b.taxes,
        solarCredits:
          energy != null && grid != null ? { energy, grid } : undefined,
        taxBases: b.taxBases,
        generation:
          b.start === f.get("start") &&
          b.end === f.get("end") &&
          b.unit === unit &&
          b.profile === f.get("profile") &&
          b.cnpj === cnpj &&
          b.injected === readings.injected
            ? b.generation
            : undefined,
        total,
        charges,
        ...readings,
        cnpj: cnpj || undefined,
        distributor: provider?.agency.name,
        category: f.get("category") || undefined,
        profile: f.get("profile") || undefined,
        rememberProfile: f.has("rememberProfile"),
        gd: f.get("gd"),
        floor: number(f, "floor"),
        taxPercent: number(f, "taxPercent"),
        extra: cents(f, "extra"),
        constant: f.has("constant"),
        rate: b.cnpj === cnpj ? b.rate : undefined,
        city:
          String(f.get("city") || "")
            .toUpperCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^A-Z ]/g, " ")
            .trim() || undefined,
      };
      const parsed = readingSchema.safeParse(input);
      if (!parsed.success)
        throw Error(
          parsed.error.issues.find((i) => i.code === "custom")?.message ||
            "Confira o período, o consumo e os valores. Use zero apenas quando constar na fatura.",
        );
      onSubmit(parsed.data);
    } catch (err) {
      set(err instanceof Error ? err.message : "Confira os campos.");
    }
  }
  return (
    <form className="card review stack" onSubmit={submit}>
      <h1>{manual ? "Preencha sua conta" : "Corrigir dados"}</h1>
      <p>
        {manual
          ? "Comece pelo total a pagar. Se souber, inclua o consumo da rede."
          : "Mude apenas o que estiver diferente da fatura."}
      </p>
      <label>
        Total da fatura (R$)
        <input
          name="total"
          required={manual}
          inputMode="decimal"

          defaultValue={value(b.total != null ? b.total / 100 : undefined)}
        />
      </label>
      <label>
        Consumo da rede (kWh)
        <input
          name="consumed"
          inputMode="decimal"

          defaultValue={value(b.consumed)}
        />
        <small>
          Na tabela do medidor, procure a energia retirada da rede antes da
          compensação.
        </small>
      </label>

      <details>
        <summary>Imóvel e período de leitura</summary>
        <div className="stack">
          <label>
            Distribuidora
            <select value={cnpj} onChange={(e) => choose(e.target.value)}>
              <option value="">Escolha na lista</option>
              {catalog.map((p) => (
                <option key={p.cnpj} value={p.cnpj}>
                  {p.agency.name} · {p.agency.uf.join("/")} · {p.agency.alias}
                </option>
              ))}
            </select>
          </label>
          <small>
            {provider
              ? provider.agency.legal + " · CNPJ " + cnpj
              : "Veja o nome e o CNPJ no topo do PDF. Se houver mais de uma na sua cidade, confirme o CNPJ."}
          </small>
          <label>
            Tipo de conta
            <select name="category" defaultValue={b.category || ""}>
              <option value="">Não identificada</option>
              <option value="B1">B1 residencial convencional</option>
              <option value="other">
                Outra classe, tarifa social ou branca
              </option>
            </select>
          </label>
          <label>
            Instalação nº {b.unit ? "(já identificada)" : ""}
            <input
              name="installation"
              inputMode="numeric"

              pattern="[0-9]{4,24}"
              placeholder={
                b.unit
                  ? "Preencha só para corrigir"
                  : "Número da unidade consumidora"
              }
            />
            <small>
              Use só os números. O código original fica neste aparelho.
            </small>
          </label>
          <label>
            Mês de referência
            <input type="month" name="month" defaultValue={b.month} />
          </label>
          <div className="datepair">
            <label>
              Leitura anterior
              <input name="start" type="date" defaultValue={b.start} />
            </label>
            <label>
              Leitura atual
              <input name="end" type="date" defaultValue={b.end} />
            </label>
          </div>
          <label>
            Como você usa a energia solar?
            <select name="profile" defaultValue={b.profile || ""}>
              <option value="">Selecione o tipo de instalação</option>
              <option value="local">Um imóvel, sem bateria ou rateio</option>
              <option value="shared">Divido créditos com outros imóveis</option>
              <option value="battery">Tenho bateria</option>
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              name="rememberProfile"
              defaultChecked={b.rememberProfile}
            />
            Lembrar o tipo de instalação ao salvar esta conta.
          </label>
        </div>
      </details>
      <details>
        <summary>Energia e créditos em kWh</summary>
        <div className="stack">
          <small>
            Consulte as medições e o saldo de geração distribuída. Deixe em
            branco o que não aparece na fatura.
          </small>
          {(Object.keys(kwhFields) as (keyof typeof kwhFields)[]).map((k) => (
            <label key={k}>
              {kwhFields[k]}
              <input name={k} inputMode="decimal" defaultValue={value(b[k])} />
            </label>
          ))}
        </div>
      </details>
      <details>
        <summary>Cobranças em reais</summary>
        <div className="stack">
          <small>
            Copie os itens do faturamento. Não some novamente impostos que já
            fazem parte do preço.
          </small>
          <small>
            Informe os valores líquidos de energia e uso da rede, com os
            descontos já aplicados.
          </small>
          {(Object.keys(labels) as Charge[])
            .filter((k) => k !== "pending")
            .map((k) => (
              <label key={k}>
                {labels[k]}
                <input
                  name={"item-" + k}
                  inputMode="decimal"
                  defaultValue={
                    b.charges?.[k] != null ? value(b.charges[k]! / 100) : ""
                  }
                />
              </label>
            ))}
          <h3>Descontos solares</h3>
          <small>
            Copie os dois abatimentos sem o sinal de menos. Eles não serão
            descontados de novo.
          </small>
          {(["energy", "grid"] as const).map((k) => (
            <label key={k}>
              {k === "energy"
                ? "Crédito de energia (TE)"
                : "Crédito de uso da rede (TUSD)"}
              <input
                name={"credit-" + k}
                inputMode="decimal"
                defaultValue={value(
                  b.solarCredits ? b.solarCredits[k] / 100 : undefined,
                )}
              />
            </label>
          ))}
        </div>
      </details>
      <details>
        <summary>Dados para estimar a economia</summary>
        <div className="stack">
          <small>
            Estes dados são opcionais. Para estimar a economia em reais, informe
            também a iluminação pública em Cobranças e a energia injetada em
            Energia e créditos.
          </small>
          <label>
            Município
            <input name="city" defaultValue={b.city} maxLength={45} />
          </label>
          <label>
            Ligação
            <select name="floor" defaultValue={b.floor || ""}>
              <option value="">Confira no cabeçalho</option>
              <option value="30">Monofásica ou bifásica de 2 fios</option>
              <option value="50">Bifásica de 3 fios</option>
              <option value="100">Trifásica</option>
            </select>
          </label>
          <label>
            Geração distribuída
            <select name="gd" defaultValue={b.gd || "unknown"}>
              <option value="unknown">Não sei o enquadramento</option>
              {["I", "II", "III"].map((v) => (
                <option key={v} value={v}>
                  GD {v}
                </option>
              ))}
            </select>
          </label>
          {differentBases(b) ? (
            <p>
              Os tributos têm bases diferentes nesta fatura. Não é possível usar
              um percentual único para projetar a conta sem solar.
            </p>
          ) : (
            <>
              <small>
                Se não souber como os impostos e a iluminação são cobrados,
                deixe os próximos campos em branco. Você ainda verá seu resumo.
              </small>
              <label>
                Tributos efetivos (%)
                <input
                  name="taxPercent"
                  inputMode="decimal"
                  defaultValue={value(b.taxPercent)}
                />
                <small>
                  Informe o percentual conjunto de ICMS, PIS e Cofins apenas se
                  incidirem sobre a mesma base de energia sem solar. Se houver
                  faixas ou dúvida, deixe em branco.
                </small>
              </label>
              <label>
                Lançamentos avulsos (R$)
                <input
                  name="extra"
                  inputMode="decimal"
                  defaultValue={b.extra == null ? "" : value(b.extra / 100)}
                />
                <small>
                  Some multas, parcelamentos e doações. Se não houver, preencha
                  0.
                </small>
              </label>
              <label className="check">
                <input
                  name="constant"
                  type="checkbox"
                  defaultChecked={b.constant}
                />
                Confirmo que, sem energia solar, haveria uma única alíquota de
                impostos, sem benefícios ou faixas, e a iluminação pública teria
                valor fixo.
              </label>
            </>
          )}
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
      <button className="btn" disabled={busy}>
        <Check />
        {manual ? "Ver resumo" : "Aplicar correções"}
      </button>
      <button type="button" className="link" onClick={onClose}>
        Cancelar
      </button>
    </form>
  );
}
