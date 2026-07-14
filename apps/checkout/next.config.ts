import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Este app nunca deve ficar embutido em iframe de terceiros (frame-ancestors 'none' +
// X-Frame-Options DENY) — isso é sobre COMO outros nos embutem, e é independente de nós
// embutirmos a página de checkout da própria Asaas via <iframe> (permitido em frame-src
// abaixo). Se a Asaas bloquear esse embutimento do lado dela, o fallback é abrir em nova
// aba (ver src/components/card-section.tsx).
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
      "connect-src 'self' http://localhost:3001 https://trade-score-api.vercel.app",
      "frame-src https://*.asaas.com",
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
          : "https://trade-score-api.vercel.app/api/:path*",
      },
    ];
  },
};

export default nextConfig;
