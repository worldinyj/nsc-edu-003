import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve, relative as relativePath, extname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const build = process.argv[3]
  ? pathToFileURL(resolve(process.argv[3]) + "/")
  : new URL("../dist/", import.meta.url);
const extensions = new Set([".html", ".css", ".mjs", ".js", ".webp", ".png", ".mp3"]);
const assets = (await readdir(build, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => relativePath(fileURLToPath(build), resolve(entry.parentPath, entry.name)))
  .filter(path => extensions.has(extname(path)) && !path.split("/").some(part => part.startsWith(".")))
  .sort();
if (!assets.includes("index.html")) throw new Error("The expected build has no index.html.");

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const endpoint = process.argv[2] && new URL(process.argv[2]);
if (endpoint && !endpoint.pathname.endsWith("/")) endpoint.pathname += "/";
const results = await Promise.all(assets.map(async path => {
  const relative = path.split("/").map(encodeURIComponent).join("/");
  const expected = digest(await readFile(new URL(relative, build)));
  if (!endpoint) return { path, sha256: expected };
  const address = new URL(path === "index.html" ? "./" : relative, endpoint);
  try {
    const response = await fetch(address, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!response.ok) return { path, status: response.status, matches: false, expected };
    const actual = digest(Buffer.from(await response.arrayBuffer()));
    return { path, status: response.status, matches: actual === expected, sha256: actual, expected };
  } catch (error) {
    return { path, matches: false, error: error.message, expected };
  }
}));
console.log(JSON.stringify(results, null, 2));
if (endpoint && results.some(result => !result.matches)) process.exitCode = 1;
