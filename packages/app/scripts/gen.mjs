// Only app-owned output is generated. Vite resolves the Fhish browser SDK's
// two configuration imports here, including its committee hashes from chain.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../../", import.meta.url));
const out = path.join(root, "packages/app/src/generated");
fs.mkdirSync(out, { recursive: true });
const save = (name, data) => fs.writeFileSync(path.join(out, name + ".json"), JSON.stringify(data));
const abi = (name) =>
  JSON.parse(fs.readFileSync(path.join(root, "packages/contracts/out", name + ".sol", name + ".json"))).abi;
const file = path.join(root, "deployments/local.json");
const d = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : null;
const active = d?.nodes && d?.fhish ? d : null;
const names = [
  "SealKeyRegistry",
  "FhishCommittee",
  "FhishExecutor",
  "FhishSettlement",
  "FhishDecryptionOracle",
];
save("abi", Object.fromEntries(names.map((n) => [n, abi(n)])));
save("deployments", {
  deployments: { local: active?.fhish },
  public: { local: { nodes: active?.nodes ?? [] } },
});
save("tally", {
  abi: abi("SecretTally"),
  deployment: active && { tally: d.tally, deployedAt: d.deployedAt },
});
