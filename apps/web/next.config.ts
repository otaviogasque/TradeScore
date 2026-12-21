import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
// Em produção (Vercel) NODE_ENV é sempre "production", inclusive em preview —
// não dá pra usar isDev pra diferenciar prod de dev/preview. API_ORIGIN permite
// apontar o proxy /api pra API de dev (ex: configurada com credenciais sandbox)
// sem tocar em nenhuma lógica de branch — só uma env var por ambiente na Vercel.
const apiOrigin = process.env.API_ORIGIN || "https://trade-score-api.vercel.app";

const securityHeaders = [
  // Prevent clickjacking
  { key: "X-Frame-Options", value: "DENY" },
  // Block MIME-type sniffing
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Limit referrer exposure
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Disable unused browser features
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  // HSTS explícito e igual ao da API (helmet em apps/api/src/main.ts): 2 anos,
  // subdomínios e preload. Antes o front dependia do padrão da Vercel e a API do
  // padrão do helmet, com max-age diferentes (VULN-003).
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // A Content-Security-Policy NÃO fica aqui: precisa de um nonce novo por
  // requisição, então é montada no proxy.ts (ver src/lib/security/csp.ts).
];

const nextConfig: NextConfig = {
  // Sem "X-Powered-By: Next.js" — não anunciar a tecnologia (medido em produção
  // na auditoria de 21/12/2026).
  poweredByHeader: false,
  // bfcache: nenhum destes headers deve incluir Cache-Control: no-store/no-cache —
  // isso desabilita o back/forward cache do navegador pra todas as páginas.
  // Não adicionar 'unload'/'beforeunload' listeners, WebSocket/EventSource persistente,
  // ou Service Worker sem revalidar esse impacto.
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
