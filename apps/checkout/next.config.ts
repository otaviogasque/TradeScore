import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
// Em produção (Vercel) NODE_ENV é sempre "production", inclusive em preview —
// não dá pra usar isDev pra diferenciar prod de dev/preview. API_ORIGIN permite
// apontar o proxy /api pra API de dev (ex: configurada com credenciais sandbox)
// sem tocar em nenhuma lógica de branch — só uma env var por ambiente na Vercel.
const apiOrigin = process.env.API_ORIGIN || "https://trade-score-api.vercel.app";

// Este app nunca deve ficar embutido em iframe de terceiros (frame-ancestors 'none' +
// X-Frame-Options DENY). O pagamento com cartão é sempre um redirecionamento direto
// para a página hospedada pela Asaas (não embutido via iframe) — a Asaas bloqueia
// deliberadamente esse embutimento (X-Frame-Options/CSP do lado dela), confirmado em
// teste real. Por isso não há necessidade de liberar frame-src para o domínio da Asaas.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      `connect-src 'self' http://localhost:3001 ${apiOrigin}`,
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },

  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: isDev
          ? "http://localhost:3001/api/:path*"
          : `${apiOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
