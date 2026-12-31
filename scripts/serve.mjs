import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createSessionApi } from "./sessions/api.mjs";

import { googleTeacherAccess } from "./teacher-access.mjs";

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
};
const files = new Map();
for (const relative of await readdir(base, { recursive: true })) {
  const type = mime[extname(relative)];
  if (!type || relative.split("/").some(part => part.startsWith("."))) continue;
  const route = "/" + relative.split("/").map(encodeURIComponent).join("/");
  const data = await readFile(new URL(route.slice(1), base));
  files.set(route, { type, data, gzip: type.startsWith("text/") && data.length >= 1024 ? gzipSync(data) : null });
}
files.set("/", files.get("/index.html"));

const portArg = process.argv.indexOf("--port");
const port = Number(process.env.PORT ?? (portArg < 0 ? 8080 : process.argv[portArg + 1]));
export function createCultureServer({ env = process.env, teacher = googleTeacherAccess(env) } = {}) {
  const sessionApi = createSessionApi({ env, teacher });
  return createServer((request, response) => {
    const path = request.url.split("?")[0];
    if (path.startsWith("/teacher/")) {
      return void teacher.handle(request, response, path).then(found => {
        if (!found) response.writeHead(404, { "Cache-Control": "no-store" }).end();
      });
    }
    if (path === "/api/sessions" || path.startsWith("/api/sessions/")) return void sessionApi(request, response, path);
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const file = files.get(path);
    if (!file) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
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
      ...(file.gzip && { Vary: "Accept-Encoding" }),
      ...(compressed && { "Content-Encoding": "gzip" }),
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    }).end(request.method === "HEAD" ? undefined : data);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createCultureServer();
  server.listen(port, "0.0.0.0", () => console.log(`CULTURE SPOT listening on port ${server.address().port}`));
}
