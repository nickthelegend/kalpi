import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";

// Dev only: serve /api/relay from the same module Vercel runs, with the relayer keys read from .data (never printed).
const devRelay = {
  name: "secret-tally-dev-relay",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/api/relay", async (req, res) => {
      const data = path.resolve(__dirname, "../../.data/diana-election");
      const v2 = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../docs/proof/diana-v2.json"), "utf8"));
      const read = (f) => fs.existsSync(path.join(data, f)) ? fs.readFileSync(path.join(data, f), "utf8").trim() : undefined;
      process.env.RELAYER_EVM_KEY ??= read("relayer.evm");
      process.env.RELAYER_MLDSA_SEED ??= read("relayer.dsa");
      process.env.V2_TALLY ??= v2.tally;
      process.env.V2_POLL ??= v2.poll.id;
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const { default: handler } = await server.ssrLoadModule("/api/relay.mjs");
      const shim = { statusCode: 200, setHeader: (k, v) => res.setHeader(k, v), status(c) { this.statusCode = c; return this; }, json(o) { res.statusCode = this.statusCode; res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); } };
      await handler({ method: req.method, body: raw || undefined }, shim);
    });
  },
};

// The hosted Fhish relayer only allows its own site's origin, so this app reaches it same-origin under /relayer
// (Vite proxy here, a Vercel rewrite in production: vercel.json).
const relayer = { "/relayer": { target: "https://fhish-api.201-18-198-162.sslip.io", changeOrigin: true, rewrite: (p) => p.replace(/^\/relayer/, "") } };

export default defineConfig({
  plugins: [
    react(),
    devRelay,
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
