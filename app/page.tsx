import { salesEnabled } from "@/lib/payments";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { money } from "@/lib/bill";
import {
  ArrowDown,
  LogIn,
  SunMedium,
  ArrowUpRight,
  Coins,
  ChartNoAxesCombined,
  CalendarDays,
  CalendarCheck,
  ShieldCheck,
  ChartNoAxesColumn,
  FileText,
  Volume2,
} from "lucide-react";
import { Brand } from "@/components/common";
import { planPrices } from "@/lib/backend";
import { Gallery, Motion } from "./gallery";
import "./home.css";
export const dynamic = "force-dynamic";
function SolarLandscape() {
  return (
    <div className="solarLandscape" aria-hidden="true">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="-108 -53 184 111"
        aria-hidden="true"
        focusable="false"
      >
        <circle r="51" fill="#124480" />
        <circle r="39" fill="#195193" />
        <circle r="28" fill="#215fa7" />
        <circle r="19" fill="#ffd849" />
        <path
          d="M-23 0h-3M-20-11.5l-2.5-1.5M-11.5-20l-1.5-2.5M0-23v-3M11.5-20l1.5-2.5M20-11.5l2.5-1.5M23 0h3"
          stroke="#ffcf36"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M-89 50L-40 10-26 16 1 2 27 11 57-7 83-13 94 55H-89Z"
          fill="#2363a7"
        />
        <path
          d="M-108 58L-54 34-17 24 3 14 20 17 56 7 84 9 87 58Z"
          fill="#0e315f"
        />
        <path d="M-53 58L-7 19 98 29 89 58Z" fill="#478bdf" />
        <path
          d="M-7 19L-53 58M14 21L-27 58M35 23L-1 58M56 25L25 58M77 27L51 58M-27 36L84 44"
          stroke="#90bafa"
          strokeWidth="1.2"
        />
        <path d="M-7 19L86 28" stroke="#ffcf36" strokeWidth="1.8" />
      </svg>
    </div>
  );
}

async function PlanComparison() {
  const prices = await planPrices().catch(() => null);
  if (!prices) return null;
  const { monthly, annual } = prices;
  return (
    <div className="cycles" data-sales={salesEnabled ? "open" : "closed"}>
      <article data-cycle={annual.id}>
        <div className="cycleTitle">
          <h3>
            <CalendarCheck aria-hidden="true" />
            Plano anual
          </h3>
          <span className="bestValue">
            Economize {money(annual.savingsCents).replace(/,00$/, "")} por ano
          </span>
        </div>
        <div className="rate">
          <p>
            Equivale a
            <span className="amountLine">
              <strong>{money(annual.equivalentMonthlyCents)}</strong>{" "}
              por&nbsp;mês
            </span>
          </p>
          <SolarLandscape />
        </div>
        <p className="cycleTotal">
          Uma cobrança de <strong>{money(annual.cycleCents)}</strong> por ano.
        </p>
        {salesEnabled && (
          <Link className="btn choose" href={"/entrar?plano=" + annual.id}>
            Assinar plano anual
          </Link>
        )}
      </article>
      <article data-cycle={monthly.id}>
        <div className="cycleTitle">
          <h3>
            <CalendarDays aria-hidden="true" />
            Plano mensal
          </h3>
        </div>
        <div className="rate">
          <p>
            Cancele quando quiser
            <span className="amountLine">
              <strong>{money(monthly.cycleCents)}</strong> por&nbsp;mês
            </span>
          </p>
        </div>
        <p className="cycleTotal">
          Em 12 meses, você paga{" "}
          <strong>{money(monthly.cycleCents * 12)}</strong>.
        </p>
        {salesEnabled && (
          <Link
            className="secondary choose"
            href={"/entrar?plano=" + monthly.id}
          >
            Assinar plano mensal
          </Link>
        )}
      </article>
    </div>
  );
}

const benefits = [
  [FileText, "Leitura da fatura", "em PDF ou manual"],
  [Volume2, "Explicação", "em texto e áudio"],
  [ChartNoAxesCombined, "Histórico e comparação", "entre os meses"],
  [Coins, "Economia estimada", "e relatório em PDF"],
] as const;

export default function Home() {
  return (
    <main className="home">
      <Motion />
      <section className="hero">
        <Image
          className="sky"
          src="/lagoa-solar.webp"
          alt=""
          fill
          unoptimized
          preload
        />
        <header className="wrap">
          <Brand />
          <nav>
            <a href="#como">Como funciona</a>
            <a href="#exemplo">Economia</a>
            <a href="#plano">Assinatura</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>
          <Link href="/entrar" className="signin">
            <LogIn />
            Entrar
          </Link>
        </header>
        <div className="wrap stage">
          <div className="pitch">
            <div className="signature">
              <SunMedium />
              Sua fatura solar, explicada.
            </div>
            <h1>
              Tem energia solar <br />e não entendeu sua <br />
              <em>conta de luz?</em>
            </h1>
            <p>
              Veja quanto os créditos abateram, o que você ainda paga e por que
              o valor mudou de um mês para o outro.
            </p>
            <a href="#como" className="btn">
              Ver como funciona
              <ArrowDown />
            </a>
          </div>
          <figure className="showcase">
            <div className="phone">
              <div className="glass">
                <i />
                <Image
                  src="/resumo.webp"
                  alt="Resumo de dezembro com fatura de R$ 163,00 e aumento de R$ 68,00"
                  width={390}
                  height={770}
                  unoptimized
                  preload
                />
              </div>
            </div>
          </figure>
        </div>
      </section>
      <section id="como" className="wrap section">
        <div className="sectionTitle">
          <h2>O Conta Clara por dentro</h2>
          <p>Da leitura da fatura à estimativa de economia.</p>
        </div>
        <Gallery />
        <div className="steps">
          <article>
            <FileText />
            <h3>Seu PDF fica no aparelho</h3>
            <p>
              Escolha a conta digital ou preencha os dados à mão. Você decide se
              quer salvar o resumo.
            </p>
          </article>
          <article>
            <Volume2 />
            <h3>Leia ou ouça a explicação</h3>
            <p>
              Entenda o que os créditos abateram e por que ainda aparecem
              cobranças na fatura.
            </p>
          </article>
          <article>
            <ChartNoAxesColumn />
            <h3>Compare suas contas</h3>
            <p>
              Acompanhe o consumo, os créditos e a economia estimada ao longo
              dos meses.
            </p>
          </article>
        </div>
      </section>
      <section id="exemplo" className="story section">
        <div className="wrap split">
          <div>
            <div className="signature">
              <SunMedium />
              Entenda seus créditos de energia
            </div>
            <h2>
              O consumo foi igual. <em>Por que a conta subiu?</em>
            </h2>
            <p>
              Imagine duas contas com o mesmo consumo de 300 kWh da rede. Em
              novembro, os últimos 80 kWh de créditos acumulados reduziram a
              conta em <b>R$ 68,00</b>. Em dezembro, esses créditos já tinham
              acabado.
            </p>
          </div>
          <div className="chart">
            <div
              className="bars"
              role="img"
              aria-label="A conta passou de R$ 95,00 em novembro para R$ 163,00 em dezembro."
            >
              <div>
                <b>R$ 95,00</b>
                <div />
                <strong>Novembro</strong>
              </div>
              <div>
                <b>R$ 163,00</b>
                <div />
                <strong>Dezembro</strong>
              </div>
            </div>
            <table aria-label="Comparação de energia em novembro e dezembro">
              <thead>
                <tr>
                  <th>Energia</th>
                  <th>Nov.</th>
                  <th>Dez.</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Da rede", "300", "300"],
                  ["Injetada", "220", "220"],
                  ["Compensada", "300", "220"],
                ].map(([l, a, b]) => (
                  <tr key={l}>
                    <th>{l}</th>
                    <td>{a} kWh</td>
                    <td>{b} kWh</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details>
              <summary>O que compõe os R$ 163,00?</summary>
              <p>
                R$ 88,00 pela energia que ficou sem compensação, R$ 55,00 pelo
                uso da rede e R$ 20,00 de iluminação pública.
              </p>
            </details>
          </div>
        </div>
        <div className="wrap savings">
          <div
            className="ring"
            role="img"
            aria-label="Redução estimada de 71,4% na conta de dezembro"
          >
            <span>
              <strong>71,4%</strong>
              <small>de redução</small>
            </span>
          </div>
          <div>
            <h3>Quanto essa casa economizaria em dezembro?</h3>
            <p>
              Se a casa usasse mais 200 kWh diretamente das placas, o consumo
              total seria de 500 kWh. Sem energia solar, a conta seria estimada
              em R$ 570,00.
            </p>
            <details>
              <summary>Como é feita a estimativa?</summary>
              <p>
                Dos R$ 570,00 estimados sem as placas, subtraímos os R$ 163,00
                da fatura. A diferença é de R$ 407,00. A estimativa depende da
                energia gerada, das tarifas e das regras do período.
              </p>
            </details>
          </div>
          <dl>
            <div>
              <dt>Sem solar</dt>
              <dd>R$ 570,00</dd>
            </div>
            <div>
              <dt>Com solar</dt>
              <dd>R$ 163,00</dd>
            </div>
            <div>
              <dt>Economia estimada</dt>
              <dd>R$ 407,00</dd>
            </div>
          </dl>
        </div>
      </section>
      <section
        className="wrap section offer"
        id="plano"
        aria-labelledby="offerTitle"
      >
        <div className="signature">
          <SunMedium aria-hidden="true" /> Assinatura Conta Clara
        </div>
        <h2 id="offerTitle">
          Sua conta de luz <span>explicada todo mês</span>
        </h2>
        <Suspense fallback={<div className="cycles" aria-hidden="true" />}>
          <PlanComparison />
        </Suspense>
        <div className="planAccess">
          <Link className="btn" href="/entrar">
            Já sou assinante. Entrar <LogIn aria-hidden="true" />
          </Link>
          <small>
            <ShieldCheck aria-hidden="true" /> Acesso com e-mail e senha
          </small>
        </div>
        <div className="included">
          <h3>Os dois planos incluem os mesmos recursos</h3>
          <ul>
            {benefits.map(([Icon, title, detail]) => (
              <li key={title}>
                <Icon aria-hidden="true" />
                <span>
                  <strong>{title}</strong> {detail}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section id="duvidas" className="wrap section faq">
        <h2>Perguntas frequentes</h2>
        <div>
          <details>
            <summary>Quais contas são aceitas?</summary>
            <p>
              Use o PDF original da distribuidora, com texto selecionável e sem
              senha. Confira os valores lidos e complete o que faltar. Você
              também pode preencher a conta à mão para qualquer distribuidora
              cadastrada.
            </p>
          </details>
          <details>
            <summary>Preciso do aplicativo das placas?</summary>
            <p>
              Para entender a cobrança, basta a fatura. Para estimar a economia,
              informe também a geração das placas no período. Você encontra esse
              número no aplicativo do inversor.
            </p>
          </details>
          <details>
            <summary>Por que ainda pago pela energia?</summary>
            <p>
              Os créditos podem compensar parte ou toda a energia que veio da
              rede. Ainda podem aparecer custos de disponibilidade, uso da rede,
              iluminação pública e outros lançamentos na conta.
            </p>
          </details>
          <details>
            <summary>Quando consigo ver a economia em reais?</summary>
            <p>
              Para estimar o valor, precisamos saber quanto você consumiu,
              quanto as placas geraram e quanto voltou para a rede. Também
              conferimos a tarifa residencial B1 convencional do período e as
              regras da instalação. Mesmo sem a estimativa, você pode consultar
              o resumo da conta.
            </p>
          </details>
          <details>
            <summary>Minha fatura fica salva?</summary>
            <p>
              O PDF fica no seu aparelho. Se você quiser, pode salvar o resumo
              no histórico e excluí-lo em Contas anteriores.
            </p>
          </details>
        </div>
      </section>
      <footer>
        <div className="wrap">
          <Brand />
          <nav>
            {["Suporte", "Privacidade", "Termos"].map((s) => (
              <Link key={s} href={"/" + s.toLowerCase()}>
                {s}
              </Link>
            ))}
            <Link href="/entrar">
              Entrar <ArrowUpRight />
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
