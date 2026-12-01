import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// The hosted Fhish relayer only allows its own site's origin, so this app reaches it same-origin under /relayer
// (Vite proxy here, a Vercel rewrite in production: vercel.json).
const relayer = { "/relayer": { target: "https://fhish-api.201-18-198-162.sslip.io", changeOrigin: true, rewrite: (p) => p.replace(/^\/relayer/, "") } };

export default defineConfig({
  plugins: [
    react(),
    {
      name: "tally-fhish-config",
      enforce: "pre",
      resolveId(id, importer) {
        if (
          importer?.endsWith("/src/lib/fhish.js") &&
          ["../generated/abi.json", "../generated/deployments.json"].includes(id)
        ) {
          return path.resolve(__dirname, "src/generated", path.basename(id));
        }
      },
    },
  ],
  server: { port: 5191, strictPort: true, proxy: relayer, fs: { allow: [path.resolve(__dirname, "../..")] } },
  preview: { port: 5191, strictPort: true, proxy: relayer },
  optimizeDeps: { exclude: ["tfhe"] },
  build: { target: "es2022", chunkSizeWarningLimit: 8000 },
  worker: { format: "es" },
});
