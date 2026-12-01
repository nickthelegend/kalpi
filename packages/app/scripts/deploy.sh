#!/usr/bin/env bash
# Build the site and deploy it with the /api/relay function to the Vercel project secret-tally-qorechain.
# The relayer keys live in the project's encrypted environment (RELAYER_EVM_KEY, RELAYER_MLDSA_SEED, V2_TALLY,
# V2_POLL); this script never reads or prints them.
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm build
mkdir -p dist/api
cp api/relay.mjs api/_relay.mjs dist/api/
cp vercel.json dist/vercel.json
node -e '
const app = require("./package.json");
const fs = require("fs");
fs.writeFileSync("dist/package.json", JSON.stringify({ name: "secret-tally-site", private: true, type: "module",
  dependencies: { viem: app.dependencies.viem, "@qorechain/qoresign": app.dependencies["@qorechain/qoresign"] } }, null, 2));'
cd dist
vercel link --yes --project secret-tally-qorechain >/dev/null
vercel deploy --prod --yes
