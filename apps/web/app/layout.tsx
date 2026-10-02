import type { Metadata } from "next";
import { Geist_Mono, Montserrat, Sora } from "next/font/google";
import { connection } from "next/server";
import { Toaster } from "sonner";
import { Providers } from "./providers";
import "@/styles/globals.css";

// Fonte oficial do design system (ver token set "02 — Tipografia") — usada em
// todo o texto de interface/conteúdo, substituindo o Geist Sans que estava aqui antes.
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Self-hospedada via next/font — evita o @import externo render-blocking que
// existia em globals.css (fonts.googleapis.com + roundtrip extra pro CSS/arquivo).
// Mantida só pra wordmark da logo (Logo.tsx) — é uma marca, não texto de
// conteúdo, então fica fora da regra "só Montserrat" do design system.
const sora = Sora({
  variable: "--font-sora",
  weight: "700",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Só o nome do produto: na largura real de uma aba o sufixo era cortado no meio
  // ("TradeScore — Sistema de Gestã"), então ele não informava nada e só roubava
  // espaço do que identifica a aba. A descrição completa segue em `description`,
  // que é o que buscadores e prévias de link leem.
  title: "TradeScore",
  description: "Plataforma de gestão de cobrança e negociação",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Toda página renderiza por requisição. É o preço da CSP com nonce (VULN-003,
  // ver proxy.ts): o Next só põe o nonce nos scripts durante a renderização no
  // servidor, e uma página gerada no build sairia sem ele — com a CSP nova,
  // nenhum script dela rodaria e a tela ficaria em branco.
  await connection();

  return (
    <html
      lang="pt-BR"
      className={`${montserrat.variable} ${geistMono.variable} ${sora.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          {children}
        </Providers>
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
