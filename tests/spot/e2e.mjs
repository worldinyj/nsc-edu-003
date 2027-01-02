// CULTURE SPOT SP · real-browser E2E (Playwright Chromium, WebKit or Firefox). Synthetic participants only.
// Local: npm install --no-save --no-package-lock playwright && npx playwright install chromium && node tests/spot/e2e.mjs
// Other engines: SPOT_E2E_ENGINE=webkit or SPOT_E2E_ENGINE=firefox (after npx playwright install webkit firefox).
// CI: .github/workflows/spot-e2e.yml (dev branch only). Failures are printed as ::error:: annotations.
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright";
import { createRequire } from "node:module";
import { createSpotServer, loadContentFiles } from "../../server/spot-server.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const ENGINES = { chromium, webkit, firefox };
const ENGINE = Object.hasOwn(ENGINES, process.env.SPOT_E2E_ENGINE ?? "") ? process.env.SPOT_E2E_ENGINE : "chromium";
const SHOTS = resolve(ROOT, `test-results/spot-e2e/${ENGINE}`);
let axeSource = null;
try { axeSource = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"); } catch { axeSource = null; }
const CI = Boolean(process.env.GITHUB_ACTIONS);
const files = loadContentFiles();
// Scene pictures not yet in the repo (new scenes whose art is made separately): a 404 for these is expected for now.
const missingArt = new Set(files.content.scenes.map(scene => scene.art).filter(art => !existsSync(resolve(ROOT, "public/spot", art))).map(art => art.split("/").pop()));
if (missingArt.size) console.log(`NOTE 아직 없는 장면 그림(404 허용): ${[...missingArt].join(", ")}`);
const results = [];
const check = (ok, name, detail = "") => {
  name = `[${ENGINE}] ${name}`;
  results.push({ ok, name });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok && CI) console.log(`::error title=spot-e2e::${name}${detail ? ` — ${detail}` : ""}`);
};

// Static preview: repo root over HTTP, page at /public/spot/index.html (content base ../../content/ → /content/).
const MIME = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png" };
const staticServer = createServer(async (req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = resolve(ROOT, "." + path);
  if (!file.startsWith(ROOT) || path.includes("..") || !MIME[extname(file)] || file.includes(`${sep}.`)) { res.writeHead(404).end(); return; }
  try { const data = await readFile(file); res.writeHead(200, { "Content-Type": MIME[extname(file)] }).end(data); } catch { res.writeHead(404).end(); }
});
await new Promise(r => staticServer.listen(0, "127.0.0.1", r));
const staticBase = `http://127.0.0.1:${staticServer.address().port}/public/spot/index.html`;

const TOKEN = "e2e-instructor-token-synthetic-0001";
const spot = createSpotServer({ ...files, instructorToken: TOKEN });
await new Promise(r => spot.listen(0, "127.0.0.1", r));
const spotBase = `http://127.0.0.1:${spot.address().port}/`;

await mkdir(SHOTS, { recursive: true });
const browser = await ENGINES[ENGINE].launch();
const problems = [];
const axePages = new Set(); // pages where axe injected its helper stylesheet (WebKit/Firefox may report it against the page CSP)
let sessionDeleted = false; // after the instructor deletes the session, open pages' polls get 404 and stop: expected
async function open(url, options = {}, { beforeGoto } = {}) {
  // beforeGoto(page): attach listeners before the first request (performance budget).
  // Playwright's Firefox has no mobile emulation: it gets the same viewport without isMobile/hasTouch (the only engine-specific option change).
  const { isMobile, hasTouch, ...desktopOptions } = options;
  const context = await browser.newContext({ locale: "ko-KR", ...(ENGINE === "firefox" ? desktopOptions : options) });
  const page = await context.newPage();
  page.on("console", msg => {
    const text = msg.text();
    if (msg.type() !== "error" || text.startsWith("Failed to load resource")) return;
    if (axePages.has(page) && (text.startsWith("Refused to apply a stylesheet") || (/Content-Security-Policy/.test(text) && /style/i.test(text)))) return;
    problems.push(`${url} console: ${text}`);
  });
  // The static preview has no server: its one probe of /api/spot/config is expected to 404.
  const expected = path => path === "/favicon.ico" || (url.startsWith(staticBase) && path === "/api/spot/config") || (sessionDeleted && path.startsWith("/api/spot/sessions/"))
    || (/\/assets\/[^/]+\.webp$/.test(path) && missingArt.has(path.split("/").pop()));
  page.on("response", response => { const path = new URL(response.url()).pathname; if (response.status() >= 400 && !expected(path)) problems.push(`${response.status()} ${path}`); });
  page.on("pageerror", error => problems.push(`${url} pageerror: ${error.message}`));
  if (beforeGoto) await beforeGoto(page);
  await page.goto(url);
  return { context, page };
}

// Automated accessibility scan (axe-core, WCAG 2 A/AA). Runs via evaluate so page CSP does not block it.
async function axeCheck(page, label) {
  if (!axeSource) { console.log(`SKIP axe ${label} — axe-core not installed`); return; }
  axePages.add(page);
  const found = await page.evaluate(async source => {
    if (!window.axe) (0, eval)(source);
    const result = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return result.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes[0]?.target?.join(" ") ?? "" }));
  }, axeSource);
  const serious = found.filter(v => v.impact === "serious" || v.impact === "critical");
  for (const v of found.filter(v => !serious.includes(v))) console.log(`NOTE axe ${label}: ${v.id} (${v.impact}, ${v.nodes}) ${v.sample}`);
  check(serious.length === 0, `[접근성] ${label} 심각·치명 위반 없음`, serious.map(v => `${v.id}×${v.nodes} ${v.sample}`).join(" | "));
}

// Reflow (WCAG 1.4.10) and text resize (WCAG 1.4.4): a 320 CSS px wide screen, then root text at 200% on a 390px phone.
// At 200% the named buttons must stay on screen (not cut off at the sides) and at least 44×44 px.
const sideScroll = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function reflowCheck(page, label, buttons = []) {
  const original = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  const narrow = await sideScroll(page);
  check(narrow <= 1, `[접근성] ${label} 320px 폭 가로 스크롤 없음`, `scrollWidth-clientWidth=${narrow}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const zoomed = await sideScroll(page);
  check(zoomed <= 1, `[접근성] ${label} 글자 200%(390px) 가로 스크롤 없음`, `scrollWidth-clientWidth=${zoomed}`);
  for (const [selector, name] of buttons) {
    const button = page.locator(selector);
    const visible = await button.isVisible();
    if (visible) await button.scrollIntoViewIfNeeded();
    const box = visible ? await button.evaluate(el => {
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), vw: document.documentElement.clientWidth };
    }) : null;
    check(Boolean(box) && box.w >= 44 && box.h >= 44 && box.left >= -1 && box.right <= box.vw + 1,
      `[접근성] ${label} 글자 200%에서 ‘${name}’ 버튼 보임·44px 이상`, JSON.stringify(box));
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  if (original) await page.setViewportSize(original);
}

const office = files.content.scenes[0];
const explanation = office.regions[0].explanation;

// ---- Screen-reader proxy (Chromium only: Playwright's accessibility tree output differs by engine) ----
// Reads the tree Playwright builds for assistive technology (locator.ariaSnapshot, or the older
// page.accessibility.snapshot) and checks what a screen reader would be given. Not a real screen reader:
// real NVDA/VoiceOver/TalkBack runs stay on the device check sheet.
const SR = ENGINE === "chromium";
const squash = text => String(text ?? "").replace(/\s+/g, " ").trim();
const nospace = text => String(text ?? "").replace(/\s+/g, "");
const INTERACTIVE = new Set(["button", "link", "checkbox", "radio", "textbox", "searchbox", "combobox", "switch", "spinbutton", "slider", "tab", "menuitem", "option"]);
// Same idea as revealWords() in tests/spot/dom.test.mjs: words that only appear once a choice is fixed.
const REVEAL_WORDS = (() => {
  const words = new Set(["주된 해석", "함께 생각해 볼 점", "작은 실천", "가상 역할 시나리오", "이 장면을 보는 주된 해석과 같아요", "이렇게 볼 수도 있어요", "다르게 볼 수도 있어요"]);
  for (const scene of files.content.scenes) for (const region of scene.regions) {
    for (const key of ["explanation", "practiceAction", "reflectionPrompt"]) if (region[key]) words.add(squash(region[key]));
  }
  return [...words];
})();

// One line of locator.ariaSnapshot() YAML → { role, name, value, attrs, line } (null for "/url:"-style property lines).
function readQuoted(text, start) { // text[start] === '"': a JSON string
  let i = start + 1;
  while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
  const raw = text.slice(start, i + 1);
  try { return [JSON.parse(raw), i + 1]; } catch { return [raw.slice(1, -1), i + 1]; }
}
function decodeValue(value) {
  const v = value.trim();
  if (v.startsWith('"')) return readQuoted(v, 0)[0];
  if (v.startsWith("'") && v.endsWith("'") && v.length > 1) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}
function parseAriaLine(line) {
  const m = /^(\s*)- (.*)$/.exec(line);
  if (!m) return null;
  let body = m[2];
  let value = null;
  if (body.startsWith("'")) { // YAML single-quoted key, e.g. - 'button "a: b"': value
    let i = 1, key = "";
    while (i < body.length) {
      if (body[i] === "'") { if (body[i + 1] === "'") { key += "'"; i += 2; continue; } break; }
      key += body[i++];
    }
    value = body.slice(i + 1).replace(/^:\s?/, "");
    body = key;
  }
  else if (body.startsWith('"')) { // YAML double-quoted key
    const [key, end] = readQuoted(body, 0);
    value = body.slice(end).replace(/^:\s?/, "");
    body = key;
  }
  const role = /^[a-z][a-z-]*/.exec(body)?.[0];
  if (!role) return null;
  let rest = body.slice(role.length);
  let name = "";
  if (rest.startsWith(' "')) { const [n, end] = readQuoted(rest, 1); name = n; rest = rest.slice(end); }
  else if (rest.startsWith(" /")) { const r = /^ \/((?:\\.|[^\\/])*)\//.exec(rest); if (r) { name = r[1]; rest = rest.slice(r[0].length); } }
  const attrs = {};
  for (let a = /^ \[([^\]]*)\]/.exec(rest); a; a = /^ \[([^\]]*)\]/.exec(rest)) {
    const [k, v = "true"] = a[1].split("="); attrs[k] = v; rest = rest.slice(a[0].length);
  }
  if (value === null) value = rest.startsWith(":") ? rest.slice(1) : "";
  return { role, name: squash(name), value: squash(decodeValue(value)), attrs, level: attrs.level ? Number(attrs.level) : null, line: line.trim().slice(0, 120) };
}
async function accessibleTree(page) {
  const body = page.locator("body");
  if (typeof body.ariaSnapshot === "function") {
    const raw = await body.ariaSnapshot();
    const nodes = raw.split("\n").map(parseAriaLine).filter(Boolean);
    return { source: "ariaSnapshot", raw, nodes };
  }
  if (page.accessibility && typeof page.accessibility.snapshot === "function") {
    const root = await page.accessibility.snapshot({ interestingOnly: true });
    const nodes = [];
    const walk = node => {
      if (!node) return;
      const role = node.role === "image" ? "img" : node.role;
      nodes.push({ role, name: squash(node.name), value: squash(node.value), attrs: {}, level: node.level ?? null, line: `${role} ${JSON.stringify(node.name ?? "")}`.slice(0, 120) });
      for (const child of node.children ?? []) walk(child);
    };
    walk(root);
    return { source: "accessibility.snapshot", raw: "", nodes };
  }
  return null;
}
// regions: the scene's regions (number + label) when a scene board is on screen; art: the expected alt text;
// beforeChoice: nothing of the reveal may be in the tree; mustInclude: text that must be in it (parser sanity).
async function srCheck(page, label, { regions = null, art = null, beforeChoice = false, mustInclude = null } = {}) {
  if (!SR) return;
  let tree = null;
  try { tree = await accessibleTree(page); } catch (error) { console.log(`SKIP [화면낭독기] ${label} — 접근성 트리 읽기 실패: ${error.message}`); return; }
  if (!tree || !tree.nodes.length) { console.log(`SKIP [화면낭독기] ${label} — 이 Playwright에 ariaSnapshot·accessibility.snapshot 없음`); return; }
  const { nodes, source } = tree;
  const spoken = squash(`${nodes.map(n => `${n.name} ${n.value}`).join(" ")} ${tree.raw}`);
  const unnamed = nodes.filter(n => INTERACTIVE.has(n.role) && !n.name);
  check(unnamed.length === 0, `[화면낭독기] ${label} 이름 없는 단추·링크·입력칸 없음`,
    `${source}, 대화형 ${nodes.filter(n => INTERACTIVE.has(n.role)).length}개${unnamed.length ? `; ${unnamed.slice(0, 5).map(n => n.line).join(" | ")}` : ""}`);
  const mains = nodes.filter(n => n.role === "main");
  const h1s = nodes.filter(n => n.role === "heading" && n.level === 1);
  check(mains.length === 1, `[화면낭독기] ${label} main 랜드마크 1개`, `main=${mains.length}`);
  check(h1s.length === 1 && Boolean(h1s[0].name), `[화면낭독기] ${label} h1 제목 1개`, `h1=${h1s.length} ${h1s.map(h => h.name).join(" / ")}`);
  const live = await page.evaluate(() => { const el = document.querySelector("#spot-status"); return el ? { role: el.getAttribute("role"), live: el.getAttribute("aria-live") } : null; });
  const statusNodes = nodes.filter(n => n.role === "status").length;
  check(live?.role === "status", `[화면낭독기] ${label} 상태 알림 영역(#spot-status, role=status)`, `${JSON.stringify(live)}, 트리 status ${statusNodes}개`);
  if (live?.role === "status" && statusNodes === 0) console.log(`NOTE [화면낭독기] ${label}: 빈 status 영역은 ${source}에 나오지 않음(DOM으로 확인)`);
  if (art) {
    const imgs = nodes.filter(n => n.role === "img");
    check(imgs.some(n => n.name === squash(art)), `[화면낭독기] ${label} 장면 그림에 대체 글(alt) 이름`, `img ${imgs.length}개: ${imgs.map(n => n.name.slice(0, 24)).join(" / ")}`);
    check(imgs.every(n => n.name), `[화면낭독기] ${label} 이름 없는 그림 없음`, imgs.filter(n => !n.name).map(n => n.line).join(" | "));
  }
  if (regions) {
    const counts = regions.map(region => nodes.filter(n => n.role === "button" && nospace(n.name).includes(`${region.number}번`) && nospace(n.name).includes(nospace(region.label))).length);
    check(counts.every(count => count >= 2), `[화면낭독기] ${label} 4영역 모두 번호·이름 낭독(그림 번호 + 목록)`, `영역별 단추 수 ${counts.join(",")}`);
  }
  if (beforeChoice) {
    const leaks = REVEAL_WORDS.filter(word => spoken.includes(word));
    check(leaks.length === 0, `[화면낭독기] ${label} 확정 전 해설 낱말 없음`, leaks.slice(0, 3).map(word => word.slice(0, 30)).join(" | "));
  }
  // First 40 characters only, in case a long text is cut in the tree.
  if (mustInclude) check(spoken.includes(squash(mustInclude).slice(0, 40)), `[화면낭독기] ${label} 해설이 낭독 트리에 있음`, source);
}

// ---- 1. solo play across viewports (static preview) ----
const viewports = [
  { name: "320x640", viewport: { width: 320, height: 640 } },
  { name: "390x844", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  { name: "landscape 844x390", viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
  { name: "200% zoom (640x400 @2x)", viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 },
  { name: "desktop 1280x800", viewport: { width: 1280, height: 800 } },
];
for (const vp of viewports) {
  const { name, ...options } = vp;
  const { context, page } = await open(`${staticBase}#play`, options);
  await page.waitForSelector("#view-play .hotspot");
  check(await page.locator("#view-play .scene-pick").count() === 3, `[${name}] 장면 3개`);
  check(await page.locator("#view-play .hotspot").count() === 4 && await page.locator("#view-play .region-item").count() === 4, `[${name}] 핫스폿 4 · 목록 4`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 1, `[${name}] 가로 넘침 없음`, `scrollWidth-clientWidth=${overflow}`);
  const small = await page.evaluate(() => [...document.querySelectorAll("#view-play button, #view-play a")]
    .filter(el => el.offsetParent !== null)
    .map(el => { const r = el.getBoundingClientRect(); return { t: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height) }; })
    .filter(r => r.w < 44 || r.h < 44));
  check(small.length === 0, `[${name}] 터치 대상 44px 이상`, JSON.stringify(small.slice(0, 5)));
  check(!(await page.locator("body").innerText()).includes(explanation), `[${name}] 확정 전 해설 없음`);
  await page.locator('#view-play .hotspot[data-region="office-r1"]').click();
  await page.locator('#play-panel .choice[data-choice="practice"]').click();
  check(!(await page.locator("body").innerText()).includes(explanation), `[${name}] 고르기만 하면 해설 없음`);
  await page.locator("#play-confirm").click();
  const text = await page.locator("#play-panel").innerText();
  check(text.includes(explanation) && text.includes("WP3"), `[${name}] 확정 후 해설·속성 표시`);
  check(!/정답|오답|점수|순위/.test(await page.locator("body").innerText()), `[${name}] 정답·점수·순위 표현 없음`);
  if (name.startsWith("390") || name.startsWith("desktop")) await axeCheck(page, `혼자 탐색 해설 (${name})`);
  await page.screenshot({ path: resolve(SHOTS, `play-${name.replace(/[^a-z0-9]+/gi, "-")}.png`), fullPage: true });
  await context.close();
}

// ---- 1b. first-load performance budget on the solo play screen (static preview, every engine) ----
// Budget: ≤ 1.5 MB transferred and ≤ 20 requests until the first screen has loaded. Timings are diagnostics only.
{
  const BUDGET_BYTES = 1.5 * 1024 * 1024, BUDGET_REQUESTS = 20;
  const measured = [];
  const measure = async request => {
    const url = request.url();
    let body = null, headers = 0, how = "";
    try {
      if (typeof request.sizes === "function") {
        const sizes = await request.sizes();
        if (sizes.responseBodySize > 0) { body = sizes.responseBodySize; how = "sizes"; }
        headers = Math.max(0, sizes.responseHeadersSize ?? 0);
      }
    } catch { /* fall through to the body or header */ }
    const response = await request.response().catch(() => null);
    if (body === null && response) {
      try { body = (await response.body()).length; how = "body"; } catch {
        const length = Number((await response.allHeaders().catch(() => ({})))["content-length"]);
        if (Number.isFinite(length)) { body = length; how = "content-length"; }
      }
    }
    return { url, path: new URL(url).pathname, status: response?.status() ?? 0, bytes: (body ?? 0) + headers, how: how || "unknown" };
  };
  const { context, page } = await open(`${staticBase}#play`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, {
    beforeGoto: p => p.on("requestfinished", request => { if (/^https?:/.test(request.url())) measured.push(measure(request)); }),
  });
  await page.waitForSelector("#view-play .hotspot");
  await page.waitForLoadState("load");
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  const rows = await Promise.all(measured.slice());
  const total = rows.reduce((sum, row) => sum + row.bytes, 0);
  const unknown = rows.filter(row => row.how === "unknown").map(row => row.path);
  check(total <= BUDGET_BYTES, "[성능] 첫 화면 전송량 1.5MB 이하", `${(total / 1024).toFixed(0)} KB${unknown.length ? `; 크기 모름 ${unknown.join(", ")}` : ""}`);
  check(rows.length <= BUDGET_REQUESTS, "[성능] 첫 화면 요청 20개 이하", `${rows.length}개`);
  const biggest = [...rows].sort((a, b) => b.bytes - a.bytes).slice(0, 5).map(row => `${row.path} ${(row.bytes / 1024).toFixed(0)}KB`);
  console.log(`NOTE [성능] 큰 요청: ${biggest.join(", ")}`);
  const sceneArt = new Set(files.content.scenes.map(scene => scene.art.split("/").pop()));
  const artFetched = rows.filter(row => /\/assets\/[^/]+\.webp$/.test(row.path) && sceneArt.has(row.path.split("/").pop())).map(row => row.path.split("/").pop());
  const lazy = await page.evaluate(() => [...document.querySelectorAll("img.scene-art")].map(img => img.getAttribute("loading") ?? "eager"));
  if (artFetched.length <= 1) check(artFetched.every(name => name === office.art.split("/").pop()), "[성능] 첫 화면 장면 그림은 지금 장면 1장만", `${artFetched.join(", ") || "없음"}; img loading=${lazy.join(",")}`);
  else console.log(`NOTE [성능] 첫 화면에서 장면 그림 ${artFetched.length}장을 받음(${artFetched.join(", ")}); img loading=${lazy.join(",")}`);
  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType?.("navigation")?.[0];
    if (nav && nav.loadEventEnd > 0) return { via: "navigation", dcl: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd) };
    const t = performance.timing;
    return t ? { via: "timing", dcl: t.domContentLoadedEventEnd - t.navigationStart, load: t.loadEventEnd - t.navigationStart } : null;
  }).catch(() => null);
  console.log(`NOTE [성능] ${ENGINE} 첫 화면 DOMContentLoaded ${timing?.dcl ?? "?"}ms · load ${timing?.load ?? "?"}ms (${timing?.via ?? "측정 불가"}, 로컬 루프백·합격 기준 아님)`);
  await context.close();
}

// ---- 1c. screen-reader proxy on the solo play screen (Chromium only) ----
if (SR) {
  const { context, page } = await open(`${staticBase}#play`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.waitForSelector("#view-play .hotspot");
  const scene = { regions: office.regions, art: office.artAlt };
  await srCheck(page, "혼자 탐색 장면(고르기 전)", { ...scene, beforeChoice: true });
  await page.locator('#view-play .hotspot[data-region="office-r1"]').click();
  await page.locator('#play-panel .choice[data-choice="practice"]').click();
  await srCheck(page, "혼자 탐색 선택(확정 전)", { ...scene, beforeChoice: true });
  await page.locator("#play-confirm").click();
  await page.waitForSelector('#play-panel [data-reveal="office-r1"]');
  await srCheck(page, "혼자 탐색 확정 후", { ...scene, mustInclude: explanation });
  await context.close();
}

// ---- 1d. class-set picker on the solo play screen (keyboard): the second set shows its own three scenes ----
// The new scenes' pictures may not exist yet, so no image load is asserted here.
{
  const { context, page } = await open(`${staticBase}#play`, { viewport: { width: 390, height: 844 } });
  await page.waitForSelector("#play-sets .set-pick");
  const titles = await page.locator("#play-sets .set-pick strong").allInnerTexts();
  check(titles.join("|") === files.catalog.catalog.map(entry => entry.title).join("|"), `[묶음] 혼자 탐색 위에 수업 묶음 ${files.catalog.catalog.length}개`, titles.join(" / "));
  check(await page.locator("#play-set-spot-daily-3").getAttribute("aria-pressed") === "true" && (await page.locator("#play-overall").innerText()).includes("0 / 12"), "[묶음] 첫 묶음이 기본, 전체 0 / 12");
  await page.locator("#play-set-spot-field-3").focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector('#play-set-spot-field-3[aria-pressed="true"]');
  const field = files.catalog.catalog.find(entry => entry.contentId === "spot-field-3");
  const shown = await page.locator("#view-play .scene-pick").evaluateAll(nodes => nodes.map(node => node.dataset.scene));
  check(shown.length === 3 && shown.join() === field.sceneIds.join(), "[묶음] ‘일터 가까이에서 찾기’로 바꾸면 그 묶음의 장면 3개", shown.join(","));
  check((await page.locator("#play-title").innerText()).trim() === field.title, "[묶음] 제목이 고른 묶음 이름");
  check(await page.evaluate(() => document.activeElement?.id) === "play-set-spot-field-3", "[묶음] 키보드로 바꾼 뒤 포커스가 묶음 단추에 남음");
  check(await page.locator("#view-play .hotspot").count() === 4 && await page.locator("#view-play .region-item").count() === 4, "[묶음] 새 장면도 핫스폿 4 · 목록 4");
  const first = files.content.scenes.find(scene => scene.sceneId === field.sceneIds[0]);
  check(!(await page.locator("body").innerText()).includes(first.regions[0].explanation), "[묶음] 새 장면 확정 전 해설 없음");
  await page.screenshot({ path: resolve(SHOTS, "play-set-field.png"), fullPage: true });
  await context.close();
}

// ---- 2. keyboard only + reduced motion ----
{
  const { context, page } = await open(`${staticBase}#play`, { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await page.waitForSelector("#view-play .region-item");
  await page.locator('#view-play .region-item[data-region="office-r2"]').focus();
  await page.keyboard.press("Enter");
  await page.locator('#play-panel .choice[data-choice="opportunity"]').focus();
  await page.keyboard.press("Space");
  check(await page.locator('#play-panel .choice[data-choice="opportunity"]').getAttribute("aria-pressed") === "true", "[키보드] 선택 aria-pressed=true");
  await page.locator("#play-confirm").focus();
  await page.keyboard.press("Enter");
  check((await page.locator("#play-panel").innerText()).includes(office.regions[1].practiceAction), "[키보드] 목록→선택→확정으로 해설 열림");
  const focusVisible = await page.evaluate(() => { const el = document.activeElement; return el && el !== document.body; });
  check(focusVisible, "[키보드] 확정 후 포커스가 본문에 남음");
  const running = await page.evaluate(() => document.getAnimations().filter(a => a.playState === "running").length);
  check(running === 0, "[감소 모션] 실행 중 애니메이션 없음", `running=${running}`);
  await page.waitForFunction(() => (document.querySelector("#spot-status")?.textContent ?? "").length > 0, null, { timeout: 3000 }).catch(() => {});
  const status = await page.locator("#spot-status").innerText();
  check(status.length > 0, "[상태] role=status 안내 문구", status);
  await page.locator("#play-restart").click();
  check(await page.locator("#play-restart-confirm").count() === 1, "[다시 시작] 화면 안 확인 단계");
  await page.locator("#play-restart-yes").click();
  check((await page.locator("#view-play").innerText()).includes("0 / 4"), "[다시 시작] 진행 초기화");
  await context.close();
}

// ---- 2b. reflow / text resize on the solo play screen (static preview) ----
{
  const { context, page } = await open(`${staticBase}#play`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.waitForSelector('#view-play .region-item[data-region="office-r1"]');
  await reflowCheck(page, "혼자 탐색 장면");
  await page.locator('#view-play .region-item[data-region="office-r1"]').click();
  await page.locator('#play-panel .choice[data-choice="practice"]').click();
  await reflowCheck(page, "혼자 탐색 선택", [["#play-confirm", "선택 확정"]]);
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.locator("#play-confirm").click();
  await page.waitForSelector('#play-panel [data-reveal="office-r1"]');
  const revealed = await sideScroll(page);
  check(revealed <= 1, "[접근성] 혼자 탐색 해설 글자 200%(390px) 가로 스크롤 없음", `scrollWidth-clientWidth=${revealed}`);
  await page.screenshot({ path: resolve(SHOTS, "play-reveal-text-200.png"), fullPage: true });
  await context.close();
}

// ---- 3. classroom on the loopback mock server: instructor, 6 synthetic trainees, projector ----
{
  const { context: tc, page: teach } = await open(`${spotBase}#teach`, { viewport: { width: 1280, height: 800 } });
  await teach.waitForSelector("#teach-token");
  await srCheck(teach, "강사 콘솔(세션 만들기 전)");
  check(await teach.locator('#teach-qr[data-qr="placeholder"]').count() === 1, "[강사] 모의 환경 QR 자리 표시만");
  await teach.fill("#teach-token", TOKEN);
  await teach.click("#teach-create");
  await teach.waitForSelector("#teach-code");
  const code = (await teach.locator("#teach-code").innerText()).trim();
  check(/^[A-Z2-9]{6}$/.test(code), "[강사] 6자 참가 코드", code);
  const projectorKey = (await teach.locator("#teach-projector-key").innerText()).trim();
  await axeCheck(teach, "강사 로비");
  await srCheck(teach, "강사 로비");
  await teach.screenshot({ path: resolve(SHOTS, "teach-lobby.png"), fullPage: true });

  const trainees = [];
  {
    const { context: lc, page: lobbyProjector } = await open(`${spotBase}#projector=${projectorKey}`, { viewport: { width: 1280, height: 720 } });
    await lobbyProjector.waitForSelector("#projector-code", { timeout: 10000 });
    check((await lobbyProjector.locator("#projector-code").innerText()).trim() === code, "[프로젝터] 로비에 참가 코드 크게 표시");
    await axeCheck(lobbyProjector, "프로젝터 로비");
    await srCheck(lobbyProjector, "프로젝터 로비", { beforeChoice: true });
    await lobbyProjector.screenshot({ path: resolve(SHOTS, "projector-lobby.png"), fullPage: true });
    await lc.close();
  }
  {
    // The code-entry screen a trainee sees first (no code given, nothing sent to the server).
    const { context: jc, page: entry } = await open(`${spotBase}#join`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await entry.waitForSelector("#join-code", { timeout: 10000 });
    await srCheck(entry, "참가 코드 화면");
    await reflowCheck(entry, "참가 코드 화면", [["#view-join form button[type=submit]", "참가하기"]]);
    await jc.close();
  }
  for (let i = 0; i < 6; i++) {
    let t;
    if (i === 0) {
      // A link that carries the code (what a QR would open): one tap, no typing.
      t = await open(`${spotBase}#join=${code}`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await t.page.waitForSelector("#join-phase", { timeout: 10000 });
      check(true, "[교육생] 코드가 든 링크로 입력 없이 참가");
    } else {
      t = await open(`${spotBase}#join`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await t.page.fill("#join-code", code.toLowerCase());
      await t.page.locator("#view-join form button[type=submit]").click();
      await t.page.waitForSelector("#join-phase");
    }
    trainees.push(t);
  }
  await teach.locator('[data-phase="explore"]').click();
  await teach.waitForFunction(() => /참가 6명/.test(document.querySelector("#teach-count")?.textContent ?? ""), null, { timeout: 10000 });
  check(true, "[강사] 참가 6명 표시");
  let n = 0;
  for (const { page } of trainees) {
    await page.waitForSelector('#view-join .region-item[data-region="office-r1"]', { timeout: 10000 });
    check(!(await page.locator("body").innerText()).includes(explanation), `[교육생 ${n + 1}] 공개 전 해설 없음`);
    if (n === 0) {
      // Explore screen with a pick made but not yet sent: the loop below picks again and presses 제출.
      await srCheck(page, "교육생 탐색 장면(고르기 전)", { regions: office.regions, art: office.artAlt, beforeChoice: true });
      await reflowCheck(page, "교육생 탐색 장면");
      await page.locator('#view-join .region-item[data-region="office-r1"]').click();
      await page.locator('#join-panel .choice[data-choice="practice"]').click();
      await srCheck(page, "교육생 탐색 선택(제출 전)", { regions: office.regions, art: office.artAlt, beforeChoice: true });
      await reflowCheck(page, "교육생 탐색 선택", [["#join-confirm", "제출"]]);
    }
    for (const rid of ["office-r1", "office-r2", "office-r3", "office-r4"]) {
      await page.locator(`#view-join .region-item[data-region="${rid}"]`).click();
      await page.locator(`#join-panel .choice[data-choice="${n % 3 === 0 && rid !== "office-r3" ? "opportunity" : "practice"}"]`).click();
      await page.locator("#join-confirm").click();
      await page.waitForFunction(r => document.querySelector(`#view-join .region-item[data-region="${r}"]`)?.classList.contains("is-looked"), rid);
    }
    n++;
  }
  check((await trainees[0].page.locator("#view-join").innerText()).includes("4 / 4"), "[교육생] 4영역 명시 제출");
  await teach.waitForFunction(() => /6 \/ 6명 제출/.test(document.querySelector("#teach-progress")?.textContent ?? ""), null, { timeout: 15000 }).catch(() => {});
  const progressText = (await teach.locator("#teach-progress").innerText().catch(() => "")) ?? "";
  check((progressText.match(/6 \/ 6명 제출/g) ?? []).length === 4 && !/실천|개선 기회/.test(progressText), "[강사] 영역별 제출 인원만 표시(선택 내용 없음)", progressText.replace(/\s+/g, " ").slice(0, 160));
  const before = spot.spotStats().responsePosts;
  await trainees[1].page.reload();
  await trainees[1].page.waitForSelector("#join-phase");
  await trainees[1].page.waitForTimeout(1500);
  check((await trainees[1].page.locator("#view-join").innerText()).includes("4 / 4") && spot.spotStats().responsePosts === before, "[재접속] 복구, 자동 재송신 0건");
  const scenesBody = await (await fetch(`${spotBase}content/scenes.json`)).text();
  check(!scenesBody.includes(explanation), "[서버] 공개 전 scenes.json에 해설 없음");

  await teach.locator('[data-phase="reveal"]').click();
  const { context: pc, page: projector } = await open(`${spotBase}#projector=${projectorKey}`, { viewport: { width: 1280, height: 720 } });
  await projector.waitForSelector("#projector-heatmap .heat-spot", { timeout: 10000 });
  const projectorText = await projector.locator("#view-projector").innerText();
  check(await projector.locator("#projector-heatmap .heat-spot").count() === 4, "[프로젝터] 4영역 히트맵");
  check(!projectorText.includes("participantToken") && !/교육생 \d/.test(projectorText), "[프로젝터] 개인 응답 없음");
  await axeCheck(projector, "프로젝터 결과 공개");
  await projector.screenshot({ path: resolve(SHOTS, "projector-reveal.png"), fullPage: true });
  const trainee = trainees[0].page;
  await trainee.waitForFunction(() => /결과가 공개/.test(document.querySelector("#join-phase")?.textContent ?? ""), null, { timeout: 10000 });
  await trainee.locator('#view-join .region-item[data-region="office-r1"]').click();
  await trainee.waitForSelector('#join-panel [data-reveal="office-r1"]', { timeout: 10000 });
  check((await trainee.locator("#join-panel").innerText()).includes(explanation), "[교육생] 결과 공개 후 해설");
  await axeCheck(trainee, "교육생 해설 (390)");
  await trainee.screenshot({ path: resolve(SHOTS, "join-reveal-390.png"), fullPage: true });
  await teach.locator('[data-phase="closed"]').click();
  await teach.waitForSelector("#teach-recap", { timeout: 10000 }).catch(() => {});
  const recapText = await teach.locator("#teach-recap").innerText().catch(() => "");
  check(/수업 정리/.test(recapText) && /실천 \d+ · 개선 기회 \d+/.test(recapText), "[강사] 종료 후 익명 수업 정리");
  if (ENGINE !== "webkit") { // WebKit: CSV download not checked (not yet confirmed there); Chromium and Firefox check it.
    const [download] = await Promise.all([teach.waitForEvent("download", { timeout: 10000 }), teach.locator("#teach-recap-csv").click()]);
    const csv = await readFile(await download.path(), "utf8");
    const lines = csv.replace(/^\ufeff/, "").trim().split(/\r?\n/);
    check(lines[0] === "장면,영역,이름,실천,개선 기회,응답 수,비고" && lines.length === 13, "[강사] 수업 정리표 CSV(12개 영역, 개인 정보 없음)", `${lines.length} lines`);
  }
  await teach.locator("#teach-delete").click();
  sessionDeleted = true;
  await teach.locator("#teach-delete-yes").click();
  await teach.waitForTimeout(500);
  check(spot.spotStats().sessions === 0, "[강사] 세션 삭제");
  for (const t of [...trainees, { context: pc }, { context: tc }]) await t.context.close();
}

// ---- Approved classroom mode, rehearsed on this machine: the join QR that the screens draw must scan. ----
// Synthetic approved copy of the draft content (test only), fake instructor sign-in, loopback http origin.
{
  let jsQR = null;
  try { jsQR = (await import("jsqr")).default; } catch { jsQR = null; }
  const probe = createServer(); await new Promise(r => probe.listen(0, "127.0.0.1", r));
  const port = probe.address().port; await new Promise(r => probe.close(r));
  const origin = `http://127.0.0.1:${port}`;
  const content = structuredClone(files.content); content.scenes.forEach(scene => { scene.reviewStatus = "approved"; });
  const catalog = structuredClone(files.catalog); catalog.catalog.forEach(entry => { entry.reviewStatus = "approved"; });
  const classroom = createSpotServer({ ...files, content, catalog, mode: "approved", approved: true, origin, instructorAuth: () => true, teacherRoutes: () => false });
  await new Promise(r => classroom.listen(port, "127.0.0.1", r));
  // Reads the QR image as the screen shows it (optionally smaller and slightly blurred, like a camera at the back of the room).
  const readQr = async (page, selector, { size = 0, blur = 0 } = {}) => page.evaluate(async ({ selector, size, blur }) => {
    const img = document.querySelector(`${selector} img`);
    if (!img) return null;
    if (!img.complete) await new Promise(r => { img.onload = r; });
    const shown = Math.round(size || img.getBoundingClientRect().width);
    const pad = 24, w = shown + pad * 2;
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = w;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, w);
    if (blur) ctx.filter = `blur(${blur}px)`;
    ctx.drawImage(img, pad, pad, shown, shown);
    return { w, shown, data: Array.from(ctx.getImageData(0, 0, w, w).data) };
  }, { selector, size, blur });
  const decode = shot => (shot && jsQR ? jsQR(Uint8ClampedArray.from(shot.data), shot.w, shot.w)?.data ?? null : null);

  const { context: ac, page: console2 } = await open(`${origin}/#teach`, { viewport: { width: 1280, height: 900 } });
  await console2.waitForSelector("#teach-sign-in", { timeout: 10000 });
  check(await console2.locator("#teach-token").count() === 0, "[운영 리허설] 강사 토큰 칸 대신 로그인 안내");
  await console2.locator("#teach-create").click();
  await console2.waitForSelector('#teach-qr[data-qr="drawn"] img', { timeout: 10000 });
  const code2 = (await console2.locator("#teach-code").innerText()).trim();
  const expectedLink = `${origin}/#join=${code2}`;
  check((await console2.locator("#teach-join-link").innerText()).trim() === expectedLink, "[운영 리허설] 강사 화면에 코드가 든 참가 주소");
  if (jsQR) {
    const teachShot = await readQr(console2, "#teach-qr");
    check(decode(teachShot) === expectedLink, "[운영 리허설] 강사 화면 QR이 참가 주소로 읽힘", `${teachShot?.shown}px`);
    const far = await readQr(console2, "#teach-qr", { size: 132, blur: 0.6 });
    check(decode(far) === expectedLink, "[운영 리허설] 작게·흐리게 본 QR도 읽힘(먼 자리 흉내, 실물 아님)", "132px blur 0.6");
  } else check(false, "[운영 리허설] QR 해독기(jsqr) 없음");
  await axeCheck(console2, "운영 리허설 강사 화면");
  await console2.screenshot({ path: resolve(SHOTS, "classroom-teach-qr.png"), fullPage: true });

  const projectorKey2 = (await console2.locator("#teach-projector-key").innerText()).trim();
  const { context: apc, page: proj2 } = await open(`${origin}/#projector=${projectorKey2}`, { viewport: { width: 1280, height: 720 } });
  await proj2.waitForSelector('#projector-qr[data-qr="drawn"] img', { timeout: 10000 });
  if (jsQR) {
    const projShot = await readQr(proj2, "#projector-qr");
    check(decode(projShot) === expectedLink, "[운영 리허설] 프로젝터 QR이 참가 주소로 읽힘", `${projShot?.shown}px`);
  }
  await axeCheck(proj2, "운영 리허설 프로젝터 로비");
  await proj2.screenshot({ path: resolve(SHOTS, "classroom-projector-qr.png"), fullPage: true });

  // What a phone camera would open: the decoded link joins without typing.
  const { context: amc, page: phone } = await open(expectedLink, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.waitForSelector("#join-phase", { timeout: 10000 });
  await proj2.waitForFunction(() => /참가 1명/.test(document.querySelector("#projector-join")?.textContent ?? ""), null, { timeout: 10000 }).catch(() => {});
  check(/참가 1명/.test(await proj2.locator("#projector-join").innerText()), "[운영 리허설] QR 주소로 연 휴대폰이 바로 참가, 프로젝터 인원 1명");

  // Wi-Fi drops on the phone: a calm notice after two failed checks, gone again once it is back.
  await amc.setOffline(true);
  for (let i = 0; i < 2; i += 1) await phone.evaluate(() => window.dispatchEvent(new Event("online")));
  await phone.waitForFunction(() => document.querySelector("#spot-net")?.hidden === false, null, { timeout: 15000 }).catch(() => {});
  check(await phone.locator("#spot-net").isVisible(), "[운영 리허설] 휴대폰 연결이 끊기면 안내가 보임");
  await amc.setOffline(false);
  await phone.evaluate(() => window.dispatchEvent(new Event("online")));
  await phone.waitForFunction(() => document.querySelector("#spot-net")?.hidden === true, null, { timeout: 15000 }).catch(() => {});
  check(!(await phone.locator("#spot-net").isVisible()) && await phone.locator("#join-phase").isVisible(), "[운영 리허설] 연결이 돌아오면 안내가 사라지고 그대로 이어감");
  for (const c of [ac, apc, amc]) await c.close();
  classroom.close();
}

check(problems.length === 0, "콘솔 오류·CSP 위반 없음", problems.slice(0, 5).join(" | "));
await browser.close();
spot.close();
staticServer.close();
const failed = results.filter(r => !r.ok).length;
const summary = `spot-e2e ${ENGINE}: ${results.length} checks, pass ${results.length - failed}, fail ${failed}`;
console.log(summary);
if (CI) console.log(`::notice title=spot-e2e::${summary}`);
process.exit(failed ? 1 : 0);
