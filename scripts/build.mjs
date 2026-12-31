import { cp, readFile, writeFile } from "node:fs/promises";

const publicFiles = new URL("../public/", import.meta.url);
const template = new URL("../src/index.html", import.meta.url);
const dist = new URL("../dist/", import.meta.url);
const [html, css, engine, scenes, app] = await Promise.all([
  readFile(template, "utf8"),
  ...["style.css", "engine.mjs", "scenes.mjs", "app.mjs"].map(name =>
    readFile(new URL(name, publicFiles), "utf8")
  ),
]);

const script = [
  '(() => { "use strict";',
  engine.replace(/^export /gm, ""),
  scenes.replace(/^export /gm, ""),
  app.replace(/^import .*\n/gm, ""),
  "})();",
].join("\n").replace(/<\/script/gi, "<\\/script");

const bundled = html
  .replace('<link rel="stylesheet" href="./style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="./app.mjs"></script>', () => `<script type="module">\n${script}\n</script>`);
if (bundled === html || bundled.includes('src="./app.mjs"')) {
  throw new Error("CULTURE SPOT page is missing its bundle markers.");
}
await writeFile(new URL("index.html", publicFiles), bundled);
await cp(publicFiles, dist, { recursive: true });
console.log("CULTURE SPOT built to public/index.html and dist/");
