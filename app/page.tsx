import Link from "next/link";
import Image from "next/image";
import { ArrowDown, LogIn, SunMedium, ArrowUpRight } from "lucide-react";
import { Brand, Plan } from "@/components/common";
import { price } from "@/lib/backend";
import { Gallery, Motion } from "./gallery";
import "./home.css";
export const dynamic = "force-dynamic";
export default async function Home() {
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
            <a href="#exemplo">Exemplo</a>
            <a href="#plano">Assinatura</a>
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
            <figcaption>Exemplo fictício</figcaption>
          </figure>
        </div>
      </section>
      <section id="como" className="wrap section">
        <div className="sectionTitle">
          <h2>O produto por dentro</h2>
          <p>Do PDF à explicação, em uma só tela.</p>
        </div>
        <Gallery />
      </section>
      <section id="exemplo" className="story section">
        <div className="wrap split">
          <div>
            <div className="signature">
              <SunMedium />
              Exemplo fictício
            </div>
            <h2>
              Minha conta subiu mesmo com o mesmo consumo. <em>Por quê?</em>
            </h2>
            <p>
              Em novembro, os últimos 80 kWh de créditos reduziram a conta em{" "}
              <b>R$ 68,00</b>. Em dezembro, o saldo já tinha acabado. A casa
              usou os mesmos 300 kWh da rede nos dois meses.
            </p>
          </div>
          <div className="chart">
            <div className="bars">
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
            <table>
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
                uso da rede e R$ 20,00 de iluminação pública. Valores
                ilustrativos.
              </p>
            </details>
          </div>
        </div>
      </section>
      <section className="wrap section split offer" id="plano">
        <div>
          <div className="signature">
            <SunMedium />
            Assinatura
          </div>
          <h2>Entenda cada mês da sua energia solar.</h2>
          <details>
            <summary>Quais contas são aceitas?</summary>
            <p>
              Você pode preencher os dados da conta de qualquer distribuidora
              cadastrada. Em PDFs com texto, o leitor tenta identificar os
              campos. A estimativa em reais depende de tarifa residencial B1
              convencional vigente e dos dados da instalação.
            </p>
          </details>
          <details>
            <summary>Preciso do aplicativo das placas?</summary>
            <p>
              Para entender a cobrança, basta a fatura. Para estimar economia,
              informe também a geração das placas no período. O valor em reais
              exige dados de injeção e regras tarifárias verificadas.
            </p>
          </details>
        </div>
        <Plan price={await price()} />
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
