import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { formatEther, hexToBytes, keccak256, parseEther, toHex } from "viem";
import { buildRegisterPqKeyMessage } from "@qorechain/qoresign";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { mldsa87 } from "@qorechain/pqc";
import { field, message, signerFor, windowMessage } from "./native.mjs";
import {
  ROOT,
  abi,
  artifact,
  dep,
  evm,
  get,
  native,
  participant,
  preflight,
  proof,
  pub,
  put,
  read,
  roles,
  run,
  save,
  upstream,
} from "./session.mjs";

run(async () => {
  await preflight();
  const block = await pub.getBlockNumber();
  const start = await pub.getBalance({
    address: dep.deployer,
    blockNumber: block,
  });
  proof.budget ??= {
    deployer: dep.deployer,
    firstCheckedBlock: Number(block),
    initialBalanceQor: formatEther(start),
    reserveQor: "10",
    maximumQor: "15",
    fundingUqor: {
      organiser: "2200000",
      ...Object.fromEntries(roles.slice(1).map((r) => [r, "1000000"])),
    },
  };
  const people = Object.fromEntries(roles.map((r) => [r, participant(r)]));
  for (const [r, p] of Object.entries(people))
    proof.accounts[r] ??= { hex: p.sender.hex, native: p.sender.bech32 };
  save();
  if (!proof.transactions.funding?.block) {
    const key = fs
      .readFileSync(path.join(upstream, ".env"), "utf8")
      .match(/^FHISH_DEPLOYER_KEY=(0x[0-9a-fA-F]{64})\s*$/m)?.[1];
    assert(key, "Missing Fhish deployer");
    const payer = signerFor(
      key,
      path.join(upstream, ".data/diana/keys/accounts/deployer.mldsa.seed"),
    );
    assert.equal(payer.sender.hex.toLowerCase(), dep.deployer.toLowerCase());
    const sends = [];
    let total = 0n;
    for (const r of roles) {
      if (!proof.transactions.funding)
        assert.equal(
          await pub.getBalance({ address: people[r].sender.hex }),
          0n,
        );
      const amount = proof.budget.fundingUqor[r];
      total += BigInt(amount);
      sends.push({
        typeUrl: "/cosmos.bank.v1beta1.MsgSend",
        value: message(
          field(1, payer.sender.bech32),
          field(2, people[r].sender.bech32),
          field(3, message(field(1, "uqor"), field(2, amount))),
        ),
      });
    }
    await native("funding", payer, sends, "hybrid", async (fee) => {
      const cost = (total + fee) * 10n ** 12n;
      assert(cost <= parseEther("15"));
      assert(
        (await pub.getBalance({ address: dep.deployer })) >=
          parseEther("10") + cost,
      );
    });
  }
  proof.budget.balanceAfterFundingQor ??= formatEther(
    await pub.getBalance({ address: dep.deployer }),
  );
  save();
  for (const r of roles) {
    const p = people[r];
    const rest = "https://api-testnet.qore.host";
    await native(
      r + ".registerMLDSA",
      p,
      [
        buildRegisterPqKeyMessage({
          chainId: "qorechain-diana",
          account: p.sender.bech32,
          pqKey: p.pq,
          classicalPublicKey: p.classical.publicKey,
        }),
      ],
      "classicalOnly",
    );
    const k = await fetchPqKeyStatus({ rest, address: p.sender.bech32 });
    assert(
      k.registered &&
        k.possessionProven &&
        Buffer.from(k.publicKey).equals(p.pq.publicKey),
    );
    await native(r + ".registerKEM", p, [
      {
        typeUrl: "/qorechain.pqc.v1.MsgRegisterKEMKey",
        value: message(
          field(1, p.sender.bech32),
          field(2, 2n),
          field(3, p.sealKeys.mlkemPublicKey),
        ),
      },
    ]);
    const kem = await get("/qorechain/pqc/v1/kem/" + p.sender.bech32);
    assert(
      kem.found &&
        Buffer.from(kem.key.public_key, "base64").equals(
          p.sealKeys.mlkemPublicKey,
        ),
    );
  }
  const org = people.organiser;
  await native("organiser.creationWindow", org, [
    windowMessage(org, [], 1, 240, 800000),
  ]);
  const contract = artifact("SecretTally");
  const deploy = await evm("deploy", org, {
    abi: contract.abi,
    bytecode: contract.bytecode.object,
    args: [dep.executor, dep.oracle],
  });
  const tally = deploy.contractAddress;
  assert.equal(
    (await read(tally, "SecretTally", "fhishExecutor")).toLowerCase(),
    dep.executor.toLowerCase(),
  );
  assert.equal(
    (await read(tally, "SecretTally", "oracle")).toLowerCase(),
    dep.oracle.toLowerCase(),
  );
  const manifest = {
    network: "qorechain-diana",
    chainId: 9800,
    tally,
    deployedAt: deploy.block,
    deployer: org.sender.hex,
    deployment: deploy,
    runtimeCodeHash: keccak256(await pub.getCode({ address: tally })),
    creationBytecodeHash: keccak256(contract.bytecode.object),
    constructorArguments: [dep.executor, dep.oracle],
    fhish: {
      executor: dep.executor,
      oracle: dep.oracle,
      committee: dep.committee,
      settlement: dep.settlement,
      sealKeys: dep.sealKeys,
      keySetId: dep.keySetId,
    },
    proof: "../docs/proof/diana-e2e.json",
  };
  const file = path.join(ROOT, "deployments/diana.json");
  if (fs.existsSync(file)) {
    const previous = JSON.parse(fs.readFileSync(file));
    assert.equal(previous.tally, tally);
    if (previous.election) manifest.election = previous.election;
  }
  put(file, manifest);
  for (const r of roles) {
    const p = people[r],
      targets = [tally, dep.oracle, dep.sealKeys];
    const previous =
      proof.transactions[r + ".scope"]?.block &&
      (await get("/qorechain/pqc/v1/evm_window/" + p.sender.bech32));
    const scopeName =
      previous && !previous.live
        ? r + ".renewScope." + previous.expiry_height
        : r + ".scope";
    await native(scopeName, p, [windowMessage(p, targets, 12, 3200, 1500000)]);
    const w = await get("/qorechain/pqc/v1/evm_window/" + p.sender.bech32);
    assert.deepEqual(
      w.allowed_targets.map((t) => t.toLowerCase()).sort(),
      targets.map((t) => t.toLowerCase()).sort(),
    );
    const pk = toHex(p.pq.publicKey),
      kem = toHex(p.sealKeys.mlkemPublicKey),
      x = toHex(p.sealKeys.x25519PublicKey);
    const d = await read(dep.sealKeys, "SealKeyRegistry", "bindingDigest", [
      p.sender.hex,
      keccak256(kem),
      x,
    ]);
    const sig = toHex(mldsa87.sign(p.pq.secretKey, hexToBytes(d)));
    await evm(r + ".sealBinding", p, {
      address: dep.sealKeys,
      abi: abi("SealKeyRegistry"),
      functionName: "register",
      args: [kem, x, pk, sig],
    });
    const binding = await read(dep.sealKeys, "SealKeyRegistry", "keys", [
      p.sender.hex,
    ]);
    assert.equal(binding[0], keccak256(kem));
    assert.equal(binding[1], x);
    assert.equal(binding[2], keccak256(pk));
    Object.assign(proof.accounts[r], {
      mlDsa87KeyHash: binding[2],
      possessionProven: true,
      mlKem1024KeyHash: binding[0],
      scope: targets,
      expiryBlock: Number(w.expiry_height),
    });
    save();
  }
  if (proof.status === "provisioning") proof.status = "provisioned";
  save();
});
