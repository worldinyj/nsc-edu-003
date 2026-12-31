import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname } from "node:path";
import { gzipSync } from "node:zlib";

const build = new URL("../dist/index.html", import.meta.url);
const base = !process.argv.includes("--source") && existsSync(build)
  ? new URL("../dist/", import.meta.url)
  : new URL("../public/", import.meta.url);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".mp3": "audio/mpeg",
};
const pilot = process.argv.includes("--pilot");
const files = new Map();
function store(route, type, data) {
  files.set(route, { type, data, gzip: type.startsWith("text/") && data.length >= 1024 ? gzipSync(data) : null });
}

for (const relative of await readdir(base, { recursive: true })) {
  const type = mime[extname(relative)];
  if (!type || relative.split("/").some(part => part.startsWith("."))) continue;
  const route = "/" + relative.split("/").map(encodeURIComponent).join("/");
  let data = await readFile(new URL(route.slice(1), base));
  if (pilot && route === "/index.html") {
    data = Buffer.from(data.toString("utf8").replace(
      '<meta name="culture-spot-pilot" content="off">', '<meta name="culture-spot-pilot" content="on">'));
  }
  store(route, type, data);
}
files.set("/", files.get("/index.html"));
if (pilot) {
  store("/pilot/", mime[".html"], await readFile(new URL("../tools/pilot/record.html", import.meta.url)));
}

const portArg = process.argv.indexOf("--port");
const port = Number(process.env.PORT ?? (portArg < 0 ? 8080 : process.argv[portArg + 1]));
const server = createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const path = request.url.split("?")[0];
  const file = files.get(path);
  if (!file) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    return;
  }
  const media = file.type === "audio/mpeg";
  const range = media && /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
  if (range) {
    const length = file.data.length;
    const [, first, last] = range;
    const start = first ? Number(first) : Math.max(0, length - Number(last));
    const end = first && last ? Math.min(Number(last), length - 1) : length - 1;
    if (start >= length || start > end) {
      response.writeHead(416, { "Content-Range": `bytes */${length}` }).end();
      return;
    }
    const piece = file.data.subarray(start, end + 1);
    response.writeHead(206, { "Content-Type": file.type, "Accept-Ranges": "bytes",
      "Content-Range": `bytes ${start}-${end}/${length}`, "Content-Length": piece.length,
      "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
    response.end(request.method === "HEAD" ? undefined : piece);
    return;
  }
  const gzipAccepted = (request.headers["accept-encoding"] ?? "").split(",").some(value => {
    const [coding, quality = "q=1"] = value.trim().toLowerCase().split(";");
    return (coding === "gzip" || coding === "*") && Number(quality.trim().slice(2)) > 0;
  });
  const compressed = gzipAccepted && file.gzip;
  const data = compressed || file.data;
  response.writeHead(200, {
    "Content-Type": file.type,
    "Content-Length": data.length,
    ...(media && { "Accept-Ranges": "bytes" }),
    ...(file.gzip && { Vary: "Accept-Encoding" }),
    ...(compressed && { "Content-Encoding": "gzip" }),
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
  }).end(request.method === "HEAD" ? undefined : data);
});
const host = pilot ? (process.env.CULTURE_SPOT_PILOT_HOST || "127.0.0.1") : "0.0.0.0";
server.listen(port, host, () => console.log(`CULTURE SPOT listening on port ${server.address().port}`));
