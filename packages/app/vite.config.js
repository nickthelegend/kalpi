import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  server: { port: 5191, strictPort: true, fs: { allow: [path.resolve(__dirname, "../..")] } },
  preview: { port: 5191, strictPort: true },
  optimizeDeps: { exclude: ["tfhe"] },
  build: { target: "es2022", chunkSizeWarningLimit: 8000 },
  worker: { format: "es" },
});
