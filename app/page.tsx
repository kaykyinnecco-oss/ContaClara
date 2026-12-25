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
  ShieldCheck,
  ChartNoAxesColumn,
  FileText,
  Volume2,
} from "lucide-react";
import { Brand } from "@/components/common";
import { price } from "@/lib/backend";
import { Gallery, Motion } from "./gallery";
import "./home.css";
export const dynamic = "force-dynamic";
async function MonthlyPrice() {
  const cents = await price().catch(() => undefined);
  return cents && cents > 0 ? (
    <p className="monthly">
      {money(cents)} <span>/ mês</span>
    </p>
  ) : null;
}

export default function Home() {
  return (
    <main className="home">
      <Motion />
      <section className="hero">
        <Image
          className="sky"
          src="/amanhecer.webp"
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
              Veja o que foi abatido, por que ainda houve cobrança e o que mudou
              desde o mês passado.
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
            <figcaption>Simulação ilustrativa</figcaption>
          </figure>
        </div>
      </section>
      <section id="como" className="wrap section">
        <div className="sectionTitle">
          <h2>O produto por dentro</h2>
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
              Simulação ilustrativa
            </div>
            <h2>
              O consumo foi igual. <em>Por que a conta subiu?</em>
            </h2>
            <p>
              A casa usou 300 kWh da rede nos dois meses. Em novembro, os
              últimos 80 kWh de créditos acumulados reduziram a conta em{" "}
              <b>R$ 68,00</b>. Em dezembro, o saldo já tinha acabado.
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
              <summary>Como chegou a R$ 163,00?</summary>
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
              71,4%<small>de redução</small>
            </span>
          </div>
          <div>
            <h3>Quanto o solar economizou em dezembro?</h3>
            <p>
              Na simulação, a casa consumiu 500 kWh, incluindo 200 kWh usados
              diretamente das placas.
            </p>
            <details>
              <summary>Como é feita a estimativa?</summary>
              <p>
                Comparamos a fatura com o que a casa pagaria pelo consumo total
                sem as placas. O cálculo em reais depende da geração informada e
                das tarifas e regras aplicáveis ao período.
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
      <section className="wrap section split offer" id="plano">
        <div>
          <div className="signature">
            <SunMedium />
            Assinatura
          </div>
          <h2>Entenda cada mês da sua energia solar.</h2>
          <p>
            Quando o valor mudar, compare as contas e veja o que pesou mais no
            mês.
          </p>
        </div>
        <div className="plan stack">
          <h3>
            <SunMedium />
            Plano mensal
          </h3>
          <Suspense fallback={<div className="monthly" aria-hidden="true" />}>
            <MonthlyPrice />
          </Suspense>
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
              Você pode preencher os dados de qualquer distribuidora cadastrada.
              Em PDFs com texto selecionável, o leitor tenta identificar os
              campos. Confira os valores antes de continuar.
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
              A estimativa exige dados de consumo, geração e injeção, uma tarifa
              residencial B1 convencional vigente e as regras aplicáveis à
              instalação. Se faltar alguma informação, você ainda pode consultar
              o resumo da fatura.
            </p>
          </details>
          <details>
            <summary>Minha fatura fica salva?</summary>
            <p>
              O PDF é lido no seu dispositivo. Só o resumo é salvo na sua conta,
              se você escolher essa opção. Você pode excluí-lo em Contas
              anteriores.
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
