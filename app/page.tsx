import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  LogIn,
  SunMedium,
  ArrowUpRight,
  FileText,
  ChartNoAxesColumn,
} from "lucide-react";
import { Brand } from "@/components/common";

import { Motion } from "./gallery";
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
            <Link href="/suporte">Ajuda</Link>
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
              Entenda sua
              <br />
              conta de luz
              <br />
              <em>com energia solar</em>
            </h1>
            <p>
              Veja quanto a energia solar abateu, o que ainda foi cobrado e o
              que mudou desde o mês passado.
            </p>
            <Link href="/entrar" className="btn">
              Entrar no Conta Clara <ArrowRight />
            </Link>
          </div>
          <figure className="showcase">
            <div className="phone">
              <div className="glass">
                <i />
                <Image
                  src="/escolha.webp"
                  alt="Tela para escolher a fatura em PDF ou preencher os dados manualmente"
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
      <section id="como" className="wrap clarity">
        <h2>Da fatura ao resumo</h2>
        <div className="steps">
          <article>
            <FileText />
            <h3>Escolha a conta</h3>
            <p>
              Abra o PDF da distribuidora ou preencha os dados à mão. O arquivo
              fica no seu aparelho.
            </p>
          </article>
          <article>
            <SunMedium />
            <h3>Confira a compensação</h3>
            <p>
              Veja quanto da energia da rede foi coberto por créditos e quanto
              ficou para pagar.
            </p>
          </article>
          <article>
            <ChartNoAxesColumn />
            <h3>Compare os meses</h3>
            <p>
              Salve os resumos que quiser e acompanhe as mudanças no consumo e
              na cobrança.
            </p>
          </article>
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
