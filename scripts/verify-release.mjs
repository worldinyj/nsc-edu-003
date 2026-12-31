import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { scenes } from "../public/scenes.mjs";

const build = new URL("../dist/", import.meta.url);
const assets = [
  "index.html", "recovery-sw.js",
  ...scenes.map(({ image }) => image.replace(/^\.\//, "")),
  ...scenes.map(({ image }) => image.replace("./assets/", "assets/thumbs/")),
  ...scenes.map(({ image }) => image.replace("./assets/", "assets/mobile/")),
  ...scenes.map(({ id }) => `assets/classroom-qr-${id}.png`),
];
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const endpoint = process.argv[2] && new URL(process.argv[2]);
if (endpoint && !endpoint.pathname.endsWith("/")) endpoint.pathname += "/";
const results = await Promise.all(assets.map(async path => {
  const expected = digest(await readFile(new URL(path, build)));
  if (!endpoint) return { path, sha256: expected };
  const address = new URL(path === "index.html" ? "./" : path, endpoint);
  try {
    const response = await fetch(address, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!response.ok) return { path, status: response.status, matches: false };
    const actual = digest(Buffer.from(await response.arrayBuffer()));
    return { path, status: response.status, matches: actual === expected, sha256: actual };
  } catch (error) {
    return { path, matches: false, error: error.message };
  }
}));
console.log(JSON.stringify(results, null, 2));
if (endpoint && results.some(result => !result.matches)) process.exitCode = 1;
