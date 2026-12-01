import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // корень проекта — эта папка (важно для standalone-сборки и трассировки файлов)
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  reactStrictMode: true,
  poweredByHeader: false,
  // standalone-сборка для Docker / собственного сервера университета
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // pg и bcryptjs выполняются только на сервере (Node.js runtime)
  serverExternalPackages: ["pg", "redis"],
  // База знаний (регламенты .md) читается с диска — включаем её в серверный бандл
  outputFileTracingIncludes: {
    "/api/chat": ["./knowledge/**/*"],
    "/api/health": ["./knowledge/**/*"],
  },
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
