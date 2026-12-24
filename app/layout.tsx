import OwnerLink from "./entrar/invite";
import { previewProof } from "@/lib/access";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Connectivity } from "@/components/connectivity";
export const metadata: Metadata = {
  title: "Conta Clara | Sua fatura solar, explicada.",
  description:
    "Entenda os créditos de energia solar e as cobranças da sua conta de luz.",
  icons: { icon: "/sol.svg", apple: "/icone-192.png" },
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0B2049" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {previewProof(process.env) && <OwnerLink />}
        <Connectivity />
        {children}
      </body>
    </html>
  );
}
