import Image from "next/image";
import { Sun, Zap, ReceiptText } from "lucide-react";
import {
  describe,
  discount,
  coverage,
  taxTotal,
  type Analysis,
} from "@/lib/analysis";
import { cycle, money, num, labels, titleMonth, type Charge } from "@/lib/bill";
import { priceNote } from "@/lib/national";

export default function Report({ data: a }: { data: Analysis }) {
  const b = a.bill,
    copy = describe(a),
    saved = discount(b),
    taxes = taxTotal(b),
    c = coverage(b);
  const period = b.start && b.end ? cycle(b.start, b.end) : null;
  const currency = (n?: number) => (n == null ? "Não informado" : money(n));
  const row = (name: string, n?: number) => (
    <div className="ledger" key={name}>
      {name}
      <b>{currency(n)}</b>
    </div>
  );
  const credits = [
    ["Saldo anterior", b.before],
    ["Créditos anteriores usados", b.used],
    ["Saldo atual", b.balance],
    ["A vencer", b.expiring],
  ] as const;
  return (
    <article className="print report">
      <div className="mast">
        <Image
          src="/sol.svg"
          alt=""
          width={36}
          height={32}
          unoptimized
          loading="eager"
        />
        Conta Clara<span>Relatório mensal</span>
      </div>
      <div className="period">
        <b>{b.month ? titleMonth(b.month) : "Mês não informado"}</b>
        <div>
          {[
            b.distributor,
            b.category === "B1" && "B1",
            b.gd && b.gd !== "unknown" && "GD " + b.gd,
          ]
            .filter(Boolean)
            .join(" · ")}
          {period && (
            <div>
              {period.from} a {period.through} · {period.days} dias
            </div>
          )}
        </div>
      </div>
      <div className="twins">
        <div className="pay">
          <ReceiptText size={18} /> Total a pagar
          <strong>{currency(b.total)}</strong>Valor final da fatura
          <svg viewBox="0 0 100 110" aria-hidden="true">
            <circle cx="73" cy="31" r="18" fill="#ffcb29" />
            <path
              d="M0 110L100 50V110ZM30 110L100 67M63 110L100 87M40 86L76 110M70 68L100 88"
              fill="#1558b3"
              stroke="#99c8ff"
            />
          </svg>
        </div>
        <div className="rebate">
          <Sun size={18} /> Desconto solar<strong>{currency(saved)}</strong>
          {saved != null
            ? "Já incluído no total a pagar"
            : "Sem desconto confirmado"}
          <Sun size={92} />
        </div>
      </div>
      <section>
        {c && (
          <>
            <div className="ratio">
              Quanto os créditos cobriram?<b>{copy.percent}</b>
            </div>
            <div className="meter">
              <div style={{ width: c.percent + "%" }} />
            </div>
          </>
        )}
        {copy.usage.replaceAll(" kWh", "\u00a0kWh")}
        {copy.origin ? (
          <div className="origin">
            <Zap size={24} />
            <div>
              <b>De onde vieram os créditos?</b>
              <br />
              {copy.origin.replaceAll(" kWh", "\u00a0kWh")}
            </div>
          </div>
        ) : (
          b.injected != null && (
            <div>Energia enviada à rede: {num(b.injected)} kWh</div>
          )
        )}
      </section>
      <div className="twins">
        <div>
          <h2>Composição da conta</h2>
          {Object.entries(b.charges ?? {}).map(([k, v]) =>
            row(
              k === "energy"
                ? "Energia (TE)"
                : k === "grid"
                  ? "Uso da rede (TUSD)"
                  : labels[k as Charge],
              v,
            ),
          )}
          {row("Total da fatura", b.total)}
        </div>
        <div>
          <h2>Seus descontos</h2>
          {saved != null && b.solarCredits && (
            <>
              {row("Na energia (TE)", b.solarCredits.energy)}
              {row("No uso da rede (TUSD)", b.solarCredits.grid)}
              <div>Os descontos já foram aplicados.</div>
            </>
          )}
          {row("Desconto total", saved)}
        </div>
      </div>
      {b.taxes && Object.keys(b.taxes).length > 0 && (
        <section className="taxes">
          {row("Impostos já incluídos na fatura", taxes)}
          <div>
            {Object.entries(b.taxes).map(([key, v]) =>
              row(key.toUpperCase(), v),
            )}
          </div>
        </section>
      )}
      <section>
        <h2>Seus créditos de energia</h2>
        <div className="balances">
          {credits.map(([label, n]) => (
            <div key={label}>
              {label}
              <b>{n == null ? "Não informado" : num(n) + " kWh"}</b>
            </div>
          ))}
        </div>
      </section>
      {(a.savings || copy.estimate || (a.memory?.steps.length ?? 0) > 0) && (
        <section className="calculation">
          <h2>Economia e memória de cálculo</h2>
          {b.generation != null && (
            <p>Geração informada: {num(b.generation)} kWh</p>
          )}
          <p>
            {copy.estimate
              .replaceAll("R$ ", "R$\u00a0")
              .replaceAll(" kWh", "\u00a0kWh")}
          </p>
          {a.memory?.method === "invoice-v1" && <p>{priceNote}</p>}
          {a.memory?.steps.map((step, i) => (
            <p key={i}>{step}</p>
          ))}
        </section>
      )}
      <div className="endMark">◆ Conta Clara</div>
    </article>
  );
}
