import type { Metadata } from "next";
import { Geist_Mono, Montserrat, Sora } from "next/font/google";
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
  title: "TradeScore — Sistema de Gestão de Cobrança",
  description: "Plataforma de gestão de cobrança e negociação",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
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
