import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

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
  server: { port: 5191, strictPort: true, fs: { allow: [path.resolve(__dirname, "../..")] } },
  preview: { port: 5191, strictPort: true },
  optimizeDeps: { exclude: ["tfhe"] },
  build: { target: "es2022", chunkSizeWarningLimit: 8000 },
  worker: { format: "es" },
});
