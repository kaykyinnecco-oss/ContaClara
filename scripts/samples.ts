import { PDFDocument, StandardFonts } from "pdf-lib";
import { mkdirSync, writeFileSync } from "node:fs";
import { family } from "../tests/family";
async function make() {
  mkdirSync(".local", { recursive: true });
  for (const b of family) {
    const pdf = await PDFDocument.create(),
      page = pdf.addPage();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const money = (n: number) => "R$ " + (n / 100).toFixed(2).replace(".", ",");
    const date = (s: string) => s.split("-").reverse().join("/");
    const lines = [
      "EXEMPLO FICTÍCIO - SEM VALOR FISCAL",
      "Enel Rio",
      "B1 Residencial",
      "Perfil solar: Local sem bateria e sem rateio",
      "Município: EXEMPLO",
      "Instalação: 99990001",
      "Referência: " + b.month.slice(5) + "/2026",
      "Período: " + date(b.start) + " a " + date(b.end),
      "Consumo da rede: 300 kWh",
      "Energia injetada: " + b.injected + " kWh",
      "Energia compensada: " + b.offset + " kWh",
      "Saldo anterior: " + b.before + " kWh",
      "Créditos usados: " + b.used + " kWh",
      "Saldo final: " + b.balance + " kWh",
      "Energia TE: " + money(b.charges.energy!),
      "Uso da rede: " + money(b.charges.grid!),
      "Iluminação pública: " + money(2000),
      "Total a pagar: " + money(b.total),
    ];
    lines.forEach((l, i) => {
      const [a, v] = l.split(": ");
      page.drawText(a, { font, x: 50, y: 770 - i * 35, size: 14 });
      if (v)
        page.drawText(v, {
          font,
          x: b.month.endsWith("11") ? 310 : 270,
          y: 770 - i * 35,
          size: 14,
        });
    });
    writeFileSync(".local/" + b.month + ".pdf", await pdf.save());
  }
}
void make();
