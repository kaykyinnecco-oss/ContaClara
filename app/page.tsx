import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { money } from "@/lib/bill";
import {
  ArrowDown,
  LogIn,
  SunMedium,
  ArrowUpRight,
  Check,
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
async function PlanComparison() {
  const prices = await planPrices().catch(() => null);
  if (!prices) return null;
  const { monthly, annual } = prices;
  return (
    <div className="cycles">
      <article data-cycle={monthly.id}>
        <h3>
          <CalendarDays aria-hidden="true" />
          Plano mensal
        </h3>
        <p className="rate">
          <strong>{money(monthly.cycleCents)}</strong> por&nbsp;mês
        </p>
        <p className="billing">Cobrança mensal.</p>
        <p className="terms">Cancele quando quiser.</p>
      </article>
      <article data-cycle={annual.id}>
        <span className="bestValue">Melhor custo-benefício</span>
        <h3>
          <CalendarCheck aria-hidden="true" />
          Plano anual
        </h3>
        <p className="rate">
          <span>Equivale a</span>
          <strong>{money(annual.equivalentMonthlyCents)}</strong> por&nbsp;mês
        </p>
        <p className="annualTotal">
          <strong>{money(annual.cycleCents)}</strong> em uma única cobrança por
          ano.
        </p>
        <p className="terms">
          Economize <strong>{money(annual.savingsCents)}</strong> por ano em
          relação ao plano mensal.
        </p>
      </article>
    </div>
  );
}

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
      <section className="wrap section offer" id="plano">
        <div>
          <div className="signature">
            <SunMedium />
            Assinatura
          </div>
          <h2>Acompanhe sua economia mês a mês.</h2>
          <p>
            Descubra quanto suas placas economizaram, entenda cada cobrança e
            acompanhe a evolução das suas contas em um só lugar.
          </p>
        </div>
        <Suspense fallback={<div className="cycles" aria-hidden="true" />}>
          <PlanComparison />
        </Suspense>
        <div className="included">
          <h3>Os dois planos incluem os mesmos recursos</h3>
          <ul>
            {[
              "Leitura de faturas e preenchimento manual",
              "Explicação das cobranças em texto e áudio",
              "Histórico e comparação entre meses",
              "Estimativa de economia e relatório em PDF",
            ].map((item) => (
              <li key={item}>
                <Check />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="planAccess">
          <Link className="btn" href="/entrar">
            Entrar no Conta Clara <LogIn />
          </Link>
          <small>
            <ShieldCheck /> Acesso com e-mail e senha
          </small>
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
