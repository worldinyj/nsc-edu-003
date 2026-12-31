import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { Script } from "node:vm";

const publicFiles = new URL("../public/", import.meta.url);
const template = new URL("../src/index.html", import.meta.url);
const dist = new URL("../dist/", import.meta.url);
const privateBuild = new URL("../dist-private/", import.meta.url);
const [html, css, engine, scenes, course, sound, app] = await Promise.all([
  readFile(template, "utf8"),
  ...["style.css", "engine.mjs", "scenes.mjs", "course.mjs", "sound.mjs"].map(name =>
    readFile(new URL(name, publicFiles), "utf8")
  ),
  readFile(new URL("../src/app.mjs", import.meta.url), "utf8"),
]);

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("The app version must be numeric.");
const releaseMeta = '<meta name="culture-spot-version" content="development">';

const teacherJs = /\/\* teacher-only:start \*\/[\s\S]*?\/\* teacher-only:end \*\//g;
const teacherHtml = /<!-- teacher-only:start -->[\s\S]*?<!-- teacher-only:end -->/g;

function makeScript(teacherAccess) {
  return [
    '(() => { "use strict";',
    engine.replace(/^export /gm, ""),
    scenes.replace(/^export /gm, ""),
    course.replace(/^export /gm, ""),
    sound.replace(/^export /gm, ""),
    (teacherAccess ? app : app.replace(teacherJs, "").replace(/^[ \t]+$/gm, "")).replace(/^import .*\n/gm, ""),
    "})();",
  ].join("\n").replace(/<\/script/gi, "<\\/script");
}

const qrSources = [...html.matchAll(/src="(\.\/assets\/[a-z-]+-qr\.png)"/g)];
const qrImages = await Promise.all(qrSources.map(async ([attribute, path]) => {
  const image = await readFile(new URL(path, publicFiles));
  return [attribute, `src="data:image/png;base64,${image.toString("base64")}"`];
}));
const withQrImages = qrImages.reduce((page, [attribute, encoded]) => page.replace(attribute, () => encoded), html);

function bundle(teacherAccess) {
  const script = makeScript(teacherAccess);
  new Script(script, { filename: "culture-spot-bundle.js" });
  return (teacherAccess ? withQrImages : withQrImages.replace(teacherHtml, "").replace(/^[ \t]+$/gm, ""))
    .replace(releaseMeta, () => `<meta name="culture-spot-version" content="${version}">`)
    .replace('<link rel="stylesheet" href="./style.css">', () => `<style>\n${css}\n</style>`)
    .replace('<script type="module" src="./app.mjs"></script>', () => `<script type="module">\n${script}\n</script>`);
}

const bundled = bundle(false);
if (!html.includes(releaseMeta) || bundled === html || bundled.includes('src="./app.mjs"') || qrImages.length === 0
  || bundled.includes('id="teach"') || bundled.includes('id="lesson-planner"') || bundled.includes("function renderTeacher(")) {
  throw new Error("CULTURE SPOT page is missing its bundle markers.");
}
await writeFile(new URL("index.html", publicFiles), bundled);
await cp(publicFiles, dist, { recursive: true });
// The previous build copied the combined app module into the public output.
await rm(new URL("app.mjs", dist), { force: true });
await mkdir(privateBuild, { recursive: true });
await writeFile(new URL("teacher.html", privateBuild), bundle(true));
console.log("CULTURE SPOT student and protected teacher builds ready");
