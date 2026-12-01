// POST /api/relay: submit one QoreX-wallet-signed ballot to SecretTally.voteSigned. GET: relayer and window status.
import { RelayError, relayBallot, status } from "./_relay.mjs";

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const cfg = { tally: process.env.V2_TALLY, poll: process.env.V2_POLL };
  res.setHeader("cache-control", "no-store");
  try {
    if (!cfg.tally || !cfg.poll) throw new RelayError(503, "Setup required: V2_TALLY and V2_POLL are not configured.", "SetupRequired");
    if (req.method === "GET") return res.status(200).json(await status(process.env, cfg));
    if (req.method !== "POST") return res.status(405).json({ error: "Use GET or POST.", code: "Method" });
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    return res.status(200).json(await relayBallot(process.env, cfg, body));
  } catch (e) {
    const status = e instanceof RelayError ? e.status : 500;
    return res.status(status).json({ error: e instanceof RelayError ? e.message : "The relayer failed: " + String(e.shortMessage ?? e.message).slice(0, 200), code: e.code ?? "Error" });
  }
}
