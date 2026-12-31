import { cp, readFile, writeFile } from "node:fs/promises";

const publicFiles = new URL("../public/", import.meta.url);
const template = new URL("../src/index.html", import.meta.url);
const dist = new URL("../dist/", import.meta.url);
const [html, css, engine, scenes, course, app, classroomQr] = await Promise.all([
  readFile(template, "utf8"),
  ...["style.css", "engine.mjs", "scenes.mjs", "course.mjs", "app.mjs"].map(name =>
    readFile(new URL(name, publicFiles), "utf8")
  ),
  readFile(new URL("assets/classroom-qr.png", publicFiles)),
]);

const script = [
  '(() => { "use strict";',
  engine.replace(/^export /gm, ""),
  scenes.replace(/^export /gm, ""),
  course.replace(/^export /gm, ""),
  app.replace(/^import .*\n/gm, ""),
  "})();",
].join("\n").replace(/<\/script/gi, "<\\/script");

const bundled = html
  .replace('src="./assets/classroom-qr.png"', () => `src="data:image/png;base64,${classroomQr.toString("base64")}"`)
  .replace('<link rel="stylesheet" href="./style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="./app.mjs"></script>', () => `<script type="module">\n${script}\n</script>`);
if (bundled === html || bundled.includes('src="./app.mjs"') || !bundled.includes('src="data:image/png;base64,')) {
  throw new Error("CULTURE SPOT page is missing its bundle markers.");
}
await writeFile(new URL("index.html", publicFiles), bundled);
await cp(publicFiles, dist, { recursive: true });
console.log("CULTURE SPOT built to public/index.html and dist/");
