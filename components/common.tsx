import Link from "next/link";
import Image from "next/image";
import {
  Check,
  ShieldCheck,
  ArrowRight,
  SunMedium,
  LockKeyhole,
} from "lucide-react";
import { money } from "@/lib/bill";
import { salesEnabled } from "@/lib/payments";
export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Conta Clara, início">
      <Image src="/sol.svg" alt="" width={52} height={47} priority />
      Conta Clara
    </Link>
  );
}
export function Plan({
  price,
  checkout = false,
}: {
  price?: number;
  checkout?: boolean;
}) {
  return (
    <div className="plan stack">
      <div className="eyebrow">
        <SunMedium />
        Plano mensal
      </div>
      <div>
        <small>{salesEnabled ? "Assinatura" : "Preço previsto"}</small>
        <h2>
          {price ? money(price) : "Valor indisponível"} <small>/ mês</small>
        </h2>
      </div>
      <ul>
        {[
          "Explicação de cada cobrança",
          "Comparação com o mês anterior",
          "Histórico e estimativa de economia",
        ].map((t) => (
          <li key={t}>
            <Check />
            {t}
          </li>
        ))}
      </ul>
      {checkout && (
        <>
          <div className="order stack">
            <h3>Resumo da assinatura</h3>
            <div className="pair">
              Periodicidade<b>Mensal</b>
            </div>
            <div className="pair">
              Valor por mês<b>{price ? money(price) : "Indisponível"}</b>
            </div>
            <div className="pair">
              Total hoje<b>{money(0)}</b>
            </div>
          </div>
          <small>
            Renovação mensal até o cancelamento. As condições finais serão
            apresentadas antes da contratação.
          </small>
          <h3>Pagamento</h3>
        </>
      )}
      {checkout && (
        <p className="notice">
          <ShieldCheck />
          Nenhuma cobrança será feita agora. O pagamento está desativado.
        </p>
      )}
      {checkout ? (
        <>
          <button className="secondary" disabled>
            <LockKeyhole />
            Assinatura indisponível
          </button>
          <small>
            A primeira análise exige assinatura ativa. Consulte os{" "}
            <Link href="/termos" style={{ textDecoration: "underline" }}>
              termos de uso
            </Link>
            .
          </small>
        </>
      ) : (
        <>
          <Link className="btn" href="/entrar?plano=1">
            {salesEnabled && price
              ? "Assinar por " + money(price) + "/mês"
              : "Ver assinatura"}
            <ArrowRight />
          </Link>
          <Link className="link" href="/entrar">
            Já tenho acesso
          </Link>
        </>
      )}
    </div>
  );
}
