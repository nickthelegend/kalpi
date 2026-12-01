// Browser end-to-end of "Vote with your own QoreX wallet" on qorechain-diana, with the official QoreX test double
// (@qorechain/qorex-wallet-mock, "planned" profile, which has signArbitrary). Signing is real (QoreSign hybrid,
// ML-DSA-87) and the account is a test judge whose ML-DSA-87 key is registered on Diana (packages/node/src/diana/v2-judge.mjs).
// The mnemonic is read from .data and handed to the page's init script; it is never printed.
//   node scripts/qorex-e2e.mjs [baseUrl] [shotsDir]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createQorexMock } from "@qorechain/qorex-wallet-mock";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const BASE = process.argv[2] ?? "http://localhost:5191";
const SHOTS = process.argv[3] ?? path.join(ROOT, "docs/shots");
const mnemonic = fs.readFileSync(path.join(ROOT, ".data/diana-election/judge.mnemonic"), "utf8").trim();
const accountIndex = Number(process.env.JUDGE_INDEX ?? 0);
const mock = createQorexMock({ mnemonic, accountIndex, profile: "planned", chainId: "qorechain-diana" });
console.log("test judge", mock.addresses().native);

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
try {
  for (const [w, h, tag] of [[1440, 900, "1440"], [375, 812, "375"]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: tag === "375" ? 2 : 1, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript({ content: mock.initScript() });
    await page.goto(BASE + "/#judges");
    const judges = page.locator("#judges");
    await judges.waitFor({ timeout: 30000 });
    await judges.getByRole("button", { name: "Connect QoreX", exact: true }).click();
    await page.getByRole("button", { name: /QoreX/ }).filter({ hasNotText: "Connect" }).first().click();
    await judges.getByRole("button", { name: /qor1|0x/ }).first().waitFor({ timeout: 20000 }).catch(() => {});
    await judges.locator(".choice").nth(tag === "1440" ? 0 : 2).click();
    await judges.getByRole("button", { name: /Seal, sign in QoreX and cast/ }).click();
    const done = judges.locator(".verdict, .state-error");
    await done.first().waitFor({ timeout: 120000 });
    const text = await done.first().innerText();
    console.log(tag, text.replace(/\s+/g, " ").slice(0, 400));
    await judges.screenshot({ path: path.join(SHOTS, `site-qorex-vote-${tag}.png`) });
    console.log(tag, "overflow", await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "errors", JSON.stringify(errors));
    await ctx.close();
  }
} finally {
  await browser.close();
}
