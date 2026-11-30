// Generate the app's config: the SecretTally ABI and deployment (this repo) and Fhish's client config (the
// vendor/fhish submodule's dashboard generator, which reads Fhish's deployment).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
execFileSync("node", [path.join(root, "vendor/fhish/packages/dashboard/scripts/gen.mjs")], { stdio: "inherit" });
const out = path.join(here, "../src/generated");
fs.mkdirSync(out, { recursive: true });
const abi = JSON.parse(fs.readFileSync(path.join(root, "packages/contracts/out/SecretTally.sol/SecretTally.json"), "utf8")).abi;
const depFile = path.join(root, "deployments/local.json");
const dep = fs.existsSync(depFile) ? JSON.parse(fs.readFileSync(depFile, "utf8")) : null;
fs.writeFileSync(path.join(out, "tally.json"), JSON.stringify({ abi, deployment: dep && { tally: dep.tally, organiser: dep.organiser, deployedAt: dep.deployedAt } }));
console.log(JSON.stringify({ tally: dep?.tally ?? null }));
