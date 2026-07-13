import type { Metadata } from "next";
import { Geist, Geist_Mono, Sora } from "next/font/google";
import { Toaster } from "sonner";
import { Providers } from "./providers";
import "@/styles/globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Self-hospedada via next/font — evita o @import externo render-blocking que
// existia em globals.css (fonts.googleapis.com + roundtrip extra pro CSS/arquivo).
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
      className={`${geistSans.variable} ${geistMono.variable} ${sora.variable} h-full antialiased`}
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
