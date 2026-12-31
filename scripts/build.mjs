import { cp, readFile, writeFile } from "node:fs/promises";
import { Script } from "node:vm";
import { scenes as courseScenes } from "../public/scenes.mjs";
import { contentEdition } from "../public/course.mjs";

const publicFiles = new URL("../public/", import.meta.url);
const template = new URL("../src/index.html", import.meta.url);
const dist = new URL("../dist/", import.meta.url);
const [html, css, engine, scenes, course, sessions, app] = await Promise.all([
  readFile(template, "utf8"),
  ...["style.css", "engine.mjs", "scenes.mjs", "course.mjs", "sessions.mjs", "app.mjs"].map(name =>
    readFile(new URL(name, publicFiles), "utf8")
  ),
]);

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("The app version must be numeric.");
const contentMeta = '<meta name="culture-spot-content-edition" content="development">';
const releaseMeta = '<meta name="culture-spot-version" content="development">';

const script = [
  '(() => { "use strict";',
  engine.replace(/^export /gm, ""),
  scenes.replace(/^export /gm, ""),
  course.replace(/^export /gm, ""),
  sessions.replace(/^export /gm, ""),
  app.replace(/^import .*\n/gm, ""),
  "})();",
].join("\n").replace(/<\/script/gi, "<\\/script");

new Script(script, { filename: "culture-spot-bundle.js" });

const qrSources = [...html.matchAll(/src="(\.\/assets\/[a-z-]+-qr\.png)"/g)];
const qrImages = await Promise.all(qrSources.map(async ([attribute, path]) => {
  const image = await readFile(new URL(path, publicFiles));
  return [attribute, `src="data:image/png;base64,${image.toString("base64")}"`];
}));
const withQrImages = qrImages.reduce((page, [attribute, encoded]) => page.replace(attribute, () => encoded), html);

const bundled = withQrImages
  .replace(contentMeta, () => `<meta name="culture-spot-content-edition" content="${contentEdition}">`)
  .replace(releaseMeta, () => `<meta name="culture-spot-version" content="${version}">`)
  .replace('<link rel="stylesheet" href="./style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="./app.mjs"></script>', () => `<script type="module">\n${script}\n</script>`);
if (!html.includes(contentMeta) || !html.includes(releaseMeta) || bundled === html || bundled.includes('src="./app.mjs"') || qrImages.length === 0) {
  throw new Error("CULTURE SPOT page is missing its bundle markers.");
}
await writeFile(new URL("index.html", publicFiles), bundled);
const pilotTemplate = await readFile(new URL("../tools/pilot/record.html", import.meta.url), "utf8");
const pilotMarker = '/* PILOT_BUILD */ { release: "개발", edition: "개발", clues: {} }';
if (!pilotTemplate.includes(pilotMarker)) throw new Error("The pilot sheet is missing its build marker.");
const pilotInfo = {
  release: version,
  edition: contentEdition,
  clues: Object.fromEntries(courseScenes.map(scene => [scene.id, scene.spots.map(spot => [spot.id, spot.title])])),
};
const pilot = pilotTemplate.replace(pilotMarker, () => JSON.stringify(pilotInfo).replace(/</g, "\\u003c"));
await writeFile(new URL("pilot.html", publicFiles), pilot);
await cp(publicFiles, dist, { recursive: true });
console.log("CULTURE SPOT built to public/index.html and dist/");
