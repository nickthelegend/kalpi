// Local stack for the Secret Tally app: devchain + Fhish (contracts, coprocessor, 3 decryption nodes) + SecretTally,
// with one open election. Stays up until Ctrl-C, then stops everything it started.
//   node packages/node/src/serve.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startDevchain } from "@fhish/devchain/src/server.mjs";
import { clients, log } from "@fhish/node/src/lib.mjs";
import { setup } from "@fhish/node/src/setup.mjs";
import { deploy, accountKeys } from "@fhish/node/src/deploy.mjs";
import { startCoprocessor } from "@fhish/node/src/coprocessor.mjs";
import { startNode } from "@fhish/node/src/kms-node.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const network = "local";
const NODES = [0, 1, 2].map((i) => `http://127.0.0.1:${8710 + i}`);
for (const d of ["coprocessor", "node0", "node1", "node2", "watchtower"]) fs.rmSync(path.join(ROOT, "vendor/fhish/.data/local", d), { recursive: true, force: true });
const devchain = await startDevchain({ port: 8645 });
setup(network);
const dep = await deploy(network);
const keys = accountKeys(network);
const org = clients(network, keys.deployer);
const T = JSON.parse(fs.readFileSync(path.join(ROOT, "packages/contracts/out/SecretTally.sol/SecretTally.json"), "utf8"));
let hash = await org.wallet.deployContract({ abi: T.abi, bytecode: T.bytecode.object, args: [dep.executor, dep.oracle], gas: 8_000_000n });
const tally = (await org.pub.waitForTransactionReceipt({ hash })).contractAddress;
hash = await org.wallet.writeContract({ address: tally, abi: T.abi, functionName: "createElection", args: ["Which QoreChain upgrade should ship first?", ["ML-KEM wallet recovery", "Scoped EVM windows by default", "PQ light client checkpoints"], 120n], gas: 6_000_000n });
await org.pub.waitForTransactionReceipt({ hash });
fs.mkdirSync(path.join(ROOT, "deployments"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "deployments", `${network}.json`), JSON.stringify({ network, chainId: 98000, tally, organiser: org.account.address, deployedAt: dep.deployedAt, fhish: dep }, null, 1));
const services = [await startCoprocessor({ network, privateKey: keys.coprocessor, batchEveryMs: 1500 })];
for (let i = 0; i < 3; i++) services.push(await startNode({ network, index: i, port: 8710 + i, privateKey: keys[`node${i}`], peers: NODES.filter((_, j) => j !== i), coprocessorUrl: "http://127.0.0.1:8701", pollMs: 1000 }));
log("tally-serve", "ready", { tally, rpc: "http://127.0.0.1:8645", relayer: "http://127.0.0.1:8701" });
const stop = async () => {
  for (const s of services) await s.close().catch(() => {});
  await devchain.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
