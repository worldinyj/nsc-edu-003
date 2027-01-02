// CULTURE SPOT SP · static preview server for Google AI Studio Build (npm start, port 3000).
// Serves the solo play screen and the synthetic projector demo only: no API, no sessions, no data collection.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.argv[2] ?? fileURLToPath(new URL(".", import.meta.url)));
const PORT = Number(process.env.PORT ?? 3000);
const MIME = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png" };
const HEADERS = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'" };

createServer(async (request, response) => {
  const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
  if (path === "/") { response.writeHead(302, { ...HEADERS, Location: "/spot/#play" }).end(); return; }
  if (path.startsWith("/api/")) { response.writeHead(404, { ...HEADERS, "Content-Type": "application/json" }).end('{"error":"static-preview"}'); return; }
  const parts = path.split("/").filter(Boolean);
  if (parts.some(part => part.startsWith(".")) || path.includes("\\") || path.includes("\0")) { response.writeHead(404, HEADERS).end(); return; }
  let file = resolve(ROOT, ...parts);
  if (path.endsWith("/")) file = resolve(file, "index.html");
  if (!file.startsWith(ROOT + sep) || !MIME[extname(file)]) { response.writeHead(404, HEADERS).end(); return; }
  try {
    if (!(await stat(file)).isFile()) throw new Error("not a file");
    const data = await readFile(file);
    response.writeHead(200, { ...HEADERS, "Content-Type": MIME[extname(file)], "Cache-Control": "no-cache" }).end(data);
  } catch {
    response.writeHead(404, HEADERS).end();
  }
}).listen(PORT, "0.0.0.0", () => console.log(`CULTURE SPOT SP static preview on port ${PORT} (synthetic, no data collection)`));
