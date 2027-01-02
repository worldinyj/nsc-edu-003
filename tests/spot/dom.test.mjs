// CULTURE SPOT SP · track B DOM tests (happy-dom, optional dev dependency).
// Run: node --test tests/spot/dom.test.mjs
// happy-dom is not in package.json. Install for a local run only:
//   npm install --no-save --no-package-lock happy-dom
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";

const ROOT = new URL("../../", import.meta.url);
const SPOT = new URL("public/spot/", ROOT);
const PAGE_URL = "http://127.0.0.1:8740/public/spot/index.html";

let happy = null;
let skipReason = "";
try { happy = await import("happy-dom"); } catch { skipReason = "happy-dom이 설치되지 않음 (npm install --no-save --no-package-lock happy-dom)"; }

const read = async rel => readFile(new URL(rel, ROOT), "utf8");
const scenes = JSON.parse(await read("content/scenes.json"));
const framework = JSON.parse(await read("content/framework.json"));
const catalog = JSON.parse(await read("content/catalog.json"));
const setScenesOf = contentId => catalog.catalog.find(entry => entry.contentId === contentId).sceneIds.map(id => scenes.scenes.find(scene => scene.sceneId === id));
const DAILY = setScenesOf("spot-daily-3");
const html = await read("public/spot/index.html");
const { mount } = await import(new URL("spot-ui.mjs", SPOT).href);
let aggregate = null;
try { await access(new URL("spot-aggregate.mjs", SPOT)); aggregate = (await import(new URL("spot-aggregate.mjs", SPOT).href)).aggregate; } catch { aggregate = null; }

const CONTENT_FILES = ["scenes.json", "framework.json", "catalog.json", "demo.json"];
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
async function flush(n = 8) { for (let i = 0; i < n; i += 1) await tick(); }

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => { if (body === undefined) throw new Error("no body"); return structuredClone(body); } };
}

// api: null => no server (static preview); otherwise (method, path, init) => {status, body}
async function setup({ hash = "#play", api = null, storage = {}, sessionStore = {} } = {}) {
  const win = new happy.Window({
    url: PAGE_URL + hash,
    settings: { disableJavaScriptFileLoading: true, disableCSSFileLoading: true, disableIframePageLoading: true, disableComputedStyleRendering: true },
  });
  const cleaned = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<link rel="stylesheet"[^>]*>/gi, "");
  win.document.write(cleaned);
  for (const [k, v] of Object.entries(storage)) win.localStorage.setItem(k, v);
  for (const [k, v] of Object.entries(sessionStore)) win.sessionStorage.setItem(k, v);
  const calls = [];
  const fetch = async (input, init = {}) => {
    const url = new URL(String(input), PAGE_URL);
    calls.push({ method: init.method ?? "GET", path: url.pathname + url.search, init });
    const file = CONTENT_FILES.find(name => url.pathname === `/content/${name}`);
    if (file) return jsonResponse(200, JSON.parse(await read(`content/${file}`)));
    if (url.pathname.startsWith("/api/spot/")) {
      if (!api) return jsonResponse(404, undefined);
      const result = await api(init.method ?? "GET", url.pathname.slice("/api/spot".length) + url.search, init);
      return jsonResponse(result.status, result.body);
    }
    return jsonResponse(404, undefined);
  };
  const app = await mount({ win, doc: win.document, fetch, storage: win.localStorage, sessionStorage: win.sessionStorage, aggregate: aggregate ?? undefined });
  const doc = win.document;
  return {
    win, doc, app, calls,
    $: sel => doc.querySelector(sel),
    $$: sel => [...doc.querySelectorAll(sel)],
    async close() { app.destroy(); await win.happyDOM.close(); },
  };
}

const sceneById = id => scenes.scenes.find(scene => scene.sceneId === id);
const revealWords = () => {
  const words = new Set(["주된 해석", "함께 생각해 볼 점", "작은 실천", "가상 역할 시나리오", "이 장면을 보는 주된 해석과 같아요", "이렇게 볼 수도 있어요", "다르게 볼 수도 있어요"]);
  for (const scene of scenes.scenes) for (const region of scene.regions) {
    words.add(region.explanation); words.add(region.practiceAction); words.add(region.reflectionPrompt);
  }
  for (const principle of framework.principles) for (const attribute of principle.attributes) words.add(attribute.definitionKo);
  return [...words];
};
const ATTR_CODE = /\b(PA|QA|CO|LA|DM|WE|CL|PI|RC|WP)[1-8]\b/;
const serverConfig = { mode: "demo", approved: false, qrAllowed: false, contentVersion: scenes.contentVersion, reviewNotice: scenes.notice };

test("the default set's 3 scenes render, each with 4 numbered hotspots and an equivalent 4-item text list", { skip: !happy && skipReason }, async () => {
  const t = await setup();
  try {
    const picks = t.$$("#view-play .scene-pick");
    assert.deepEqual(picks.map(pick => pick.dataset.scene), DAILY.map(scene => scene.sceneId));
    assert.ok(t.$("#spot-notice") && !t.$("#spot-notice").hidden, "review notice visible for draft content");
    assert.match(t.$("#spot-notice").textContent, /가상 교육용 초안/);
    for (const scene of DAILY) {
      t.$(`#view-play .scene-pick[data-scene="${scene.sceneId}"]`).click();
      assert.equal(t.$(`#view-play .scene-pick[data-scene="${scene.sceneId}"]`).getAttribute("aria-pressed"), "true");
      const hotspots = t.$$("#view-play .hotspot");
      const items = t.$$("#view-play .region-item");
      assert.equal(hotspots.length, 4, `${scene.sceneId} hotspots`);
      assert.equal(items.length, 4, `${scene.sceneId} list items`);
      scene.regions.forEach((region, i) => {
        assert.equal(hotspots[i].dataset.region, region.id);
        assert.equal(items[i].dataset.region, region.id);
        assert.equal(hotspots[i].dataset.number, String(region.number));
        assert.equal(items[i].dataset.number, String(region.number));
        assert.equal(hotspots[i].querySelector(".hotspot-num").textContent, String(region.number));
        assert.ok(hotspots[i].textContent.startsWith(String(region.number)) && hotspots[i].textContent.includes(region.label));
        assert.equal(items[i].querySelector(".region-label").textContent, region.label);
        assert.equal(items[i].querySelector(".region-alt").textContent, region.textAlternative);
        assert.equal(hotspots[i].style.left, `${(region.shape.x * 100).toFixed(3)}%`);
      });
      assert.equal(t.$("#view-play .scene-art").getAttribute("alt"), scene.artAlt);
      assert.match(t.$(`#view-play .scene-pick[data-scene="${scene.sceneId}"] .scene-prog`).textContent, /^0 \/ 4 살펴봄/);
    }
    assert.equal(t.$("#view-play .dori").dataset.pose, "welcome");
  } finally { await t.close(); }
});

test("nothing about the answer is in the DOM before the choice is confirmed", { skip: !happy && skipReason }, async () => {
  const t = await setup();
  try {
    t.$('#view-play .hotspot[data-region="office-r1"]').click();
    let body = t.doc.body.innerHTML;
    for (const word of revealWords()) assert.ok(!body.includes(word), `leak before choice: ${word}`);
    assert.doesNotMatch(t.doc.body.textContent, ATTR_CODE);
    const choices = t.$$("#play-panel .choice");
    assert.equal(choices.length, 2);
    assert.deepEqual(choices.map(c => c.dataset.choice), ["practice", "opportunity"]);
    assert.deepEqual(choices.map(c => c.textContent.replace(/[○●]/g, "").trim()), ["안전문화 실천", "개선 기회"]);
    choices[0].click(); // pick, not yet confirmed
    assert.equal(t.$('#play-panel .choice[data-choice="practice"]').getAttribute("aria-pressed"), "true");
    body = t.doc.body.innerHTML;
    for (const word of revealWords()) assert.ok(!body.includes(word), `leak after pick, before confirm: ${word}`);
    assert.doesNotMatch(t.doc.body.textContent, ATTR_CODE);
    assert.equal(t.win.localStorage.getItem("nsc-edu-003.spot.v1") === null || !JSON.parse(t.win.localStorage.getItem("nsc-edu-003.spot.v1")).choices["office-r1"], true);
    assert.doesNotMatch(t.doc.body.textContent, /정답|오답|점수|순위|남은 시간/);
  } finally { await t.close(); }
});

test("confirming fixes the choice, shows the reveal with attribute codes, and ignores a second choice", { skip: !happy && skipReason }, async () => {
  const t = await setup();
  try {
    t.$('#view-play .hotspot[data-region="office-r1"]').click();
    t.$('#play-panel .choice[data-choice="opportunity"]').click();
    t.$("#play-confirm").click();
    const reveal = t.$('#play-panel [data-reveal="office-r1"]');
    assert.ok(reveal, "reveal shown after confirm");
    const region = sceneById("office").regions[0];
    const text = reveal.textContent;
    for (const code of region.attributeRefs) assert.ok(text.includes(code), `attribute ${code}`);
    assert.ok(text.includes("문서화") && text.includes("작업 프로세스"), "attribute and principle names");
    for (const code of region.attributeRefs) {
      const definition = framework.principles.flatMap(principle => principle.attributes).find(attribute => attribute.code === code).definitionKo;
      assert.ok(text.includes(definition), `official definition of ${code} shown after the choice`);
    }
    assert.ok(text.includes(region.explanation));
    assert.ok(text.includes(region.practiceAction));
    assert.ok(text.includes(region.reflectionPrompt));
    assert.ok(text.includes("가상 역할 시나리오 · 종사자"));
    assert.ok(text.includes("다르게 볼 수도 있어요"), "non-blaming fit message for a different reading");
    assert.doesNotMatch(t.doc.body.textContent, /정답|오답|점수|순위/);
    assert.equal(t.$("#play-confirm"), null, "no confirm button once fixed");
    t.$('#play-panel .choice[data-choice="practice"]').click(); // second choice
    assert.equal(t.$('#play-panel .choice[data-choice="opportunity"]').getAttribute("aria-pressed"), "true");
    assert.equal(t.$('#play-panel .choice[data-choice="practice"]').getAttribute("aria-pressed"), "false");
    const saved = JSON.parse(t.win.localStorage.getItem("nsc-edu-003.spot.v1"));
    assert.equal(saved.choices["office-r1"], "opportunity");
    assert.match(t.$('#view-play .scene-pick[data-scene="office"] .scene-prog').textContent, /^1 \/ 4 살펴봄/);
    assert.ok(t.$('#view-play .hotspot[data-region="office-r1"]').classList.contains("is-looked"));
    assert.match(t.$('#view-play .region-item[data-region="office-r1"] .region-state').textContent, /✓ 살펴봄/);
    assert.equal(t.$("#view-play .dori").dataset.pose, "explaining");
    // revisit: another scene and back keeps the fixed choice and its reveal
    t.$('#view-play .scene-pick[data-scene="meeting"]').click();
    t.$('#view-play .scene-pick[data-scene="office"]').click();
    t.$('#view-play .region-item[data-region="office-r1"]').click();
    assert.ok(t.$('#play-panel [data-reveal="office-r1"]'));
    assert.equal(t.$('#play-panel .choice[data-choice="opportunity"]').getAttribute("aria-pressed"), "true");
  } finally { await t.close(); }
});

test("text-list selection gives the same result as hotspot selection", { skip: !happy && skipReason }, async () => {
  const runs = [];
  for (const via of ["hotspot", "region-item"]) {
    const t = await setup();
    try {
      t.$(`#view-play .scene-pick[data-scene="meeting"]`).click();
      t.$(`#view-play .${via}[data-region="meeting-r2"]`).click();
      assert.equal(t.$('#view-play .hotspot[data-region="meeting-r2"]').getAttribute("aria-pressed"), "true");
      assert.equal(t.$('#view-play .region-item[data-region="meeting-r2"]').getAttribute("aria-pressed"), "true");
      const before = t.$("#play-panel").textContent;
      t.$('#play-panel .choice[data-choice="practice"]').click();
      t.$("#play-confirm").click();
      runs.push({ before, after: t.$("#play-panel").textContent, saved: t.win.localStorage.getItem("nsc-edu-003.spot.v1") });
    } finally { await t.close(); }
  }
  assert.equal(runs[0].before, runs[1].before);
  assert.equal(runs[0].after, runs[1].after);
  assert.equal(runs[0].saved, runs[1].saved);
  assert.ok(runs[0].after.includes("이렇게 볼 수도 있어요"), "alsoReasonable reading is acknowledged");
});

test("all 12 regions of the set can be explored; scene completion shows celebrating pose; restart needs the inline confirm", { skip: !happy && skipReason }, async () => {
  const t = await setup();
  try {
    for (const scene of DAILY) {
      t.$(`#view-play .scene-pick[data-scene="${scene.sceneId}"]`).click();
      for (const region of scene.regions) {
        t.$(`#view-play .region-item[data-region="${region.id}"]`).click();
        t.$('#play-panel .choice[data-choice="practice"]').click();
        t.$("#play-confirm").click();
        assert.ok(t.$(`#play-panel [data-reveal="${region.id}"]`), region.id);
      }
      t.$("#play-panel .btn-quiet").click(); // back to scene
      assert.equal(t.$("#view-play .dori").dataset.pose, "celebrating");
      assert.match(t.$(`#view-play .scene-pick[data-scene="${scene.sceneId}"] .scene-prog`).textContent, /^4 \/ 4 살펴봄/);
    }
    assert.equal(t.$("#play-overall").textContent, "전체 12 / 12 살펴봄");
    t.$("#play-restart").click();
    assert.ok(t.$("#play-restart-confirm"), "inline confirm shown");
    assert.equal(Object.keys(JSON.parse(t.win.localStorage.getItem("nsc-edu-003.spot.v1")).choices).length, 12, "nothing cleared before confirm");
    t.$("#play-restart-no").click();
    assert.equal(t.$("#play-restart-confirm"), null);
    assert.equal(t.$("#play-overall").textContent, "전체 12 / 12 살펴봄");
    t.$("#play-restart").click();
    t.$("#play-restart-yes").click();
    assert.equal(t.$("#play-overall").textContent, "전체 0 / 12 살펴봄");
    assert.deepEqual(JSON.parse(t.win.localStorage.getItem("nsc-edu-003.spot.v1")).choices, {});
  } finally { await t.close(); }
});

test("set picker: four class sets above the scene buttons; switching shows that set's scenes, its own progress, and keeps choices", { skip: !happy && skipReason }, async () => {
  const t = await setup();
  try {
    const sets = t.$$("#play-sets .set-pick");
    assert.equal(t.$("#play-sets").getAttribute("role"), "group");
    assert.ok(t.$("#play-sets").getAttribute("aria-label"));
    assert.deepEqual(sets.map(button => button.dataset.set), catalog.catalog.map(entry => entry.contentId));
    assert.deepEqual(sets.map(button => button.querySelector("strong").textContent), ["일상 속 안전문화 찾기", "일터 가까이에서 찾기", "말하기와 듣기에 집중", "리더와 결정, 배움"]);
    assert.ok(sets.every(button => button.tagName === "BUTTON" && button.getAttribute("type") === "button"));
    assert.deepEqual(sets.map(button => button.getAttribute("aria-pressed")), ["true", "false", "false", "false"], "first set by default");
    assert.equal(t.$("#play-title").textContent, "일상 속 안전문화 찾기");
    // explore one region of the shared scene "meeting" in the first set
    t.$('#view-play .scene-pick[data-scene="meeting"]').click();
    t.$('#view-play .region-item[data-region="meeting-r1"]').click();
    t.$('#play-panel .choice[data-choice="practice"]').click();
    t.$("#play-confirm").click();
    assert.equal(t.$("#play-overall").textContent, "전체 1 / 12 살펴봄");
    assert.match(t.$('#play-set-spot-voice-3 .set-prog').textContent, /^1 \/ 12 살펴봄/, "shared scene counts in the other set too");
    assert.match(t.$('#play-set-spot-field-3 .set-prog').textContent, /^0 \/ 12 살펴봄/);

    t.$("#play-set-spot-field-3").click();
    assert.equal(t.doc.activeElement?.id, "play-set-spot-field-3", "focus stays on the pressed set button");
    assert.equal(t.$("#play-set-spot-field-3").getAttribute("aria-pressed"), "true");
    assert.equal(t.$("#play-set-spot-daily-3").getAttribute("aria-pressed"), "false");
    assert.equal(t.$("#play-title").textContent, "일터 가까이에서 찾기");
    const field = setScenesOf("spot-field-3");
    assert.deepEqual(t.$$("#view-play .scene-pick").map(pick => pick.dataset.scene), field.map(scene => scene.sceneId));
    assert.equal(t.$('#view-play .scene-pick[data-scene="handover"]').getAttribute("aria-pressed"), "true", "the set's first scene opens");
    assert.equal(t.$("#play-overall").textContent, "전체 0 / 12 살펴봄");
    assert.deepEqual(t.$$("#view-play .hotspot").map(h => h.dataset.region), field[0].regions.map(region => region.id));
    assert.equal(t.$("#view-play .scene-art").getAttribute("alt"), field[0].artAlt);

    // a new-scene region: nothing about the answer before the choice is confirmed
    t.$('#view-play .scene-pick[data-scene="workshop"]').click();
    const workshop = sceneById("workshop");
    t.$(`#view-play .hotspot[data-region="${workshop.regions[1].id}"]`).click();
    t.$('#play-panel .choice[data-choice="opportunity"]').click();
    const body = t.doc.body.innerHTML;
    for (const word of revealWords()) assert.ok(!body.includes(word), `leak before confirm: ${word}`);
    assert.doesNotMatch(t.doc.body.textContent, ATTR_CODE);
    t.$("#play-confirm").click();
    const reveal = t.$(`#play-panel [data-reveal="${workshop.regions[1].id}"]`);
    assert.ok(reveal && reveal.textContent.includes(workshop.regions[1].explanation));
    assert.equal(t.$("#play-overall").textContent, "전체 1 / 12 살펴봄");

    // the voice set also has the meeting scene: meeting-r1 is already explored there
    t.$("#play-set-spot-voice-3").click();
    assert.equal(t.$("#play-overall").textContent, "전체 1 / 12 살펴봄");
    t.$('#view-play .scene-pick[data-scene="meeting"]').click();
    assert.ok(t.$('#view-play .region-item[data-region="meeting-r1"]').classList.contains("is-looked"));
    t.$('#view-play .region-item[data-region="meeting-r1"]').click();
    assert.ok(t.$('#play-panel [data-reveal="meeting-r1"]'), "fixed choice and its reveal carry over");

    const saved = JSON.parse(t.win.localStorage.getItem("nsc-edu-003.spot.v1"));
    assert.equal(saved.lastSet, "spot-voice-3");
    assert.deepEqual(Object.keys(saved.choices).sort(), ["meeting-r1", workshop.regions[1].id].sort());
  } finally { await t.close(); }
  // reload remembers the chosen set
  const again = await setup({ storage: { "nsc-edu-003.spot.v1": JSON.stringify({ contentVersion: scenes.contentVersion, lastSet: "spot-field-3", lastScene: "breakroom", choices: {} }) } });
  try {
    assert.equal(again.$("#play-set-spot-field-3").getAttribute("aria-pressed"), "true");
    assert.equal(again.$('#view-play .scene-pick[data-scene="breakroom"]').getAttribute("aria-pressed"), "true");
    assert.equal(again.$$("#view-play .scene-pick").length, 3);
  } finally { await again.close(); }
});

test("progress persists across reloads via localStorage", { skip: !happy && skipReason }, async () => {
  const first = await setup();
  let saved;
  try {
    first.$('#view-play .hotspot[data-region="office-r3"]').click();
    first.$('#play-panel .choice[data-choice="opportunity"]').click();
    first.$("#play-confirm").click();
    saved = first.win.localStorage.getItem("nsc-edu-003.spot.v1");
  } finally { await first.close(); }
  const second = await setup({ storage: { "nsc-edu-003.spot.v1": saved } });
  try {
    assert.match(second.$('#view-play .scene-pick[data-scene="office"] .scene-prog').textContent, /^1 \/ 4/);
    second.$('#view-play .region-item[data-region="office-r3"]').click();
    assert.ok(second.$('#play-panel [data-reveal="office-r3"]'));
  } finally { await second.close(); }
});

test("#teach shows the QR placeholder (never a real QR) when qrAllowed=false", { skip: !happy && skipReason }, async () => {
  const api = async (method, path) => (path === "/config" ? { status: 200, body: serverConfig } : { status: 404, body: { error: "not-found" } });
  const t = await setup({ hash: "#teach", api });
  try {
    assert.equal(t.$("#view-teach").hidden, false);
    const qr = t.$("#teach-qr");
    assert.ok(qr);
    assert.equal(qr.dataset.qr, "placeholder");
    assert.match(qr.textContent, /QR은 승인된 운영 환경에서만 표시돼요/);
    assert.equal(qr.querySelectorAll("img, canvas, svg").length, 0);
    assert.ok(t.$("#teach-token") && t.$("#teach-token").getAttribute("type") === "password");
    assert.match(t.$("#teach-prompt").textContent, /세션을 만들면/);
  } finally { await t.close(); }
});

test("#teach creates a session, shows the big join code, projector key, phase controls and facilitation prompts", { skip: !happy && skipReason }, async () => {
  let phase = "lobby";
  const sessionId = "S3ssionId0001";
  const api = async (method, path, init) => {
    if (path === "/config") return { status: 200, body: serverConfig };
    if (path === "/sessions" && method === "POST") {
      assert.equal(init.headers["X-Spot-Instructor"], "instructor-token-123456");
      return { status: 201, body: { sessionId, joinCode: "ABC234", instructorKey: "instrKey_0123456789abcdef", projectorKey: "projKey_0123456789abcdef", expiresAt: "2027-01-02T10:00:00Z" } };
    }
    if (path === `/sessions/${sessionId}/state`) return { status: 200, body: { phase, sceneId: "office", participants: 7 } };
    if (path === `/sessions/${sessionId}/phase`) { phase = JSON.parse(init.body).phase; return { status: 200, body: { phase, sceneId: "office", participants: 7 } }; }
    if (path.startsWith(`/sessions/${sessionId}/aggregate`)) return { status: 200, body: aggregate ? aggregate({ participants: 7, responses: {} }) : { participants: null, suppressed: true, reason: "small-group", regions: {} } };
    if (path === `/sessions/${sessionId}` && method === "DELETE") return { status: 204 };
    return { status: 404, body: {} };
  };
  const t = await setup({ hash: "#teach", api });
  try {
    t.$("#teach-token").value = "instructor-token-123456";
    t.$("#teach-create").click();
    await flush();
    assert.equal(t.$("#teach-code").textContent, "ABC234");
    assert.match(t.$("#teach-count").textContent, /참가 7명/);
    assert.equal(t.$("#teach-projector-key").textContent, `${sessionId}.projKey_0123456789abcdef`);
    assert.match(t.$("#teach-projector-link").getAttribute("href"), /#projector=S3ssionId0001\.projKey_/);
    assert.equal(t.$("#teach-qr").dataset.qr, "placeholder");
    assert.match(t.$("#teach-prompt").textContent, /참가 코드를 크게/);
    t.$('[data-phase="explore"]').click();
    await flush();
    assert.match(t.$("#teach-prompt").textContent, /옆 사람과 근거를 한 문장씩/);
    t.$('[data-phase="reveal"]').click();
    await flush();
    assert.match(t.$("#teach-prompt").textContent, /맞고 틀림이 아니에요/);
    assert.equal(t.$("#view-teach .dori").dataset.pose, "reflecting");
    t.$("#teach-delete").click();
    assert.ok(t.$("#teach-delete-yes"), "delete needs inline confirm");
    assert.ok(!t.calls.some(c => c.method === "DELETE"));
    t.$("#teach-delete-yes").click();
    await flush();
    assert.ok(t.calls.some(c => c.method === "DELETE"));
    assert.equal(t.$("#teach-code"), null);
  } finally { await t.close(); }
});

test("#teach lists all four class sets; a session for spot-field-3 posts that set and offers only its scenes", { skip: !happy && skipReason }, async () => {
  const sessionId = "S3ssionField01";
  let posted = null;
  const api = async (method, path, init) => {
    if (path === "/config") return { status: 200, body: serverConfig };
    if (path === "/sessions" && method === "POST") { posted = JSON.parse(init.body); return { status: 201, body: { sessionId, joinCode: "FLD234", instructorKey: "instrKey_0123456789abcdef", projectorKey: "projKey_0123456789abcdef", expiresAt: "2027-01-02T10:00:00Z" } }; }
    if (path === `/sessions/${sessionId}/state`) return { status: 200, body: { phase: "lobby", sceneId: "handover", participants: 0, joinCode: "FLD234", progress: {} } };
    return { status: 404, body: {} };
  };
  const t = await setup({ hash: "#teach", api });
  try {
    const radios = t.$$('#view-teach input[name="teach-content"]');
    assert.deepEqual(radios.map(radio => radio.value), ["spot-daily-3", "spot-field-3", "spot-voice-3", "spot-lead-3"]);
    assert.equal(radios[0].checked, true);
    assert.match(t.$("#view-teach .content-pick").textContent, /일터 가까이에서 찾기 · 장면 3개/);
    t.$("#teach-token").value = "instructor-token-123456";
    radios[1].checked = true;
    radios[1].dispatchEvent(new t.win.Event("change"));
    t.$("#teach-create").click();
    await flush();
    assert.deepEqual(posted, { contentId: "spot-field-3" });
    assert.deepEqual(t.$$("#view-teach .scene-pick").map(pick => pick.dataset.scene), ["handover", "breakroom", "workshop"]);
    assert.equal(t.$('#view-teach .scene-pick[data-scene="handover"]').getAttribute("aria-pressed"), "true");
  } finally { await t.close(); }
});

test("#join sends a choice only on explicit 제출, handles 409, and restores without re-sending", { skip: !happy && skipReason }, async () => {
  const sessionId = "JoinSess0001";
  const token = "partTok_0123456789abcdef";
  let submitted = {};
  const posts = [];
  const api = async (method, path, init) => {
    if (path === "/config") return { status: 200, body: serverConfig };
    if (path === "/join") return { status: 200, body: { sessionId, participantToken: token, contentId: "spot-daily-3", phase: "explore", submitted } };
    if (path === `/sessions/${sessionId}/state`) {
      assert.equal(init.headers.Authorization, `Bearer ${token}`);
      return { status: 200, body: { phase: "explore", sceneId: "meeting", submitted } };
    }
    if (path === `/sessions/${sessionId}/responses`) {
      const body = JSON.parse(init.body);
      posts.push(body);
      if (submitted[body.regionId]) return { status: 409, body: { regionId: body.regionId, choiceId: submitted[body.regionId] } };
      submitted = { ...submitted, [body.regionId]: body.choiceId };
      return { status: 201, body };
    }
    return { status: 404, body: {} };
  };
  const t = await setup({ hash: "#join", api });
  let store;
  try {
    assert.ok(!t.doc.body.textContent.includes("이름을 입력"), "never asks for a name");
    t.$("#join-code").value = "abc234";
    t.$("#join-code").dispatchEvent(new t.win.Event("input"));
    assert.equal(t.$("#join-code").value, "ABC234");
    t.$("#view-join form").dispatchEvent(new t.win.Event("submit", { cancelable: true }));
    await flush();
    assert.equal(t.$$("#view-join .hotspot").length, 4);
    t.$('#view-join .region-item[data-region="meeting-r1"]').click();
    const bodyBefore = t.doc.body.innerHTML;
    for (const word of revealWords()) assert.ok(!bodyBefore.includes(word), `leak before submit: ${word}`);
    t.$('#join-panel .choice[data-choice="practice"]').click();
    await flush();
    assert.equal(posts.length, 0, "picking alone sends nothing");
    t.$("#join-confirm").click();
    await flush();
    assert.equal(posts.length, 1);
    assert.deepEqual(posts[0], { regionId: "meeting-r1", choiceId: "practice" });
    assert.match(t.$("#join-panel").textContent, /제출했어요/);
    // 409: server already has a different answer for r2
    submitted = { ...submitted, "meeting-r2": "opportunity" };
    t.$('#view-join .region-item[data-region="meeting-r3"]').click();
    t.$('#join-panel .choice[data-choice="opportunity"]').click();
    t.$("#join-confirm").click();
    await flush();
    assert.equal(posts.length, 2);
    store = t.win.sessionStorage.getItem("nsc-edu-003.spot.participant.v1");
    assert.ok(store && JSON.parse(store).participantToken === token);
  } finally { await t.close(); }
  // reload: restores from server state; no response is re-sent
  const before = posts.length;
  const r = await setup({ hash: "#join", api, sessionStore: { "nsc-edu-003.spot.participant.v1": store } });
  try {
    await flush();
    assert.equal(posts.length, before, "no automatic re-send after reload");
    assert.ok(r.$('#view-join .region-item[data-region="meeting-r1"]').classList.contains("is-looked"));
    assert.ok(r.$('#view-join .region-item[data-region="meeting-r2"]').classList.contains("is-looked"));
    assert.ok(!r.calls.some(c => c.method === "POST"), "no POST at all on restore");
  } finally { await r.close(); }
});

test("#join 409 keeps the first submitted answer", { skip: !happy && skipReason }, async () => {
  const sessionId = "JoinSess0002";
  const token = "partTok_abcdef0123456789";
  const api = async (method, path) => {
    if (path === "/config") return { status: 200, body: serverConfig };
    if (path === `/sessions/${sessionId}/state`) return { status: 200, body: { phase: "explore", sceneId: "office", submitted: {} } };
    if (path === `/sessions/${sessionId}/responses`) return { status: 409, body: { regionId: "office-r4", choiceId: "practice" } };
    return { status: 404, body: {} };
  };
  const t = await setup({ hash: "#join", api, sessionStore: { "nsc-edu-003.spot.participant.v1": JSON.stringify({ sessionId, participantToken: token, contentId: "spot-daily-3" }) } });
  try {
    await flush();
    t.$('#view-join .hotspot[data-region="office-r4"]').click();
    t.$('#join-panel .choice[data-choice="opportunity"]').click();
    t.$("#join-confirm").click();
    await flush();
    assert.match(t.$("#join-panel").textContent, /제출했어요: 안전문화 실천/);
    assert.match(t.doc.body.textContent, /처음 제출한 선택이 그대로 유지돼요/);
  } finally { await t.close(); }
});

test("static preview: join/teach show local-server notice; projector offers the labelled synthetic demo", { skip: (!happy && skipReason) || (!aggregate && "public/spot/spot-aggregate.mjs 없음 (트랙 C)") }, async () => {
  const t = await setup({ hash: "#join" });
  try {
    assert.match(t.$("#view-join").textContent, /로컬 서버에서만/);
    t.win.location.hash = "#teach";
    t.win.dispatchEvent(new t.win.HashChangeEvent("hashchange"));
    await flush();
    assert.match(t.$("#view-teach").textContent, /로컬 서버에서만/);
    t.win.location.hash = "#projector";
    t.win.dispatchEvent(new t.win.HashChangeEvent("hashchange"));
    await flush();
    t.$("#projector-demo").click();
    await flush();
    const heat = t.$("#projector-heatmap");
    assert.ok(heat);
    assert.equal(heat.dataset.synthetic, "true");
    assert.match(t.$("#view-projector").textContent, /합성 데이터/);
    const demo = JSON.parse(await read("content/demo.json"));
    const agg = aggregate({ participants: demo.participants, responses: demo.responses });
    for (const region of sceneById("office").regions) {
      const li = t.$(`#projector-heatmap .heat-list li[data-region="${region.id}"]`);
      const cell = agg.regions[region.id];
      if (cell.shown) assert.ok(li.textContent.includes(`실천 ${cell.practice} · 개선 기회 ${cell.opportunity}`), region.id);
      else { assert.match(li.textContent, /응답이 적어 숨겼어요/); assert.doesNotMatch(li.textContent, /\d+ · 개선 기회|\(모두/); }
    }
  } finally { await t.close(); }
});

test("#projector with hash key shows only the anonymous aggregate in reveal; suppressed overall shows one message", { skip: !happy && skipReason }, async () => {
  const sessionId = "ProjSess0001";
  const key = "projKey_0123456789abcdef";
  let agg = {
    participants: 12, suppressed: false,
    regions: {
      "learning-r1": { shown: true, total: 10, practice: 7, opportunity: 3 },
      "learning-r2": { shown: false, reason: "rare-cell" },
      "learning-r3": { shown: true, total: 12, practice: 4, opportunity: 8 },
      "learning-r4": { shown: false, reason: "sparse-region" },
    },
  };
  const api = async (method, path, init) => {
    if (path === "/config") return { status: 200, body: serverConfig };
    assert.equal(init.headers.Authorization, `Bearer ${key}`);
    if (path === `/sessions/${sessionId}/state`) return { status: 200, body: { phase: "reveal", sceneId: "learning" } };
    if (path === `/sessions/${sessionId}/aggregate`) return { status: 200, body: agg };
    return { status: 404, body: {} };
  };
  const t = await setup({ hash: `#projector=${sessionId}.${key}`, api });
  try {
    await flush();
    const spots = t.$$("#projector-heatmap .heat-spot");
    assert.equal(spots.length, 4);
    const r1 = t.$('#projector-heatmap .heat-spot[data-region="learning-r1"]');
    const r3 = t.$('#projector-heatmap .heat-spot[data-region="learning-r3"]');
    assert.equal(r1.querySelector(".heat-count").textContent, "10");
    assert.match(r1.textContent, /실천 7 · 개선 기회 3/);
    assert.ok(parseFloat(r3.style.width) > parseFloat(r1.style.width), "circle size scales with total");
    const hidden = t.$('#projector-heatmap .heat-spot[data-region="learning-r2"]');
    assert.match(hidden.textContent, /응답이 적어 숨겼어요/);
    assert.doesNotMatch(hidden.textContent, /실천 \d|개선 기회 \d/);
    assert.equal(hidden.querySelector(".heat-count"), null);
    assert.equal(t.$$("#view-projector input, #view-projector textarea").length, 0);
    assert.ok(!t.calls.some(c => c.method !== "GET"), "projector never writes");
  } finally { await t.close(); }
  agg = { participants: null, suppressed: true, reason: "small-group", regions: {} };
  const s = await setup({ hash: `#projector=${sessionId}.${key}`, api });
  try {
    await flush();
    assert.equal(s.$$("#projector-heatmap .heat-spot").length, 0);
    assert.match(s.$("#projector-heatmap").textContent, /참여 인원이 적어 분포를 모두 숨겼어요/);
  } finally { await s.close(); }
});


test("approved classroom server: sign-in link instead of a token, and a real QR of the join link after a session is made", { skip: !happy && skipReason }, async () => {
  const sessionId = "S3ssionId0002";
  const api = async (method, path, init) => {
    if (path === "/config") return { status: 200, body: { ...serverConfig, mode: "approved", approved: true, qrAllowed: true, instructorSignIn: true, publicOrigin: "https://culture-spot-synthetic.a.run.app" } };
    if (path === "/sessions" && method === "POST") {
      assert.equal(init.headers?.["X-Spot-Instructor"], undefined);
      return { status: 201, body: { sessionId, joinCode: "QRT234", instructorKey: "instrKey_0123456789abcdef", projectorKey: "projKey_0123456789abcdef", expiresAt: "2027-01-02T10:00:00Z" } };
    }
    if (path === `/sessions/${sessionId}/state`) return { status: 200, body: { phase: "lobby", sceneId: "office", participants: 0, joinCode: "QRT234", progress: {} } };
    return { status: 404, body: {} };
  };
  const t = await setup({ hash: "#teach", api });
  try {
    assert.equal(t.$("#teach-token"), null);
    assert.equal(t.$("#teach-sign-in a").getAttribute("href"), "/teacher/login");
    assert.equal(t.$("#teach-qr").dataset.qr, "pending");
    t.$("#teach-create").click();
    await flush();
    const qr = t.$("#teach-qr");
    assert.equal(qr.dataset.qr, "drawn");
    const img = qr.querySelector("img");
    assert.match(img.getAttribute("alt"), /Q R T 2 3 4/);
    const svg = decodeURIComponent(img.getAttribute("src").split(",")[1]);
    assert.match(svg, /<rect width="(\d+)" height="\1" fill="#fff"\/>/);
    assert.match(t.$("#teach-join-link").textContent, /^https:\/\/culture-spot-synthetic\.a\.run\.app\/.*#join=QRT234$/, "join link uses the run.app address");
  } finally { await t.close(); }
});

test("#teach shows an anonymous end-of-class recap after closing, with a CSV of only the shown numbers", { skip: !happy && skipReason }, async () => {
  const sessionId = "S3ssionId0003";
  let phase = "lobby";
  const shown = { shown: true, total: 7, practice: 5, opportunity: 2 };
  const api = async (method, path, init) => {
    if (path === "/config") return { status: 200, body: serverConfig };
    if (path === "/sessions" && method === "POST") return { status: 201, body: { sessionId, joinCode: "REC234", instructorKey: "instrKey_0123456789abcdef", projectorKey: "projKey_0123456789abcdef", expiresAt: "2027-01-02T10:00:00Z" } };
    if (path === `/sessions/${sessionId}/state`) return { status: 200, body: { phase, sceneId: "office", participants: 7 } };
    if (path === `/sessions/${sessionId}/close`) { phase = "closed"; return { status: 200, body: { phase, sceneId: "office", participants: 7 } }; }
    if (path.startsWith(`/sessions/${sessionId}/aggregate?sceneId=office`)) return { status: 200, body: { participants: 7, suppressed: false, regions: { "office-r1": shown, "office-r2": { shown: false, reason: "rare-cell" }, "office-r3": shown, "office-r4": shown } } };
    if (path.startsWith(`/sessions/${sessionId}/aggregate`)) return { status: 200, body: { participants: null, suppressed: true, reason: "small-group", regions: {} } };
    return { status: 404, body: {} };
  };
  const t = await setup({ hash: "#teach", api });
  try {
    t.$("#teach-token").value = "instructor-token-123456";
    t.$("#teach-create").click();
    await flush();
    assert.equal(t.$("#teach-recap"), null, "no recap before closing");
    t.$('[data-phase="closed"]').click();
    await flush(); await flush();
    const recap = t.$("#teach-recap");
    assert.ok(recap, "recap after closing");
    const office = recap.querySelector('[data-scene="office"]');
    assert.match(office.querySelector('[data-region="office-r1"]').textContent, /실천 5 · 개선 기회 2 \(모두 7\)/);
    assert.match(office.querySelector('[data-region="office-r2"]').textContent, /숨겼어요/);
    assert.match(recap.querySelector('[data-scene="meeting"]').textContent, /인원이 적어 숨겼어요/);
    assert.ok(t.$("#teach-recap-csv"));
  } finally { await t.close(); }
});

test("#join shows a calm connection notice after two failed calls, polls at once when back online, and clears it", { skip: !happy && skipReason }, async () => {
  const sessionId = "NetSess0001";
  const token = "partTok_net_0123456789ab";
  let down = false;
  const api = async (method, path) => {
    if (path === "/config") return { status: 200, body: serverConfig };
    if (path === "/join") return { status: 200, body: { sessionId, participantToken: token, contentId: "spot-daily-3", phase: "explore", submitted: {} } };
    if (path === `/sessions/${sessionId}/state`) {
      if (down) throw new TypeError("network down");
      return { status: 200, body: { phase: "explore", sceneId: "meeting", submitted: {} } };
    }
    return { status: 404, body: {} };
  };
  const t = await setup({ hash: "#join", api });
  try {
    t.$("#join-code").value = "NET234";
    t.$("#join-code").dispatchEvent(new t.win.Event("input"));
    t.$("#view-join form").dispatchEvent(new t.win.Event("submit", { cancelable: true }));
    await flush();
    assert.equal(t.$("#spot-net").hidden, true, "no notice while connected");
    down = true;
    t.win.dispatchEvent(new t.win.Event("online")); await flush();
    assert.equal(t.$("#spot-net").hidden, true, "one failure is not enough");
    t.win.dispatchEvent(new t.win.Event("online")); await flush();
    assert.equal(t.$("#spot-net").hidden, false, "two failures in a row show the notice");
    assert.match(t.$("#spot-net").textContent, /다시 연결/);
    assert.equal(t.$$("#view-join .hotspot").length, 4, "the scene stays on screen");
    down = false;
    t.win.dispatchEvent(new t.win.Event("online")); await flush();
    assert.equal(t.$("#spot-net").hidden, true, "cleared on the next answer");
  } finally { await t.close(); }
});
