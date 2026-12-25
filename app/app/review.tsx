"use client";
import { useState } from "react";
import { labels, money, schema, type Bill, type Charge } from "@/lib/bill";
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
  save: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (b: Bill, save: boolean) => void;
};
export default function Review({
  draft: b,
  owner,
  catalog,
  save,
  busy,
  onClose,
  onSubmit,
}: Props) {
  const [error, set] = useState(""),
    [cnpj, choose] = useState(b.cnpj || "");
  const provider = catalog.find((p) => p.cnpj === cnpj);
  const fixture = owner === "local" && b.city === "EXEMPLO";
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      if (!provider)
        throw Error(
          "Escolha a distribuidora que aparece no cabeçalho da fatura.",
        );
      const id = String(f.get("installation") || "");
      const unit = id
        ? await (await import("@/lib/reader")).hashUnit(owner, id)
        : b.unit;
      const total = cents(f, "total");
      if (total == null) throw Error("Informe o total a pagar.");
      const charges: Bill["charges"] = {};
      for (const key of Object.keys(labels) as Charge[]) {
        const v = cents(f, "item-" + key);
        if (v != null) charges[key] = v;
      }
      const difference =
        total - Object.values(charges).reduce((a, v) => a + v, 0);
      if (
        difference < 0 ||
        (difference &&
          b.charges &&
          Object.keys(b.charges).length &&
          !f.has("partial"))
      )
        throw Error(
          "A soma das cobranças difere do total. Confira os valores ou marque a opção Faltam itens.",
        );
      if (difference || !Object.keys(charges).length)
        charges.pending = difference;
      const readings = Object.fromEntries(
        Object.keys(kwhFields).map((k) => [k, number(f, k)]),
      );
      const input = {
        unit,
        month: f.get("month"),
        start: f.get("start"),
        end: f.get("end"),
        consumed: number(f, "consumed"),
        generation:
          b.start === f.get("start") &&
          b.end === f.get("end") &&
          b.unit === unit &&
          b.profile === f.get("profile") &&
          b.cnpj === cnpj
            ? b.generation
            : undefined,
        total,
        charges,
        ...readings,
        cnpj,
        distributor: provider.agency.name,
        category: f.get("category"),
        profile: f.get("profile"),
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
      const parsed = schema.safeParse(input);
      if (!parsed.success)
        throw Error(
          parsed.error.issues.find((i) => i.code === "custom")?.message ||
            "Confira o período, o consumo e os valores. Use zero apenas quando constar na fatura.",
        );
      if (fixture) parsed.data.distributor = "Enel Rio";
      onSubmit(parsed.data, f.has("save"));
    } catch (err) {
      set(err instanceof Error ? err.message : "Confira os campos.");
    }
  }
  return (
    <form className="card review stack" onSubmit={submit}>
      <h1>{b.unit ? "É esta a sua conta?" : "Confira sua fatura"}</h1>
      {b.warning && <p className="notice">{b.warning}</p>}
      {b.total != null && <h2>{money(b.total)}</h2>}
      <label>
        Distribuidora
        <select required value={cnpj} onChange={(e) => choose(e.target.value)}>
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
        <select name="category" required defaultValue={b.category || ""}>
          <option value="">Confira na classificação</option>
          <option value="B1">B1 residencial convencional</option>
          <option value="other">Outra classe, tarifa social ou branca</option>
        </select>
      </label>
      <label>
        Instalação nº {b.unit ? "(já identificada)" : ""}
        <input
          name="installation"
          inputMode="numeric"
          required={!b.unit}
          pattern="[0-9]{4,24}"
          placeholder={
            b.unit
              ? "Preencha só para corrigir"
              : "Número da unidade consumidora"
          }
        />
        <small>Use só os números. O código original fica neste aparelho.</small>
      </label>
      <label>
        Mês de referência
        <input type="month" required name="month" defaultValue={b.month} />
      </label>
      <div className="datepair">
        <label>
          Leitura anterior
          <input name="start" type="date" required defaultValue={b.start} />
        </label>
        <label>
          Leitura atual
          <input name="end" type="date" required defaultValue={b.end} />
        </label>
      </div>
      <label>
        Total da fatura (R$)
        <input
          name="total"
          inputMode="decimal"
          required
          defaultValue={value(b.total != null ? b.total / 100 : undefined)}
        />
      </label>
      <label>
        Consumo da rede (kWh)
        <input
          name="consumed"
          inputMode="decimal"
          required
          defaultValue={value(b.consumed)}
        />
        <small>
          Na tabela do medidor, procure a energia retirada da rede antes da
          compensação.
        </small>
      </label>
      <label>
        Como você usa a energia solar?
        <select
          name="profile"
          required
          defaultValue={b.profile || (fixture ? "local" : "")}
        >
          <option value="">Selecione o tipo de instalação</option>
          <option value="local">Um imóvel, sem bateria ou rateio</option>
          <option value="shared">Divido créditos com outros imóveis</option>
          <option value="battery">Tenho bateria</option>
        </select>
      </label>
      <details open={!b.unit}>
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
          <label className="check">
            <input
              name="partial"
              type="checkbox"
              defaultChecked={!!b.charges?.pending}
            />
            Faltam itens. Mostrar a diferença como valor sem detalhamento.
          </label>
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
          <small>
            Se não souber como os impostos e a iluminação são cobrados, deixe os
            próximos campos em branco. Você ainda verá seu resumo.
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
              Some multas, parcelamentos e doações. Se não houver, preencha 0.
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
        </div>
      </details>
      <label className="check">
        <input type="checkbox" required />
        Conferi a distribuidora e as leituras.
      </label>
      <label className="check">
        <input type="checkbox" name="save" defaultChecked={save} />
        Salvar no histórico. Se este mês já estiver salvo, atualizar o resumo.
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="btn" disabled={busy}>
        <Check />
        Sim, explicar minha conta
      </button>
      <button type="button" className="link" onClick={onClose}>
        Escolher outro arquivo
      </button>
    </form>
  );
}
