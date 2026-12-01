import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomInt } from "node:crypto";
import { decodeEventLog, encodeAbiParameters, hexToBytes, keccak256, toHex } from "viem";
import { mldsa87 } from "@qorechain/pqc";
import { envelopeFromText, open } from "@qorechain/qoreseal";
import * as wasm from "node-tfhe";
import { encryptWasm, fetchPublicKey, submitInput } from "@fhish/node/src/client.mjs";
import { combinePartials } from "@fhish/node/src/shared.mjs";
import { ROOT, abi, dep, dir, evm, evmReceipt, participant, preflight, proof, pub, put, read, roles, run, save, sleep } from "./session.mjs";

const manifestFile = path.join(ROOT,"deployments/diana.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile));
const tally = manifest.tally;
const gateway = process.env.FHISH_DIANA_RELAYER ?? "https://fhish-api.201-18-198-162.sslip.io";
const nodes = process.env.FHISH_DIANA_NODES?.split(",") ?? [0,1,2].map(i => gateway + "/node" + i);
const call = (name, args) => ({address:tally, abi:abi("SecretTally"), functionName:name, args});
const poll = (name, args, block) => read(tally,"SecretTally",name,args,block);
async function eventOf(receipt, address, contract, name) {
  const rc = await pub.getTransactionReceipt({hash:receipt.hash});
  for (const log of rc.logs.filter(l => l.address.toLowerCase() === address.toLowerCase())) {
    try {
      const e = decodeEventLog({abi:abi(contract),...log});
      if (e.eventName === name) return e.args;
    } catch {}
  }
  throw Error("Missing " + name + " in " + receipt.hash);
}
async function refusal(who, contract, address, fn, args, expected, block) {
  try {
    await pub.simulateContract({account:who.sender.hex, address, abi:abi(contract), functionName:fn, args, blockNumber:block});
  } catch (err) {
    const name = err.walk?.(e=>e.data?.errorName)?.data?.errorName;
    assert.equal(name,expected, "Unexpected simulation response: " + (name ?? err.shortMessage));
    return {method:fn,caller:who.sender.hex,block:Number(block),revert:name};
  }
  throw Error(fn + " unexpectedly allowed");
}
async function peek(id, org) {
  const block = await pub.getBlockNumber();
  const [handle] = await poll("tallies",[id],block);
  assert.deepEqual(await poll("results",[id],block),[]);
  return {handle, privateRequest:await refusal(org,"FhishDecryptionOracle",dep.oracle,"requestUserDecryption",[handle],"NotAllowed",block),
    publicRequest:await refusal(org,"FhishDecryptionOracle",dep.oracle,"requestDecryption",[handle,"0x00000000"],"NotPubliclyDecryptable",block)};
}
function privateBallot(role) {
  const file = path.join(dir,role + ".choice");
  if (!fs.existsSync(file)) fs.writeFileSync(file,String(randomInt(3)),{mode:0o600,flag:"wx"});
  return Number(fs.readFileSync(file,"utf8"));
}
async function unseal(role, voter, id) {
  const handle = await poll("ballotOf",[id,voter.sender.hex]);
  const tx = await evm(role + ".receipt",voter,{address:dep.oracle,abi:abi("FhishDecryptionOracle"),functionName:"requestUserDecryption",args:[handle]});
  const req = await eventOf(tx,dep.oracle,"FhishDecryptionOracle","UserDecryptionRequested");
  const answers = [], indices = [];
  for (const url of nodes) {
    const r = await fetch(url + "/user-decrypt",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:String(req.id)}),signal:AbortSignal.timeout(45000)});
    if (!r.ok) continue;
    const a = await r.json();
    assert([0,1,2].includes(a.node) && !indices.includes(a.node));
    const key = await read(dep.committee,"FhishCommittee","nodeKeyHash",[BigInt(a.node)]);
    assert.equal(keccak256(a.mldsaPublicKey),key);
    const envelope = envelopeFromText(a.envelope);
    const digest = keccak256(encodeAbiParameters([{type:"string"},{type:"uint256"},{type:"address"},{type:"uint256"},{type:"bytes32"}],
      ["FHISH_USERDEC_V1",9800n,dep.oracle,req.id,keccak256(envelope)]));
    assert(mldsa87.verify(hexToBytes(a.mldsaPublicKey),hexToBytes(digest),hexToBytes(a.signature)));
    const plain = open({chainId:"qorechain-diana",purpose:"fhish-user-decrypt",envelope,keys:voter.sealKeys,
      aad:new TextEncoder().encode([req.id,handle,voter.sender.hex.toLowerCase()].join("|"))});
    const part = JSON.parse(new TextDecoder().decode(plain));
    assert.equal(part.node,a.node);
    answers.push(part); indices.push(a.node);
    if (new Set(answers.flatMap(p=>Object.keys(p.partials))).size === 3) break;
  }
  assert(indices.length>=2 && answers.every(a=>a.digest===answers[0].digest && JSON.stringify(a.bodies)===JSON.stringify(answers[0].bodies)));
  const shares = Object.assign({},...answers.map(a=>a.partials));
  assert.equal(Object.keys(shares).length,3);
  assert.equal(Number(combinePartials(answers[0],shares)),privateBallot(role));
  return {voter:voter.sender.hex,request:String(req.id),handle,verifiedNodes:indices,matched:true,transaction:tx};
}
run(async () => {
  await preflight();
  const org = participant("organiser");
  const title = "Which space should the festival open next?";
  const options = ["The reading room","The riverside stage","The community garden"];
  const tx = await evm("createElection",org,call("createElection",[title,options,BigInt(process.env.TALLY_DURATION_BLOCKS ?? 300)]));
  const {id,closesAt} = await eventOf(tx,tally,"SecretTally","ElectionCreated");
  proof.election ??= {id:String(id),title,options,closesAt:Number(closesAt)};
  if (!proof.election.openingPrivacy) proof.election.openingPrivacy = await peek(id,org);
  manifest.election = {id:String(id),create:tx,closesAt:Number(closesAt)};
  put(manifestFile,manifest);
  if (proof.status === "provisioned") proof.status = "open";
  save();
  if (process.argv.includes("--open-only")) return;
  if (proof.status === "pass") return;
  const status = await fetch(gateway+"/status",{signal:AbortSignal.timeout(8000)});
  if (!status.ok) throw Error("Diana input gateway unavailable, HTTP " + status.status);
  const health = await status.json();
  assert.equal(health.network,"diana");
  assert.equal(health.executor.toLowerCase(),dep.executor.toLowerCase());
  const netKey = await fetchPublicKey(gateway);
  const voters = roles.slice(1);
  proof.ballots ??= {};
  for (const role of voters) {
    const voter = participant(role);
    const name = role + ".vote";
    if (!proof.transactions[name]) {
      assert(await pub.getBlockNumber() < closesAt, "Voting deadline passed");
      const t = performance.now();
      const list = await encryptWasm(wasm,netKey,5,BigInt(privateBallot(role)));
      const encryptMs = Math.round(performance.now()-t);
      const input = await submitInput(gateway,{ty:5,list,user:voter.sender.hex,app:tally});
      const digest = await poll("ballotDigest",[id,input.handle,voter.sender.hex]);
      const sig = toHex(mldsa87.sign(voter.pq.secretKey,hexToBytes(digest)));
      proof.ballots[role] = {address:voter.sender.hex,ciphertextBytes:(list.length-2)/2,encryptMs,handle:input.handle};
      save();
      await evm(name,voter,call("vote",[id,input.handle,input.proof,toHex(voter.pq.publicKey),sig]));
    } else await evm(name,voter,{});
    const cast = await eventOf(proof.transactions[name],tally,"SecretTally","BallotCast");
    assert.equal(cast.voter.toLowerCase(),voter.sender.hex.toLowerCase()); assert.equal(cast.id,id);
    proof.ballots[role].transaction = proof.transactions[name]; save();
  }
  if (!proof.election.sealed) {
    proof.election.sealed = await peek(id,org);
    const e = await poll("election",[id],BigInt(proof.election.sealed.publicRequest.block));
    assert.equal(e.ballots,5n); assert(!e.closed && !e.finalised);
    save();
  }
  while (await pub.getBlockNumber() < closesAt) await sleep(3500);
  const close = await evm("close",org,call("close",[id]));
  proof.status = "awaiting committee"; save();
  const deadline = Date.now()+900000;
  while (!(await poll("election",[id])).finalised) {
    if (Date.now()>deadline) throw Error("Committee has not finalised all counts");
    await sleep(5000);
  }
  const results = (await poll("results",[id])).map(Number);
  const expected = options.map((_,i)=>voters.filter(r=>privateBallot(r)===i).length);
  assert.deepEqual(results,expected);
  const logs = await pub.getContractEvents({address:tally,abi:abi("SecretTally"),eventName:"Counted",args:{id},fromBlock:BigInt(close.block),toBlock:"latest",strict:true});
  assert.equal(new Set(logs.map(l=>l.args.option)).size,options.length);
  proof.counts = [];
  for (const l of logs) {
    const r = await read(dep.oracle,"FhishDecryptionOracle","receipts",[l.args.requestId]);
    const signers = [0,1,2].filter(i=>(r[5]>>BigInt(i))&1n);
    assert(signers.length>=2 && r[6]===l.blockNumber && Number(r[1])===results[l.args.option]);
    proof.counts.push({option:l.args.option,votes:Number(r[1]),signers,receiptHash:r[7],request:String(l.args.requestId),transaction:await evmReceipt(l.transactionHash)});
  }
  proof.results = results; proof.receipts ??= {}; save();
  for (const role of voters) {
    proof.receipts[role] ??= await unseal(role,participant(role),id); save();
  }
  proof.status = "pass"; save();
  Object.assign(manifest.election,{close,ballots:voters.map(r=>proof.ballots[r].transaction),counts:proof.counts,receipts:voters.map(r=>proof.receipts[r].transaction)});
  put(manifestFile,manifest);
});
