// Public configuration of the Docker deployment serving localhost.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { accountKeys } from "@fhish/node/src/deploy.mjs";
import { clients } from "@fhish/node/src/lib.mjs";

export const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const artifact = (name) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, "packages/contracts/out", name + ".sol", name + ".json")));
export const abi = (name) => artifact(name).abi;
export async function localRelayer() {
  const file = path.join(ROOT, ".data/docker-deployment.json");
  if (!fs.existsSync(file))
    throw new Error("Setup required. Start the Docker stack with ./scripts/local.sh app or verify.");
  const dep = JSON.parse(fs.readFileSync(file));
  const org = clients("local", accountKeys("local").deployer);
  const status = await (await fetch("http://127.0.0.1:8701/status")).json();
  if ((await org.pub.getChainId()) !== 98000 || status.executor.toLowerCase() !== dep.executor.toLowerCase())
    throw new Error("The local RPC and Docker deployment must match the running Fhish relayer.");
  const nodes = await Promise.all(
    [0, 1, 2].map(async (index) => ({
      index,
      mldsaKeyHash: await org.pub.readContract({
        address: dep.committee,
        abi: abi("FhishCommittee"),
        functionName: "nodeKeyHash",
        args: [BigInt(index)],
      }),
    })),
  );
  return { dep, org, nodes };
}

export async function deployTally({ org, dep }) {
  const t = artifact("SecretTally");
  const hash = await org.wallet.deployContract({
    abi: t.abi,
    bytecode: t.bytecode.object,
    args: [dep.executor, dep.oracle],
    gas: 8_000_000n,
  });
  const receipt = await org.pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success" || !receipt.contractAddress)
    throw new Error("Secret Tally deployment reverted");
  return receipt;
}
