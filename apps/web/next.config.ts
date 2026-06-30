import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    async rewrites() {
        return [
            {
                source: '/api/:path*',
                destination: 'https://trade-score-api.vercel.app/api/:path*',
            },
        ];
    },
};

export default nextConfig;
