import { redirect } from "next/navigation";
import { Brand } from "@/components/common";
import { account, planPrices } from "@/lib/backend";
import { salesEnabled, cycleId } from "@/lib/payments";
import { current } from "@/lib/billing";
import { money } from "@/lib/bill";
import { CalendarCheck, ShieldCheck } from "lucide-react";
import Link from "next/link";
import Actions from "./actions";
import "./style.css";
const date = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
      }).format(new Date(value))
    : "A confirmar";
export default async function Subscription({
  searchParams,
}: {
  searchParams: Promise<{ plano?: string; retorno?: string }>;
}) {
  const query = await searchParams;
  const choice = cycleId(query.plano);
  const customer = await account(true);
  if (!customer) redirect("/entrar" + (choice ? "?plano=" + choice : ""));
  if (customer.owner || customer.local) redirect("/app");
  if (customer.paid && choice) redirect("/app");
  const [prices, order] = await Promise.all([
    planPrices().catch(() => null),
    current(customer.id).catch(() => undefined),
  ]);
  const open = order && order.state !== "failed" && order.state !== "cancelled";
  const selected = open ? order.cycle : choice;
  const plan =
    prices && selected
      ? selected === prices.annual.id
        ? prices.annual
        : prices.monthly
      : null;
  const annual = selected === "solar-annual";
  const returned = query.retorno === "1";
  const confirming =
    salesEnabled &&
    !customer.paid &&
    !!plan &&
    order !== undefined &&
    (!open || order.state === "pending") &&
    !returned;
  const rejected = order?.payment === "rejected" || order?.state === "paused";
  return (
    <main className="subscription">
      <Brand />
      <section className="card stack">
        <div className="eyebrow">
          <CalendarCheck /> Meu acesso
        </div>
        {order === undefined ? (
          <>
            <h1>Não foi possível consultar sua assinatura</h1>
            <Link className="secondary" href="/assinatura">
              Consultar novamente
            </Link>
          </>
        ) : confirming && plan ? (
          <>
            <h1>Confirme o plano {annual ? "anual" : "mensal"}</h1>
            <div className="cycleBox">
              <strong>{money(plan.cycleCents)}</strong>{" "}
              {annual ? "por ano" : "por mês"}
              <p>
                {annual
                  ? "Uma cobrança integral a cada 12 meses. Equivale a " +
                    money(prices!.annual.equivalentMonthlyCents) +
                    " por mês."
                  : "Uma cobrança a cada mês."}
              </p>
            </div>
            <p>
              Renovação automática até você cancelar. A análise de faturas é
              liberada após a confirmação do pagamento integral.
            </p>
            <p className="safe">
              <ShieldCheck /> Você escolhe o meio de pagamento no Mercado Pago.
            </p>
            <Actions cycle={plan.id} cancelRef={open ? order.ref : undefined} />
            {!open && (
              <Link href="/#plano" className="link">
                Comparar planos
              </Link>
            )}
          </>
        ) : order && order.state !== "failed" ? (
          <>
            <h1>
              {customer.paid
                ? "Minha assinatura"
                : rejected
                  ? "Regularize seu pagamento"
                  : order.state === "cancelled"
                    ? "Renovação cancelada"
                    : order.payment === "reversed"
                      ? "Pagamento estornado ou contestado"
                      : "Aguardando pagamento"}
            </h1>
            <dl>
              <div>
                <dt>Plano</dt>
                <dd>
                  {order.cycle === "solar-annual" ? "Anual" : "Mensal"} ·{" "}
                  {money(order.cents)}
                </dd>
              </div>
              <div>
                <dt>Pagamento</dt>
                <dd>
                  {order.payment
                    ? {
                        paid: "Confirmado",
                        rejected: "Recusado",
                        pending: "Em processamento",
                        reversed: "Estornado ou contestado",
                      }[order.payment]
                    : "A confirmar"}
                </dd>
              </div>
              <div>
                <dt>Renovação</dt>
                <dd>
                  {
                    {
                      cancelled: "Cancelada",
                      paused: "Pausada",
                      authorized: "Automática",
                      pending: "Pendente",
                      creating: "Pendente",
                    }[order.state]
                  }
                </dd>
              </div>
              <div>
                <dt>Próxima cobrança</dt>
                <dd>
                  {order.state === "cancelled"
                    ? "Sem renovação"
                    : order.state === "paused"
                      ? "Pausada"
                      : date(order.next_charge)}
                </dd>
              </div>
              <div>
                <dt>Vencimento do acesso</dt>
                <dd>
                  {order.paid_until
                    ? date(order.paid_until)
                    : "Sem período pago"}
                </dd>
              </div>
            </dl>
            {customer.paid && (
              <Link className="btn" href="/app">
                Abrir Conta Clara
              </Link>
            )}
            {rejected && open && (
              <>
                <p>
                  Abra suas assinaturas no Mercado Pago, escolha Conta Clara e
                  atualize o meio de pagamento. Se a renovação estiver pausada,
                  retome-a lá. Depois, volte e consulte o pagamento.
                </p>
                <a
                  className="secondary"
                  rel="noopener noreferrer"
                  target="_blank"
                  href="https://www.mercadopago.com.br/subscriptions"
                >
                  Abrir Mercado Pago
                </a>
              </>
            )}
            {!customer.paid && !rejected && open && (
              <p>
                O acesso será liberado assim que o Mercado Pago confirmar a
                cobrança.
              </p>
            )}
            <Actions
              poll={
                !!open &&
                !customer.paid &&
                !rejected &&
                order.payment !== "reversed"
              }
              cancelRef={open ? order.ref : undefined}
              resume={salesEnabled && order.state === "pending"}
            />
            {salesEnabled && !open && !customer.paid && (
              <Link className="btn" href="/#plano">
                Escolher um plano
              </Link>
            )}
          </>
        ) : (
          <>
            {salesEnabled ? (
              <>
                <h1>Escolha seu plano</h1>
                <p>O mensal e o anual incluem os mesmos recursos.</p>
                <Link href="/#plano" className="btn">
                  Comparar planos
                </Link>
              </>
            ) : (
              <h1>Sem assinatura ativa</h1>
            )}
          </>
        )}
        <Actions signout />
        <Link href="/suporte" className="link">
          Preciso de ajuda
        </Link>
      </section>
    </main>
  );
}
