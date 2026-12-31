import { spawnSync } from "node:child_process";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const [target, expectedBuild, ...rest] = process.argv.slice(2);
const waitSeconds = Number(rest[0] ?? 0);
if (!target || !expectedBuild || !Number.isInteger(waitSeconds) || waitSeconds < 0 || waitSeconds > 1800) {
  throw new Error("Usage: npm run release:check -- <site-url> <expected-build-directory> [wait-seconds, maximum 1800]");
}
const site = new URL(target);
if (!["http:", "https:"].includes(site.protocol)) throw new Error("The target must be an HTTP(S) URL.");
const started = performance.now();
console.log(`START ${new Date().toISOString()} ${site.href} against ${expectedBuild}`);
const remaining = () => waitSeconds * 1000 - (performance.now() - started);
const run = (file, args, options) => spawnSync(process.execPath, [
  fileURLToPath(new URL(file, import.meta.url)), ...args,
], { encoding: "utf8", ...options });

let verified;
do {
  verified = run("./verify-release.mjs", [site.href, expectedBuild], { timeout: 15000 });
  if (verified.status === 0 || remaining() <= 0 || verified.error) break;
  await setTimeout(Math.min(3000, remaining()));
} while (remaining() > 0);

if (verified.status !== 0) {
  process.stderr.write(verified.stdout || verified.stderr || String(verified.error));
  throw new Error("Deployment rejected because the HTTP responses did not match the expected build.");
}
const inventory = JSON.parse(verified.stdout);
console.log(`PASS ${inventory.length} runtime files, HTML SHA-256 ${inventory.find(item => item.path === "index.html").sha256}`);

const smokeBudget = waitSeconds ? Math.max(1, Math.floor(Math.min(150000, remaining()))) : 150000;
const smoke = run("../tests/release-smoke.mjs", [], {
  env: { ...process.env, CULTURE_SPOT_TEST_URL: site.href },
  stdio: "inherit",
  timeout: smokeBudget,
});
if (smoke.status !== 0) throw new Error(`Browser gate failed: ${smoke.error ?? smoke.signal ?? smoke.status}`);
console.log(`PASS ${new Date().toISOString()} ${((performance.now() - started) / 1000).toFixed(1)}s`);
