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
  // Basic CSP — blocks inline scripts and restricts sources (tighten further in L-03)
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // www.gstatic.com: o Firebase Auth carrega recursos de lá durante o
      // signInWithPopup do SAML. Sem ele o CSP bloqueia o próprio login.
      `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval'" : ""} https://apis.google.com https://accounts.google.com https://*.firebaseapp.com https://www.gstatic.com`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      `connect-src 'self' http://localhost:3001 ${apiOrigin} https://*.googleapis.com https://apis.google.com https://accounts.google.com https://*.firebaseio.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://viacep.com.br https://nominatim.openstreetmap.org https://api.zippopotam.us https://open.er-api.com`,
      "frame-src https://*.firebaseapp.com https://accounts.google.com https://*.google.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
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
