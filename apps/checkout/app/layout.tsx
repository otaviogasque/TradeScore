import type { Metadata } from "next";
import { connection } from "next/server";
import "./globals.css";

export const metadata: Metadata = {
  title: "TradeScore — Pagamento",
  description: "Conclua o pagamento da sua negociação com o TradeScore",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Toda página renderiza por requisição: é o preço da CSP com nonce (proxy.ts).
  // O Next só põe o nonce nos scripts durante a renderização no servidor; uma
  // página gerada no build sairia sem ele e ficaria em branco.
  await connection();

  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
