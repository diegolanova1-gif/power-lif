import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=()" },
];

const nextConfig: NextConfig = {
  // Solo dev: permite abrir la app en 127.0.0.1 (cookies separadas de localhost) para probar dos sesiones a la vez
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    // Revisits within 30s render from the client cache; writes call router.refresh() to invalidate
    staleTimes: { dynamic: 30 },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
