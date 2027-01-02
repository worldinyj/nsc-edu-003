// CULTURE SPOT SP · dependency-free lint (track C).
// 1) node --check every SP .mjs  2) JSON.parse every content/*.json, then the scene pool and its class sets
// 3) no tab indentation / trailing whitespace in SP track files (reports only; never rewrites files).
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const problems = [];
const walk = dir => (existsSync(dir) ? readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  if (name.startsWith(".") || name === "node_modules") return [];
  return statSync(path).isDirectory() ? walk(path) : [path];
}) : []);
const rel = path => relative(root, path);

const sp = [...walk(join(root, "public/spot")), ...walk(join(root, "server")), ...walk(join(root, "tests/spot")),
  ...walk(join(root, "scripts")).filter(path => /\/spot-[^/]+\.mjs$/.test(path))];
const modules = sp.filter(path => path.endsWith(".mjs"));

for (const file of modules) {
  try { execFileSync(process.execPath, ["--check", file], { stdio: "pipe" }); }
  catch (error) { problems.push(`${rel(file)}: 구문 오류\n${String(error.stderr ?? error.message).trim()}`); }
}

const jsonFiles = walk(join(root, "content")).filter(path => path.endsWith(".json"));
const parsed = {};
for (const file of jsonFiles) {
  try { parsed[rel(file)] = JSON.parse(readFileSync(file, "utf8")); } catch (error) { problems.push(`${rel(file)}: JSON 오류 ${error.message}`); }
}
// Same checks the server runs at start-up: scene pool (>= 3 scenes, 4 regions each) and catalog sets (3 existing scenes each).
const scenes = parsed[join("content", "scenes.json")];
const framework = parsed[join("content", "framework.json")];
const catalog = parsed[join("content", "catalog.json")];
if (scenes && framework && catalog) {
  const { validateCatalog, validateContent } = await import(new URL("../public/spot/spot-engine.mjs", import.meta.url).href);
  for (const message of validateContent(scenes, framework)) problems.push(`content/scenes.json: ${message}`);
  for (const message of validateCatalog(catalog, scenes)) problems.push(`content/catalog.json: ${message}`);
}

const owned = {
  C: [join(root, "public/spot/spot-aggregate.mjs"), ...walk(join(root, "server")), join(root, "tests/spot/engine.test.mjs"),
    join(root, "tests/spot/aggregate.test.mjs"), join(root, "tests/spot/server.test.mjs"), join(root, "scripts/spot-lint.mjs"), join(root, "docs/spot/TEST_LOG.md")],
  B: [join(root, "public/spot/index.html"), join(root, "public/spot/spot.css"), join(root, "public/spot/spot-ui.mjs"),
    ...walk(join(root, "public/spot/assets")).filter(path => path.endsWith(".svg")), join(root, "tests/spot/dom.test.mjs")],
};
let checkedStyle = 0;
for (const [track, list] of Object.entries(owned)) {
  for (const file of list.filter(path => existsSync(path))) {
    checkedStyle += 1;
    readFileSync(file, "utf8").split("\n").forEach((line, i) => {
      if (/^\t/.test(line)) problems.push(`${rel(file)}:${i + 1}: 탭 들여쓰기 (트랙 ${track})`);
      if (/[ \t]+$/.test(line)) problems.push(`${rel(file)}:${i + 1}: 줄 끝 공백 (트랙 ${track})`);
    });
  }
}

console.log(`spot-lint: 모듈 ${modules.length}개 구문 검사, JSON ${jsonFiles.length}개, 장면 ${scenes?.scenes?.length ?? 0}개·묶음 ${catalog?.catalog?.length ?? 0}개 검증, 스타일 검사 ${checkedStyle}개`);
if (problems.length) {
  console.error(`spot-lint 실패 ${problems.length}건:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("spot-lint 통과");
