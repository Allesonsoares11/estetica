import type { NextConfig } from "next";

// cacheComponents está DESLIGADO de propósito: todas as páginas do app são
// dinâmicas por usuário/clínica (cookies de sessão). Assim os módulos usam o
// modelo clássico de renderização dinâmica, sem exigir <Suspense> em cada leitura.
const nextConfig: NextConfig = {
  // Build para o Dockerfile: .next/standalone traz server.js e só os node_modules usados.
  output: "standalone",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
