// Attach the ballot desk to a local Docker relayer. Reopening the app on
// the same chain keeps its polls. A new deployment starts with zero polls.
import fs from "node:fs";
import path from "node:path";
import { ROOT, localRelayer, deployTally } from "./local.mjs";
const stack = await localRelayer();
const { dep, org, nodes } = stack;
const file = path.join(ROOT, "deployments/local.json");
const previous = fs.existsSync(file) && JSON.parse(fs.readFileSync(file));
const previousTx =
  previous?.deploymentTx &&
  (await org.pub.getTransactionReceipt({ hash: previous.deploymentTx }).catch(() => null));
if (
  previousTx?.blockHash !== previous?.blockHash ||
  !previousTx ||
  previous.fhish.coprocessorKeyHash !== dep.coprocessorKeyHash
) {
  const receipt = await deployTally(stack);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file + ".tmp",
    JSON.stringify({
      network: "local",
      tally: receipt.contractAddress,
      deployedAt: Number(receipt.blockNumber),
      deploymentTx: receipt.transactionHash,
      blockHash: receipt.blockHash,
      fhish: dep,
      nodes,
    }),
  );
  fs.renameSync(file + ".tmp", file);
}
console.log("Ballot desk attached to the local Docker deployment.");
