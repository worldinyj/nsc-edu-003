import { cp, stat } from "node:fs/promises";

const source = new URL("../public/", import.meta.url);
const build = new URL("../dist/", import.meta.url);
await cp(source, build, { recursive: true });
await stat(new URL("index.html", build));
console.log("CULTURE SPOT built to dist/");
