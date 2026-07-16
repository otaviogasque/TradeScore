import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TradeScore — Pagamento",
  description: "Conclua o pagamento da sua negociação com o TradeScore",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
