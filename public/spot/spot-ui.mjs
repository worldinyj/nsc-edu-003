// CULTURE SPOT · SP track screens (v0.13 draft). Vanilla ES module, no build step.
// Views: #play (solo), #join (trainee), #teach (instructor console), #projector (common screen).
// Before a choice is fixed only publicScene() fields are rendered. Reveal content is built from
// revealRegion() only after the choice is fixed. No scores, ranks, timers, sounds or right/wrong words.

import {
  attributeIndex, publicScene, revealRegion, fitMessage, findScene,
  createProgress, choose, sceneProgress, overallProgress, restart, saveProgress, loadProgress, setScenes,
} from "./spot-engine.mjs";
import { qrSvg } from "./spot-qr.mjs";

const PARTICIPANT_KEY = "nsc-edu-003.spot.participant.v1";
const TEACH_KEY = "nsc-edu-003.spot.teach.v1";
const PROJECTOR_KEY = "nsc-edu-003.spot.projector.v1";
const POLL_MS = 3000;
const POLL_MAX_MS = 15000;
const API_TIMEOUT_MS = 10000;
const NET_NOTICE_AFTER = 2;
const JOIN_CODE_LENGTH = 6;

const BASIS_LABEL = {
  "source-fact": "원문 사실",
  "educational-inference": "교육적 추론",
  "fictional-example": "가상 예시",
};
const PHASE_LABEL = { lobby: "로비", explore: "탐색", reveal: "결과 공개", closed: "종료" };
const FACILITATION = {
  none: "콘텐츠를 고르고 세션을 만들면 참가 코드가 나와요.",
  lobby: "참가 코드를 크게 보여 주세요. 모두 들어오면 오늘 장면을 한 문장으로 소개해 주세요.",
  explore: "한 영역을 골라 옆 사람과 근거를 한 문장씩 나눠 보세요.",
  reveal: "결과는 맞고 틀림이 아니에요. 생각이 갈린 영역부터 서로의 이유를 들어 보세요.",
  closed: "오늘 해 볼 작은 실천 하나를 각자 정해 보세요.",
};
const POSES = ["welcome", "thinking", "explaining", "celebrating", "reflecting"];

// ---------- tiny DOM helpers ----------
function makeEl(doc) {
  return function el(tag, attrs = {}, ...children) {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs ?? {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
      else if (key === "style" && typeof value === "object") Object.assign(node.style, value);
      else node.setAttribute(key, value === true ? "" : String(value));
    }
    for (const child of children.flat(Infinity)) {
      if (child === undefined || child === null || child === false) continue;
      node.append(typeof child === "string" || typeof child === "number" ? doc.createTextNode(String(child)) : child);
    }
    return node;
  };
}

function pct(value) { return `${(value * 100).toFixed(3)}%`; }

function stripRolePrefix(text = "") { return text.replace(/^가상 역할 시나리오\s*[:：]\s*/, ""); }

function normalizeCode(value = "") { return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, JOIN_CODE_LENGTH); }

// ---------- mount ----------
export async function mount(options = {}) {
  const win = options.win ?? globalThis.window;
  const doc = options.doc ?? win.document;
  const fetchImpl = options.fetch ?? win.fetch.bind(win);
  const storage = options.storage ?? safeStorage(() => win.localStorage);
  const session = options.sessionStorage ?? safeStorage(() => win.sessionStorage);
  const el = makeEl(doc);
  const html = doc.documentElement;
  const contentBase = new URL(options.contentBase ?? html.dataset.contentBase ?? "../../content/", doc.baseURI).href;
  const apiBase = (options.apiBase ?? html.dataset.apiBase ?? "/api/spot").replace(/\/$/, "");
  if (html.dataset.mascotSrc) html.style.setProperty("--dori-sprite", `url("${html.dataset.mascotSrc}")`);

  const $ = id => doc.getElementById(id);
  const views = { play: $("view-play"), join: $("view-join"), teach: $("view-teach"), projector: $("view-projector") };
  const timers = new Set();
  let destroyed = false;

  const S = {
    content: null, framework: null, catalog: null, demo: null, attrs: null,
    server: undefined, // undefined = unknown, false = none (static preview), object = /config
    view: null,
    play: { progress: null, setId: null, sceneId: null, regionId: null, pending: null, confirmRestart: false },
    join: { auth: null, phase: null, sceneId: null, submitted: {}, pending: {}, regionId: null, message: "", busy: false, lost: false, sig: "" },
    teach: { token: "", contentId: null, sess: null, state: null, sceneId: null, agg: null, recap: null, confirmDelete: false, message: "", busy: false, sig: "" },
    projector: { key: "", state: null, agg: null, message: "", demo: null, sig: "" },
  };

  function announce(message) {
    const status = $("spot-status");
    if (!status) return;
    status.textContent = "";
    win.setTimeout(() => { if (!destroyed) status.textContent = message; }, 30);
  }

  function setTimer(fn, ms) {
    const id = win.setTimeout(() => { timers.delete(id); if (!destroyed) fn(); }, ms);
    timers.add(id);
    return id;
  }
  function clearTimers() { for (const id of timers) win.clearTimeout(id); timers.clear(); pollTimer = null; }
  // One polling chain at a time, so repeated polls never stack up.
  let pollTimer = null;
  function schedulePoll(fn) {
    if (pollTimer) { win.clearTimeout(pollTimer); timers.delete(pollTimer); }
    // Back off while the server can't be reached: 3 s, 6 s, 12 s, then every 15 s.
    const delay = Math.min(POLL_MS * 2 ** Math.max(0, netFails - 1), POLL_MAX_MS);
    pollTimer = setTimer(() => { pollTimer = null; fn(); }, delay);
  }

  // ---- connection state: a calm notice after two failed calls in a row, cleared on the next answer ----
  let netFails = 0;
  function noteNet(status) {
    const was = netFails >= NET_NOTICE_AFTER;
    netFails = status === 0 || status >= 500 ? netFails + 1 : 0;
    const now = netFails >= NET_NOTICE_AFTER;
    const banner = $("spot-net");
    if (banner) banner.hidden = !now;
    if (now && !was) announce("연결이 잠시 끊겼어요. 자동으로 다시 연결하고 있어요.");
    if (was && !now) announce("다시 연결됐어요.");
  }
  function pollNow() {
    if (destroyed) return;
    if (S.view === "join" && S.join.auth) joinPoll();
    else if (S.view === "teach" && S.teach.sess) teachPoll();
    else if (S.view === "projector" && S.projector.key) projectorPoll();
  }

  // Re-render from a background poll without throwing keyboard focus away.
  function keepFocus(render) {
    const active = doc.activeElement;
    let selector = null;
    if (active && active !== doc.body) {
      if (active.id) selector = `#${active.id}`;
      else if (active.dataset?.choice) selector = `[data-choice="${active.dataset.choice}"]`;
      else if (active.dataset?.region) selector = `.${active.classList[0]}[data-region="${active.dataset.region}"]`;
      else if (active.dataset?.phase) selector = `[data-phase="${active.dataset.phase}"]`;
      else if (active.dataset?.scene) selector = `.${active.classList[0]}[data-scene="${active.dataset.scene}"]`;
    }
    render();
    if (selector) { const node = doc.querySelector(selector); if (node && node !== doc.activeElement) node.focus(); }
  }

  // ---------- network ----------
  async function getJSON(url) {
    const response = await fetchImpl(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return response.json();
  }

  async function api(method, path, { body, bearer, headers = {} } = {}) {
    const init = { method, headers: { Accept: "application/json", ...headers } };
    if (bearer) init.headers.Authorization = `Bearer ${bearer}`;
    if (body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
    let response;
    // A hung request must not freeze the screen: give up after 10 s and let the next poll try again.
    const abort = typeof win.AbortController === "function" ? new win.AbortController() : null;
    const guard = abort ? win.setTimeout(() => abort.abort(), API_TIMEOUT_MS) : null;
    if (abort) init.signal = abort.signal;
    try { response = await fetchImpl(`${apiBase}${path}`, init); }
    catch { if (guard) win.clearTimeout(guard); noteNet(0); return { status: 0, data: null }; }
    let data = null;
    if (response.status !== 204) { try { data = await response.json(); } catch { data = null; } }
    if (guard) win.clearTimeout(guard);
    noteNet(response.status);
    return { status: response.status, data };
  }

  async function detectServer() {
    const { status, data } = await api("GET", "/config");
    S.server = status === 200 && data && typeof data.mode === "string" ? data : false;
  }

  // ---------- shared pieces ----------
  function dori(pose, extraClass = "") {
    const p = POSES.includes(pose) ? pose : "welcome";
    return el("span", { class: `dori dori-${p} ${extraClass}`.trim(), "data-pose": p, "aria-hidden": "true" });
  }

  function needsNotice() { return S.content.scenes.some(scene => scene.reviewStatus !== "approved"); }

  function serverOnly(title) {
    return el("div", { class: "card server-only" },
      el("h2", { id: `${title}-title`, text: title === "join" ? "참가하기" : "강사 콘솔" }),
      el("p", { text: "이 화면은 로컬 서버에서만 동작해요." }),
      el("p", { class: "muted", text: "지금은 정적 미리보기예요. ‘혼자 탐색’과 프로젝터의 ‘합성 데모’는 바로 볼 수 있어요." }),
      el("p", {}, el("a", { class: "btn", href: "#play", text: "혼자 탐색으로 가기" })));
  }

  // Scenes of one class set (catalog entry), in the set's order.
  function scenesForContent(contentId) {
    return setScenes(S.content, S.catalog, contentId);
  }

  // Scene board: picture with numbered hotspots + the same regions as a text list.
  // Only public region fields are used here.
  function sceneBoard(pub, { prefix, selectedId, statusOf, onSelect, heading = true }) {
    const figure = el("div", { class: "scene-figure" },
      el("img", { class: "scene-art", src: new URL(pub.art, doc.baseURI).href, alt: pub.artAlt, width: 1200, height: 800, decoding: "async" }));
    const overlay = el("div", { class: "hotspots" });
    const list = el("ol", { class: "region-list", "aria-label": `${pub.title} 관찰 영역 목록` });
    for (const region of pub.regions) {
      const status = statusOf(region.id);
      const s = region.shape;
      const selected = region.id === selectedId;
      const stateText = status.looked ? "살펴봄" : "아직";
      overlay.append(el("button", {
        type: "button", class: `hotspot${status.looked ? " is-looked" : ""}`,
        "data-region": region.id, "data-number": region.number, "aria-pressed": String(selected),
        style: { left: pct(s.x), top: pct(s.y), width: pct(s.w), height: pct(s.h) },
        onclick: () => onSelect(region.id),
      }, el("span", { class: "hotspot-badge" },
        // The visible number starts the accessible name (WCAG 2.5.3 label in name); the rest is screen-reader text.
        el("span", { class: "hotspot-num", text: String(region.number) }),
        status.looked ? el("span", { class: "hotspot-check", "aria-hidden": "true", text: "✓" }) : null),
      el("span", { class: "sr-only", text: `번 영역, ${region.label}, ${stateText}` })));
      list.append(el("li", {}, el("button", {
        type: "button", class: `region-item${status.looked ? " is-looked" : ""}`,
        "data-region": region.id, "data-number": region.number, "aria-pressed": String(selected),
        onclick: () => onSelect(region.id),
      },
      el("span", { class: "region-num", "aria-hidden": "true", text: String(region.number) }),
      el("span", { class: "region-text" },
        el("span", { class: "sr-only", text: `${region.number}번 영역, ` }),
        el("strong", { class: "region-label", text: region.label }),
        el("span", { class: "region-alt", text: region.textAlternative })),
      el("span", { class: "region-state", text: status.looked ? `✓ ${status.note ?? "살펴봄"}` : "아직" }))));
    }
    figure.append(overlay);
    return el("div", { class: "board", id: `${prefix}-board` },
      heading ? el("h3", { class: "board-title" }, pub.title, el("span", { class: "fictional-tag", text: "가상 장면" })) : null,
      heading ? el("p", { class: "muted", text: pub.summary }) : null,
      figure,
      el("h4", { class: "list-title", text: "글로 보기 · 같은 영역을 목록으로 골라요" }),
      list);
  }

  // Pre-choice panel: question + exactly two choice buttons. Uses only the public region.
  function choicePanel(pubRegion, { prefix, pending, onPick, confirmLabel, onConfirm, busy, note }) {
    const choiceButtons = pubRegion.choices.map(choice => el("button", {
      type: "button", class: "choice", "data-choice": choice.id, "aria-pressed": String(pending === choice.id),
      onclick: () => onPick(choice.id),
    }, el("span", { class: "choice-mark", "aria-hidden": "true", text: pending === choice.id ? "●" : "○" }), choice.label));
    return el("div", { class: "panel-body" },
      el("p", { class: "region-desc", text: pubRegion.textAlternative }),
      el("p", { class: "ask", text: "이 장면은 어떻게 보이나요? 하나를 골라 주세요." }),
      el("div", { class: "choices", role: "group", "aria-label": "행동 분류 선택" }, choiceButtons),
      el("button", {
        type: "button", class: "btn btn-primary confirm", id: `${prefix}-confirm`,
        "aria-disabled": String(!pending || busy), onclick: () => { if (pending && !busy) onConfirm(); },
      }, confirmLabel),
      note ? el("p", { class: "muted small", text: note }) : null);
  }

  // Post-choice content. Only called once the choice is fixed.
  function revealBlock(region, choiceId, { prefix, showChoices = true, lockedNote = "고정됨" }) {
    const info = revealRegion(region, choiceId, S.framework);
    const chosenLabel = region.choices.find(choice => choice.id === choiceId)?.label ?? choiceId;
    const role = info.roleScenario;
    const roleName = S.framework.roles?.find(item => item.tag === role?.tag)?.nameKo ?? role?.tag;
    return el("div", { class: "reveal", "data-reveal": region.id },
      showChoices ? el("div", { class: "choices", role: "group", "aria-label": "고정된 선택" },
        region.choices.map(choice => el("button", {
          type: "button", class: "choice is-fixed", "data-choice": choice.id,
          "aria-pressed": String(choice.id === choiceId), "aria-disabled": "true",
        }, el("span", { class: "choice-mark", "aria-hidden": "true", text: choice.id === choiceId ? "●" : "○" }), choice.label))) : null,
      el("p", { class: "chosen" }, el("span", { "aria-hidden": "true", text: "🔒 " }), `내 선택: ${chosenLabel} · ${lockedNote}`),
      el("h4", { class: "reveal-title", id: `${prefix}-reveal-title`, tabindex: "-1", text: "함께 생각해 볼 점" }),
      el("p", { class: "fit", text: fitMessage[info.fit] }),
      el("p", { class: "primary-view", text: `이 장면을 보는 주된 해석: ${info.primaryLabel}` }),
      el("div", { class: "attrs" },
        el("p", { class: "label", text: "관련 안전문화 속성" }),
        el("ul", { class: "attr-list" }, info.attributes.map(attr => el("li", { class: "attr" },
          el("strong", { class: "attr-code", text: attr.code }), ` ${attr.nameKo ?? ""}`,
          el("span", { class: "attr-principle", text: ` · ${attr.principle} ${attr.principleNameKo ?? ""}` }),
          attr.definitionKo ? el("span", { class: "attr-def", text: attr.definitionKo }) : null)))),
      el("p", { class: "explain", text: info.explanation }),
      el("div", { class: "practice" }, el("p", { class: "label", text: "작은 실천" }), el("p", { text: info.practiceAction })),
      info.reflectionPrompt ? el("div", { class: "reflect" }, el("p", { class: "label", text: "생각해 보기" }), el("p", { text: info.reflectionPrompt })) : null,
      role ? el("div", { class: "role" },
        el("p", { class: "label", text: `가상 역할 시나리오 · ${roleName}` }),
        el("p", { text: stripRolePrefix(role.text) }),
        el("p", { class: "muted small", text: "공식 직급별 지침이 아닌 교육용 가상 예시예요." })) : null,
      el("p", { class: "muted small", text: `근거 유형: ${BASIS_LABEL[info.basis] ?? info.basis}` }));
  }

  // ---------- heatmap (projector / teach / synthetic demo) ----------
  function heatmapBoard(pub, agg, { synthetic = false, prefix = "heat" } = {}) {
    const figure = el("div", { class: "scene-figure heat-figure" },
      el("img", { class: "scene-art", src: new URL(pub.art, doc.baseURI).href, alt: pub.artAlt, width: 1200, height: 800, decoding: "async" }));
    const list = el("ul", { class: "heat-list" });
    const wrap = el("div", { class: "heatmap", id: `${prefix}-heatmap`, "data-synthetic": String(synthetic) });
    if (synthetic) wrap.append(el("p", { class: "synthetic-label", text: "합성 데이터 · 실제 교육생 응답이 아니에요" }));
    if (!agg || agg.suppressed) {
      wrap.append(figure, el("p", { class: "suppressed-all", "data-suppressed": "all", text: "참여 인원이 적어 분포를 모두 숨겼어요." }));
      return wrap;
    }
    const overlay = el("div", { class: "heat-overlay", "aria-hidden": "true" });
    const totals = pub.regions.map(region => agg.regions?.[region.id]).filter(cell => cell?.shown).map(cell => cell.total || 0);
    const max = Math.max(1, ...totals);
    for (const region of pub.regions) {
      const cell = agg.regions?.[region.id];
      const s = region.shape;
      const cx = s.x + s.w / 2; const cy = s.y + s.h / 2;
      if (cell?.shown) {
        const size = 0.04 + 0.06 * Math.sqrt((cell.total || 0) / max); // fraction of scene width: max 10% so the scene stays visible
        overlay.append(el("div", { class: "heat-spot", "data-region": region.id, style: { left: pct(cx), top: pct(cy), width: pct(size) } },
          el("span", { class: "heat-circle" }, el("span", { class: "heat-count", text: String(cell.total) })),
          el("span", { class: "heat-line" }, `${region.number} · 실천 ${cell.practice} · 개선 기회 ${cell.opportunity}`)));
        list.append(el("li", { "data-region": region.id },
          el("strong", { text: `${region.number}. ${region.label}` }),
          ` — 실천 ${cell.practice} · 개선 기회 ${cell.opportunity} (모두 ${cell.total})`));
      } else {
        overlay.append(el("div", { class: "heat-spot is-hidden", "data-region": region.id, style: { left: pct(cx), top: pct(cy) } },
          el("span", { class: "heat-hidden", text: `${region.number} · 응답이 적어 숨겼어요` })));
        list.append(el("li", { "data-region": region.id, "data-hidden": "true" },
          el("strong", { text: `${region.number}. ${region.label}` }), " — 응답이 적어 숨겼어요"));
      }
    }
    figure.append(overlay);
    wrap.append(figure,
      el("p", { class: "muted small", text: "원 크기는 그 영역의 응답 수예요. 사람별 응답은 보여 주지 않아요." }),
      el("h4", { class: "list-title", text: "글로 보기" }), list);
    return wrap;
  }

  let aggregateFn = options.aggregate ?? null;
  async function loadAggregate() {
    if (aggregateFn) return aggregateFn;
    try { aggregateFn = (await import("./spot-aggregate.mjs")).aggregate; } catch { aggregateFn = null; }
    return aggregateFn;
  }

  // ---------- focus helper ----------
  function focusLater(id) {
    const node = $(id);
    if (node && typeof node.focus === "function") node.focus({ preventScroll: false });
  }

  // =====================================================================
  // #play — solo exploration
  // =====================================================================
  function playStatus(regionId) {
    const chosen = S.play.progress.choices[regionId];
    return { looked: Boolean(chosen) };
  }

  function renderPlay(focusId) {
    const P = S.play;
    const view = views.play;
    if (S.content.publicOnly) {
      // Classroom server: explanations are not sent to browsers before reveal, so solo play is not offered here.
      view.replaceChildren(el("div", { class: "intro" }, dori("welcome", "intro-dori"),
        el("div", {}, el("h2", { id: "play-title", tabindex: "-1", text: "수업용 화면이에요" }),
          el("p", { class: "muted", text: "이 주소에서는 강사가 알려 준 참가 코드로 참여해요. 혼자 탐색은 미리보기 버전에서 할 수 있어요." }),
          el("p", {}, el("a", { href: "#join", class: "btn btn-primary" }, "참가 코드 입력하기")))));
      if (focusId) focusLater(focusId);
      return;
    }
    const sets = S.catalog?.catalog ?? [];
    const set = sets.find(item => item.contentId === P.setId) ?? sets[0] ?? null;
    P.setId = set?.contentId ?? null;
    const setList = scenesForContent(P.setId);
    const scene = setList.find(item => item.sceneId === P.sceneId) ?? setList[0];
    P.sceneId = scene.sceneId;
    const pub = publicScene(scene);
    const overall = overallProgress(P.progress, S.content, setList);
    const sp = sceneProgress(P.progress, scene);
    const selectedPub = pub.regions.find(region => region.id === P.regionId) ?? null;
    const chosen = selectedPub ? P.progress.choices[selectedPub.id] : null;
    const pose = selectedPub && chosen ? "explaining" : sp.complete ? "celebrating" : (selectedPub || overall.done) ? "thinking" : "welcome";

    // Class sets: the same pressed-button group pattern as the scene buttons. Choices stay per region,
    // so a scene that appears in two sets keeps what was already explored.
    const setPicker = sets.length > 1
      ? el("div", { class: "set-picker", id: "play-sets", role: "group", "aria-label": "수업 묶음 고르기" },
        sets.map(item => {
          const prog = overallProgress(P.progress, S.content, scenesForContent(item.contentId));
          return el("button", {
            type: "button", class: "set-pick", "data-set": item.contentId, "aria-pressed": String(item.contentId === P.setId),
            id: `play-set-${item.contentId}`,
            onclick: () => {
              if (item.contentId === P.setId) return;
              const list = scenesForContent(item.contentId);
              P.setId = item.contentId; P.regionId = null; P.pending = null; P.confirmRestart = false;
              P.sceneId = (list.find(entry => entry.sceneId === P.progress.lastScene) ?? list[0]).sceneId;
              P.progress = { ...P.progress, lastSet: item.contentId, lastScene: P.sceneId };
              saveProgress(storage, P.progress);
              renderPlay(`play-set-${item.contentId}`);
              announce(`${item.title} 묶음을 열었어요. 장면 ${list.length}개, ${prog.done} / ${prog.total} 살펴봄.`);
            },
          }, el("strong", { text: item.title }), el("span", { class: "set-prog", text: `${prog.done} / ${prog.total} 살펴봄${prog.done === prog.total ? " ✓" : ""}` }));
        }))
      : null;

    const picker = el("div", { class: "scene-picker", role: "group", "aria-label": "장면 고르기" },
      setList.map(item => {
        const prog = sceneProgress(P.progress, item);
        return el("button", {
          type: "button", class: "scene-pick", "data-scene": item.sceneId, "aria-pressed": String(item.sceneId === scene.sceneId),
          onclick: () => { P.sceneId = item.sceneId; P.regionId = null; P.pending = null; P.progress = { ...P.progress, lastScene: item.sceneId }; saveProgress(storage, P.progress); renderPlay(`play-scene-${item.sceneId}`); announce(`${item.title} 장면을 열었어요.`); },
          id: `play-scene-${item.sceneId}`,
        }, el("strong", { text: item.title }), el("span", { class: "scene-prog", text: `${prog.done} / ${prog.total} 살펴봄${prog.complete ? " ✓" : ""}` }));
      }));

    const board = sceneBoard(pub, {
      prefix: "play", selectedId: P.regionId, statusOf: playStatus,
      onSelect: id => { P.regionId = id; P.pending = null; renderPlay("play-panel-title"); },
    });

    let panel = null;
    if (selectedPub) {
      const region = scene.regions.find(item => item.id === selectedPub.id);
      const nextRegion = pub.regions.find(item => !P.progress.choices[item.id] && item.id !== selectedPub.id);
      const nextScene = setList.find(item => !sceneProgress(P.progress, item).complete && item.sceneId !== scene.sceneId);
      panel = el("section", { class: "panel", id: "play-panel", "aria-labelledby": "play-panel-title" },
        el("h3", { id: "play-panel-title", tabindex: "-1" }, el("span", { class: "panel-num", "aria-hidden": "true", text: String(selectedPub.number) }), `${selectedPub.number}. ${selectedPub.label}`),
        chosen
          ? [el("p", { class: "region-desc", text: selectedPub.textAlternative }), revealBlock(region, chosen, { prefix: "play" })]
          : choicePanel(selectedPub, {
            prefix: "play", pending: P.pending, confirmLabel: "선택 확정",
            note: "확정하면 바꿀 수 없어요. 확정한 뒤에 해설이 열려요.",
            onPick: id => { P.pending = id; renderPlay(); focusChoice("play-panel", id); },
            onConfirm: () => {
              const next = choose(P.progress, S.content, scene.sceneId, selectedPub.id, P.pending);
              if (next === P.progress) return;
              P.progress = next; P.pending = null; saveProgress(storage, P.progress);
              renderPlay("play-reveal-title");
              const done = sceneProgress(P.progress, scene);
              announce(`선택을 확정했어요. ${done.done} / ${done.total} 살펴봄.`);
            },
          }),
        chosen ? el("div", { class: "panel-actions" },
          nextRegion ? el("button", { type: "button", class: "btn", onclick: () => { P.regionId = nextRegion.id; P.pending = null; renderPlay("play-panel-title"); } }, `다음 영역 보기 (${nextRegion.number}번)`) : null,
          !nextRegion && nextScene ? el("button", { type: "button", class: "btn", onclick: () => { P.sceneId = nextScene.sceneId; P.regionId = null; renderPlay(`play-scene-${nextScene.sceneId}`); } }, `다른 장면 보기 (${nextScene.title})`) : null,
          el("button", { type: "button", class: "btn btn-quiet", onclick: () => { P.regionId = null; renderPlay(`play-scene-${scene.sceneId}`); } }, "장면으로 돌아가기")) : null);
    } else {
      panel = el("section", { class: "panel panel-empty", id: "play-panel", "aria-label": "영역 안내" },
        el("p", { text: sp.complete ? "이 장면의 네 영역을 모두 살펴봤어요. 다른 장면도 열어 보거나, 살펴본 영역을 다시 눌러 해설을 볼 수 있어요." : "그림의 번호나 아래 목록에서 영역 하나를 골라 주세요." }));
    }

    const restartBox = P.confirmRestart
      ? el("div", { class: "restart-confirm", id: "play-restart-confirm", role: "group", "aria-labelledby": "play-restart-q" },
        el("p", { id: "play-restart-q", tabindex: "-1", text: sets.length > 1 ? "모든 묶음에서 지금까지 고른 내용이 이 기기에서 지워져요. 처음부터 다시 할까요?" : "지금까지 고른 내용이 이 기기에서 모두 지워져요. 처음부터 다시 할까요?" }),
        el("div", { class: "row" },
          el("button", { type: "button", class: "btn btn-primary", id: "play-restart-yes", onclick: () => {
            P.progress = restart(P.progress); P.regionId = null; P.pending = null; P.confirmRestart = false;
            P.sceneId = setList[0].sceneId; saveProgress(storage, P.progress); renderPlay("play-title"); announce("처음부터 다시 시작해요.");
          } }, "네, 다시 시작"),
          el("button", { type: "button", class: "btn", id: "play-restart-no", onclick: () => { P.confirmRestart = false; renderPlay("play-restart"); } }, "아니요")))
      : el("button", { type: "button", class: "btn btn-quiet", id: "play-restart", onclick: () => { P.confirmRestart = true; renderPlay("play-restart-q"); } }, "처음부터 다시");

    view.replaceChildren(
      el("div", { class: "intro" },
        dori(pose, "intro-dori"),
        el("div", {},
          el("h2", { id: "play-title", tabindex: "-1", text: set?.title ?? "일상 속 안전문화 찾기" }),
          el("p", { class: "muted", text: "그림에서 눈에 띄는 행동을 골라 ‘안전문화 실천’인지 ‘개선 기회’인지 생각해 보세요. 고른 뒤에 해설이 열려요." }),
          el("p", { class: "overall", id: "play-overall", text: `전체 ${overall.done} / ${overall.total} 살펴봄` }))),
      setPicker,
      picker,
      el("div", { class: "workspace" }, board, panel),
      el("div", { class: "restart" }, restartBox));
    if (focusId) focusLater(focusId);
  }

  function focusChoice(panelId, choiceId) {
    const node = $(panelId)?.querySelector(`[data-choice="${choiceId}"]`);
    if (node) node.focus();
  }

  // =====================================================================
  // #join — trainee
  // =====================================================================
  function joinScene() {
    const J = S.join;
    if (!J.sceneId) return null;
    return findScene(S.content, J.sceneId) ?? null;
  }

  async function joinRestore() {
    const J = S.join;
    let saved = null;
    try { saved = JSON.parse(session.getItem(PARTICIPANT_KEY) ?? "null"); } catch { saved = null; }
    if (!saved?.participantToken || !saved?.sessionId) return;
    J.auth = saved;
    await joinPoll(true);
  }

  // Explanations arrive from the server only once the instructor opens the results (phase reveal).
  async function joinLoadReveal() {
    const J = S.join;
    const scene = joinScene();
    if (!scene || scene.regions.every(region => region.interpretation)) return;
    const { status, data } = await api("GET", `/sessions/${encodeURIComponent(J.auth.sessionId)}/reveal?sceneId=${encodeURIComponent(scene.sceneId)}`, { bearer: J.auth.participantToken });
    if (status !== 200 || !Array.isArray(data?.regions)) return;
    for (const item of data.regions) {
      const region = scene.regions.find(r => r.id === item.id);
      if (region) Object.assign(region, item);
    }
  }

  async function joinPoll(force = false) {
    const J = S.join;
    if (!J.auth || destroyed) return;
    const { status, data } = await api("GET", `/sessions/${encodeURIComponent(J.auth.sessionId)}/state`, { bearer: J.auth.participantToken });
    if (status === 200 && data) {
      const before = J.phase;
      J.phase = data.phase; J.sceneId = data.sceneId ?? J.sceneId;
      // Restore only from the server. Nothing stored locally is ever re-sent.
      if (data.submitted && typeof data.submitted === "object") J.submitted = { ...data.submitted };
      J.lost = false;
      if (J.phase === "reveal") await joinLoadReveal();
      const sig = JSON.stringify([J.phase, J.sceneId, J.submitted, Boolean(joinScene()?.regions[0]?.interpretation)]);
      if (force || sig !== J.sig) {
        J.sig = sig;
        if (S.view === "join") keepFocus(() => renderJoin());
        if (before && before !== J.phase) announce(`단계가 바뀌었어요: ${PHASE_LABEL[J.phase] ?? J.phase}`);
      }
    } else if (status === 401 || status === 403 || status === 404) {
      session.removeItem(PARTICIPANT_KEY);
      J.auth = null; J.phase = null; J.submitted = {}; J.pending = {}; J.lost = true; J.sig = "";
      J.message = "세션이 끝났거나 찾을 수 없어요. 새 참가 코드로 다시 들어와 주세요.";
      if (S.view === "join") renderJoin();
      announce(J.message);
      return;
    }
    if (J.auth && J.phase !== "closed" && S.view === "join") schedulePoll(() => joinPoll());
  }

  async function joinSubmitCode(code) {
    const J = S.join;
    if (code.length !== JOIN_CODE_LENGTH) { J.message = "참가 코드 6자리를 입력해 주세요."; renderJoin("join-code"); announce(J.message); return; }
    J.busy = true;
    const { status, data } = await api("POST", "/join", { body: { joinCode: code } });
    J.busy = false;
    if ((status === 200 || status === 201) && data?.participantToken) {
      J.auth = { sessionId: data.sessionId, participantToken: data.participantToken, contentId: data.contentId };
      session.setItem(PARTICIPANT_KEY, JSON.stringify(J.auth));
      J.phase = data.phase; J.submitted = { ...(data.submitted ?? {}) }; J.pending = {}; J.message = ""; J.sig = "";
      announce("참가했어요. 이름은 묻지 않아요.");
      await joinPoll(true);
      focusLater("join-title");
    } else {
      J.message = status === 0 ? "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요." : status === 429 ? "잠시 뒤 다시 시도해 주세요." : status === 404 ? "코드를 찾지 못했어요. 코드를 다시 확인해 주세요." : status === 409 ? "지금은 들어갈 수 없는 세션이에요." : "참가하지 못했어요. 코드를 다시 확인해 주세요.";
      renderJoin("join-code"); announce(J.message);
    }
  }

  async function joinSubmitChoice(regionId) {
    const J = S.join;
    const choiceId = J.pending[regionId];
    if (!choiceId || J.busy || J.submitted[regionId]) return;
    J.busy = true; renderJoin();
    const { status, data } = await api("POST", `/sessions/${encodeURIComponent(J.auth.sessionId)}/responses`, { bearer: J.auth.participantToken, body: { regionId, choiceId } });
    J.busy = false;
    delete J.pending[regionId];
    if (status === 201) {
      J.submitted = { ...J.submitted, [regionId]: data?.choiceId ?? choiceId };
      J.message = "제출했어요.";
    } else if (status === 409 && data?.choiceId) {
      J.submitted = { ...J.submitted, [regionId]: data.choiceId };
      J.message = "이미 제출한 선택이 있어요. 처음 제출한 선택이 그대로 유지돼요.";
    } else if (status === 409) {
      J.message = "지금은 제출할 수 없는 단계예요.";
      await joinPoll(true);
    } else if (status === 401 || status === 403 || status === 404) {
      await joinPoll(true); return;
    } else {
      J.message = "제출하지 못했어요. 연결을 확인하고 다시 눌러 주세요.";
      J.pending[regionId] = choiceId; // keep the local pick; it is sent only if the user presses 제출 again
    }
    J.sig = "";
    renderJoin(J.submitted[regionId] ? "join-reveal-title" : "join-panel-title");
    announce(J.message);
  }

  function renderJoin(focusId) {
    const J = S.join;
    const view = views.join;
    if (!S.server) { view.replaceChildren(serverOnly("join")); return; }
    if (!J.auth) {
      const input = el("input", {
        id: "join-code", class: "code-input", name: "joinCode", inputmode: "text", autocomplete: "off", autocapitalize: "characters",
        spellcheck: "false", maxlength: String(JOIN_CODE_LENGTH), "aria-describedby": "join-help", required: true,
      });
      input.addEventListener("input", () => { const v = normalizeCode(input.value); if (v !== input.value) input.value = v; });
      const form = el("form", { class: "join-form", novalidate: true, onsubmit: event => { event.preventDefault(); joinSubmitCode(normalizeCode(input.value)); } },
        el("label", { for: "join-code", class: "code-label", text: "참가 코드" }), input,
        el("p", { id: "join-help", class: "muted", text: "강사가 알려 준 6자리 코드를 입력해 주세요. 이름은 묻지 않아요." }),
        el("button", { type: "submit", class: "btn btn-primary btn-wide", "aria-disabled": String(J.busy) }, "참가하기"));
      view.replaceChildren(el("div", { class: "intro" }, dori("welcome", "intro-dori"),
        el("div", {}, el("h2", { id: "join-title", tabindex: "-1", text: "수업에 참가하기" }), el("p", { class: "muted", text: "익명으로 참여해요. 선택은 직접 ‘제출’을 눌러야 보내져요." }))),
      el("div", { class: "card" }, form, J.message ? el("p", { class: "message", role: "alert", text: J.message }) : null));
      if (focusId) focusLater(focusId);
      return;
    }
    const scene = joinScene();
    const phase = J.phase;
    const phaseLine = el("p", { class: "phase-line", id: "join-phase" }, el("span", { class: "phase-chip", text: PHASE_LABEL[phase] ?? "연결 중" }),
      phase === "lobby" ? " 강사가 시작하면 장면이 열려요." : phase === "explore" ? " 영역을 골라 선택한 뒤 ‘제출’을 눌러 주세요." : phase === "reveal" ? " 결과가 공개됐어요. 내가 제출한 영역의 해설을 볼 수 있어요." : phase === "closed" ? " 세션이 끝났어요. 참여해 주셔서 고마워요." : "");
    const leave = el("button", { type: "button", class: "btn btn-quiet", id: "join-leave", onclick: () => {
      session.removeItem(PARTICIPANT_KEY); J.auth = null; J.phase = null; J.submitted = {}; J.pending = {}; J.regionId = null; J.message = ""; J.sig = ""; clearTimers(); renderJoin("join-code");
    } }, "이 기기에서 나가기");
    const pose = phase === "lobby" ? "welcome" : phase === "reveal" ? "reflecting" : phase === "closed" ? "welcome" : J.regionId && J.submitted[J.regionId] ? "explaining" : "thinking";
    const parts = [el("div", { class: "intro" }, dori(pose, "intro-dori"),
      el("div", {}, el("h2", { id: "join-title", tabindex: "-1", text: "수업 참여 중" }), phaseLine))];
    if (scene && (phase === "explore" || phase === "reveal")) {
      const pub = publicScene(scene);
      const doneCount = pub.regions.filter(region => J.submitted[region.id]).length;
      parts.push(el("p", { class: "overall", text: `${doneCount} / ${pub.regions.length} 제출함` }));
      const board = sceneBoard(pub, {
        prefix: "join", selectedId: J.regionId,
        statusOf: id => ({ looked: Boolean(J.submitted[id]), note: "제출함" }),
        onSelect: id => { J.regionId = id; renderJoin("join-panel-title"); },
      });
      let panel = el("section", { class: "panel panel-empty", id: "join-panel", "aria-label": "영역 안내" }, el("p", { text: "그림의 번호나 목록에서 영역 하나를 골라 주세요." }));
      const selectedPub = pub.regions.find(region => region.id === J.regionId);
      if (selectedPub) {
        const region = scene.regions.find(item => item.id === selectedPub.id);
        const submitted = J.submitted[selectedPub.id];
        let body;
        if (submitted && phase === "reveal" && region.interpretation) body = [el("p", { class: "region-desc", text: selectedPub.textAlternative }), revealBlock(region, submitted, { prefix: "join", lockedNote: "제출함" })];
        else if (submitted && phase === "reveal") body = [el("p", { class: "region-desc", text: selectedPub.textAlternative }), el("p", { class: "muted", role: "status", text: "해설을 불러오는 중이에요." })];
        else if (submitted) body = [el("p", { class: "region-desc", text: selectedPub.textAlternative }),
          el("p", { class: "chosen" }, el("span", { "aria-hidden": "true", text: "✓ " }), `제출했어요: ${selectedPub.choices.find(c => c.id === submitted)?.label ?? submitted}`),
          el("h4", { id: "join-reveal-title", tabindex: "-1", class: "reveal-title", text: "해설은 강사가 결과를 공개하면 열려요." })];
        else if (phase === "explore") body = choicePanel(selectedPub, {
          prefix: "join", pending: J.pending[selectedPub.id], confirmLabel: J.busy ? "보내는 중…" : "제출", busy: J.busy,
          note: "‘제출’을 눌러야 보내져요. 제출한 선택은 바꿀 수 없어요.",
          onPick: id => { J.pending = { ...J.pending, [selectedPub.id]: id }; renderJoin(); focusChoice("join-panel", id); },
          onConfirm: () => joinSubmitChoice(selectedPub.id),
        });
        else body = [el("p", { class: "region-desc", text: selectedPub.textAlternative }), el("p", { class: "muted", text: "이 영역은 제출하지 않았어요. 전체 화면의 결과를 함께 보세요." })];
        panel = el("section", { class: "panel", id: "join-panel", "aria-labelledby": "join-panel-title" },
          el("h3", { id: "join-panel-title", tabindex: "-1" }, el("span", { class: "panel-num", "aria-hidden": "true", text: String(selectedPub.number) }), `${selectedPub.number}. ${selectedPub.label}`), body);
      }
      parts.push(el("div", { class: "workspace" }, board, panel));
    } else if (phase === "lobby") {
      parts.push(el("div", { class: "card" }, el("p", { text: "잠시 기다려 주세요. 곧 장면이 열려요." })));
    }
    if (J.message) parts.push(el("p", { class: "message", text: J.message }));
    parts.push(el("div", { class: "restart" }, leave));
    view.replaceChildren(...parts);
    if (focusId) focusLater(focusId);
  }

  // =====================================================================
  // #teach — instructor console
  // =====================================================================
  function teachSaved() {
    try { return JSON.parse(session.getItem(TEACH_KEY) ?? "null"); } catch { return null; }
  }

  async function teachPoll(force = false) {
    const T = S.teach;
    if (!T.sess || destroyed) return;
    const path = `/sessions/${encodeURIComponent(T.sess.sessionId)}`;
    const { status, data } = await api("GET", `${path}/state`, { bearer: T.sess.instructorKey });
    if (status === 200 && data) {
      T.state = data;
      if (data.sceneId && !T.sceneId) T.sceneId = data.sceneId;
      if (data.phase === "reveal") {
        const agg = await api("GET", `${path}/aggregate?sceneId=${encodeURIComponent(data.sceneId ?? "")}`, { bearer: T.sess.instructorKey });
        T.agg = agg.status === 200 ? agg.data : null;
      } else T.agg = null;
      if (data.phase === "closed" && !T.recap) {
        // End-of-class recap: the same anonymous, suppressed aggregate per scene. Never who chose what.
        const recap = [];
        for (const scene of scenesForContent(T.sess.contentId)) {
          const agg = await api("GET", `${path}/aggregate?sceneId=${encodeURIComponent(scene.sceneId)}`, { bearer: T.sess.instructorKey });
          recap.push({ scene, agg: agg.status === 200 ? agg.data : null });
        }
        T.recap = recap;
      }
      const sig = JSON.stringify([data.phase, data.sceneId, data.participants, data.progress, data.joinCode, T.agg, Boolean(T.recap)]);
      if (force || sig !== T.sig) { T.sig = sig; if (S.view === "teach") keepFocus(() => renderTeach()); }
    } else if (status === 401 || status === 403 || status === 404) {
      session.removeItem(TEACH_KEY); T.sess = null; T.state = null; T.agg = null; T.recap = null; T.sig = "";
      T.message = "세션을 찾을 수 없어요. 만료됐거나 삭제됐어요.";
      if (S.view === "teach") renderTeach(); return;
    }
    if (T.sess && S.view === "teach" && T.state?.phase !== "closed") schedulePoll(() => teachPoll());
  }

  async function teachCreate() {
    const T = S.teach;
    const signIn = S.server?.instructorSignIn === true; // approved classroom server: Google sign-in cookie, no token
    const tokenInput = $("teach-token");
    T.token = tokenInput?.value.trim() ?? T.token;
    if (!signIn && !T.token) { T.message = "강사 토큰을 입력해 주세요. 서버를 켤 때 터미널에 표시돼요."; renderTeach("teach-token"); announce(T.message); return; }
    if (!T.contentId) { T.message = "콘텐츠를 골라 주세요."; renderTeach(); return; }
    T.busy = true;
    const { status, data } = await api("POST", "/sessions", { body: { contentId: T.contentId }, headers: signIn ? {} : { "X-Spot-Instructor": T.token } });
    T.busy = false;
    if ((status === 200 || status === 201) && data?.sessionId) {
      T.sess = { ...data, contentId: T.contentId }; T.recap = null;
      session.setItem(TEACH_KEY, JSON.stringify(T.sess));
      T.sceneId = scenesForContent(T.contentId)[0]?.sceneId ?? null;
      T.message = ""; T.sig = "";
      announce(`세션을 만들었어요. 참가 코드 ${data.joinCode.split("").join(" ")}`);
      await teachPoll(true);
      focusLater("teach-code");
    } else {
      T.message = signIn && status === 401 ? "허용된 강사 계정으로 로그인한 뒤 다시 눌러 주세요." : status === 401 || status === 403 ? "강사 토큰을 확인해 주세요." : status === 409 ? "이 콘텐츠로는 지금 세션을 만들 수 없어요. (승인 전 콘텐츠)" : status === 0 ? "서버에 연결하지 못했어요." : `세션을 만들지 못했어요. (${status})`;
      renderTeach(); announce(T.message);
    }
  }

  async function teachPhase(phase) {
    const T = S.teach;
    if (!T.sess || T.busy) return;
    const path = `/sessions/${encodeURIComponent(T.sess.sessionId)}`;
    T.busy = true;
    let result;
    if (phase === "closed") result = await api("POST", `${path}/close`, { bearer: T.sess.instructorKey });
    else result = await api("POST", `${path}/phase`, { bearer: T.sess.instructorKey, body: phase === "explore" ? { phase, sceneId: T.sceneId } : { phase } });
    T.busy = false;
    T.message = result.status >= 200 && result.status < 300 ? "" : `단계를 바꾸지 못했어요. (${result.status})`;
    T.sig = "";
    clearTimers();
    await teachPoll(true);
    if (!T.message) announce(`${PHASE_LABEL[phase]} 단계로 바꿨어요.`);
  }

  async function teachDelete() {
    const T = S.teach;
    if (!T.sess) return;
    const { status } = await api("DELETE", `/sessions/${encodeURIComponent(T.sess.sessionId)}`, { bearer: T.sess.instructorKey });
    if (status === 204 || status === 200 || status === 404) {
      session.removeItem(TEACH_KEY); T.sess = null; T.state = null; T.agg = null; T.recap = null; T.confirmDelete = false; T.sig = "";
      T.message = "세션과 응답을 삭제했어요."; clearTimers(); renderTeach("teach-title"); announce(T.message);
    } else { T.message = `삭제하지 못했어요. (${status})`; T.confirmDelete = false; renderTeach(); }
  }

  // Trainees always get the classroom server's own public address (…run.app), even when the instructor
  // opened the console through another link to the same app.
  function joinOrigin() {
    const configured = S.server?.publicOrigin;
    return typeof configured === "string" && /^(https:\/\/[^/]+|http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?)$/.test(configured) ? configured : win.location.origin;
  }

  function recapLine(agg, region) {
    if (!agg || agg.suppressed) return "인원이 적어 숨겼어요";
    const cell = agg.regions?.[region.id];
    if (!cell?.shown) return "응답이 적어 숨겼어요";
    return `실천 ${cell.practice} · 개선 기회 ${cell.opportunity} (모두 ${cell.total})`;
  }

  // Recap table as CSV (UTF-8 with BOM so spreadsheet apps read Korean). Only numbers the projector could show.
  function recapCsv(recap) {
    const rows = [["장면", "영역", "이름", "실천", "개선 기회", "응답 수", "비고"]];
    for (const { scene, agg } of recap) for (const region of scene.regions) {
      const cell = agg && !agg.suppressed ? agg.regions?.[region.id] : null;
      rows.push(cell?.shown ? [scene.title, region.number, region.label, cell.practice, cell.opportunity, cell.total, ""]
        : [scene.title, region.number, region.label, "", "", "", "숨김(인원 적음)"]);
    }
    const esc = value => { const s = String(value); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    return "\ufeff" + rows.map(row => row.map(esc).join(",")).join("\r\n") + "\r\n";
  }

  function recapCard(recap) {
    const download = () => {
      const blob = new win.Blob([recapCsv(recap)], { type: "text/csv;charset=utf-8" });
      const url = win.URL.createObjectURL(blob);
      const a = el("a", { href: url, download: `culture-spot-recap-${new Date().toISOString().slice(0, 10)}.csv` });
      doc.body.append(a); a.click(); a.remove();
      win.setTimeout(() => win.URL.revokeObjectURL(url), 1000);
      announce("수업 정리표를 내려받았어요.");
    };
    return el("div", { class: "card", id: "teach-recap" },
      el("h3", { text: "수업 정리" }),
      el("p", { class: "muted small", text: "익명 집계만 모았어요. 누가 무엇을 골랐는지는 없어요. 적은 인원은 숨겨요." }),
      recap.map(({ scene, agg }) => el("section", { class: "recap-scene", "data-scene": scene.sceneId },
        el("h4", { text: scene.title }),
        el("ul", { class: "progress-list" }, scene.regions.map(region => el("li", { "data-region": region.id },
          el("strong", { text: `${region.number}. ${region.label}` }), ` · ${recapLine(agg, region)}`))))),
      el("button", { type: "button", class: "btn", id: "teach-recap-csv", onclick: download }, "정리표 내려받기 (CSV)"));
  }

  // joinUrl: the address with the code (#join=CODE). The QR is drawn only on an approved classroom server.
  function qrBox(joinUrl, id = "teach-qr") {
    if (S.server?.qrAllowed === true && joinUrl) {
      const code = joinUrl.split("#join=")[1] ?? "";
      const svg = qrSvg(joinUrl, { label: `참가 QR 코드. 카메라로 비추면 참가 코드 ${code} 로 바로 들어가요.` });
      // Pure white with a 4-module quiet zone, nothing drawn over it.
      return el("figure", { class: "qr-slot", id, "data-qr": "drawn" },
        el("img", { class: "qr-img", src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, alt: `참가 QR 코드. 비추면 참가 코드 ${code.split("").join(" ")} 로 바로 들어가요.`, width: 240, height: 240 }),
        el("figcaption", { class: "muted small", text: "휴대폰 카메라로 비춰 주세요" }));
    }
    if (S.server?.qrAllowed === true) {
      return el("div", { class: "qr-placeholder", id, "data-qr": "pending", role: "note" },
        el("p", { class: "qr-placeholder-title", text: "세션을 만들면 QR이 여기에 나와요" }));
    }
    return el("div", { class: "qr-placeholder", id, "data-qr": "placeholder", role: "note" },
      el("p", { class: "qr-placeholder-title", text: "QR은 승인된 운영 환경에서만 표시돼요" }),
      el("p", { class: "muted small", text: "지금은 참가 코드를 크게 보여 주세요." }));
  }

  function renderTeach(focusId) {
    const T = S.teach;
    const view = views.teach;
    if (!S.server) { view.replaceChildren(serverOnly("teach")); return; }
    const phase = T.state?.phase ?? (T.sess ? "lobby" : "none");
    const pose = phase === "reveal" ? "reflecting" : phase === "explore" ? "thinking" : "welcome";
    const head = el("div", { class: "intro" }, dori(pose, "intro-dori"),
      el("div", {}, el("h2", { id: "teach-title", tabindex: "-1", text: "강사 콘솔" }),
        el("p", { class: "facilitation", id: "teach-prompt" }, el("span", { class: "label", text: "진행 안내 " }), FACILITATION[phase] ?? FACILITATION.none)));
    const modeLine = el("p", { class: "muted small", text: `서버 모드: ${S.server.mode}${S.server.approved ? " · 승인" : " · 모의 검증(루프백)"} · 콘텐츠 ${S.server.contentVersion ?? S.content.contentVersion}` });
    const parts = [head, modeLine];

    if (!T.sess) {
      if (!T.contentId) T.contentId = S.catalog.catalog[0]?.contentId ?? null;
      parts.push(el("div", { class: "card" },
        S.server.instructorSignIn === true
          ? el("p", { id: "teach-sign-in" }, el("a", { class: "btn", href: "/teacher/login" }, "강사 계정으로 로그인"), el("span", { class: "muted small", text: " 로그인한 뒤 세션을 만들어요." }))
          : [el("label", { for: "teach-token", class: "field-label", text: "강사 토큰" }),
            el("input", { id: "teach-token", class: "text-input", type: "password", autocomplete: "off", spellcheck: "false", value: T.token, "aria-describedby": "teach-token-help" }),
            el("p", { id: "teach-token-help", class: "muted small", text: "서버를 켤 때 터미널에 표시되는 토큰이에요. 이 탭에서만 쓰고 저장하지 않아요." })],
        el("fieldset", { class: "content-pick" }, el("legend", { text: "콘텐츠" }),
          S.catalog.catalog.map(item => el("label", { class: "radio" },
            el("input", { type: "radio", name: "teach-content", value: item.contentId, checked: item.contentId === T.contentId, onchange: () => { T.contentId = item.contentId; } }),
            el("span", {}, el("strong", { text: item.title }), el("span", { class: "muted small", text: ` · 장면 ${item.sceneIds.length}개 · ${item.activityMinutes?.join("~")}분 · ${item.reviewStatus === "approved" ? "승인" : "검토 전 초안"}` }))))),
        el("button", { type: "button", class: "btn btn-primary", id: "teach-create", "aria-disabled": String(T.busy), onclick: () => { if (!T.busy) teachCreate(); } }, "세션 만들기")),
      el("div", { class: "card" }, el("h3", { text: "참가 방법" }), qrBox()));
    } else {
      const sess = T.sess;
      const base = `${joinOrigin()}${win.location.pathname}`;
      const projectorCombined = `${sess.sessionId}.${sess.projectorKey}`;
      const projectorUrl = `${base}#projector=${projectorCombined}`;
      const scenes = scenesForContent(sess.contentId);
      parts.push(el("div", { class: "teach-grid" },
        el("div", { class: "card join-card" },
          el("p", { class: "label", text: "참가 코드" }),
          el("p", { class: "join-code", id: "teach-code", tabindex: "-1", "aria-label": `참가 코드 ${sess.joinCode.split("").join(" ")}`, text: sess.joinCode }),
          el("p", { class: "muted small join-link" }, "코드가 든 참가 주소: ", el("code", { id: "teach-join-link", text: `${base}#join=${sess.joinCode}` })),
          qrBox(`${base}#join=${sess.joinCode}`),
          el("p", { class: "count", id: "teach-count" }, `참가 ${T.state?.participants ?? 0}명`)),
        el("div", { class: "card" },
          el("h3", { text: "진행 단계" }),
          el("p", { class: "phase-line" }, "현재: ", el("span", { class: "phase-chip", id: "teach-phase", text: PHASE_LABEL[phase] ?? phase })),
          el("div", { class: "field" }, el("p", { class: "label", id: "teach-scene-label", text: "탐색할 장면" }),
            el("div", { class: "scene-picker compact", role: "group", "aria-labelledby": "teach-scene-label" }, scenes.map(scene => el("button", {
              type: "button", class: "scene-pick", "data-scene": scene.sceneId, "aria-pressed": String(scene.sceneId === T.sceneId),
              onclick: () => { T.sceneId = scene.sceneId; renderTeach(); },
            }, scene.title)))),
          el("ol", { class: "phase-steps" },
            [["lobby", "로비"], ["explore", "탐색 시작"], ["reveal", "결과 공개"], ["closed", "종료"]].map(([id, label]) => el("li", {},
              el("button", { type: "button", class: `btn${phase === id ? " is-current" : ""}`, "data-phase": id, "aria-current": phase === id ? "step" : undefined,
                "aria-disabled": String(T.busy || phase === "closed"), onclick: () => { if (!T.busy && phase !== "closed") teachPhase(id); } },
              phase === id ? `● ${label}` : label)))),
          T.confirmDelete
            ? el("div", { class: "restart-confirm", role: "group", "aria-labelledby": "teach-delete-q" },
              el("p", { id: "teach-delete-q", tabindex: "-1", text: "세션과 모든 응답을 지울까요? 되돌릴 수 없어요." }),
              el("div", { class: "row" },
                el("button", { type: "button", class: "btn btn-danger", id: "teach-delete-yes", onclick: () => teachDelete() }, "네, 삭제"),
                el("button", { type: "button", class: "btn", onclick: () => { T.confirmDelete = false; renderTeach("teach-delete"); } }, "아니요")))
            : el("button", { type: "button", class: "btn btn-quiet", id: "teach-delete", onclick: () => { T.confirmDelete = true; renderTeach("teach-delete-q"); } }, "세션 삭제")),
        el("div", { class: "card" },
          el("h3", { text: "프로젝터 화면" }),
          el("p", {}, el("a", { href: projectorUrl, target: "_blank", rel: "noopener", id: "teach-projector-link" }, "프로젝터 화면 열기")),
          el("p", { class: "muted small", text: "링크의 # 뒤가 사라지면 프로젝터 화면에 아래 키를 직접 넣어 주세요." }),
          el("p", { class: "key-text" }, "프로젝터 키: ", el("code", { id: "teach-projector-key", text: projectorCombined })))));
      if (phase === "explore" && T.state?.progress) {
        const scene = findScene(S.content, T.state.sceneId);
        const total = T.state.participants ?? 0;
        if (scene) parts.push(el("div", { class: "card", id: "teach-progress" }, el("h3", { text: "영역별 제출 인원" }),
          el("p", { class: "muted small", text: "누가 무엇을 골랐는지는 보이지 않아요. 제출 속도를 보고 토론을 시작할 때를 정해요." }),
          el("ul", { class: "progress-list" }, scene.regions.map(region => el("li", { "data-region": region.id },
            el("strong", { text: `${region.number}. ${region.label}` }), ` · ${T.state.progress[region.id] ?? 0} / ${total}명 제출`)))));
      }
      if (phase === "closed" && T.recap) parts.push(recapCard(T.recap));
      if (phase === "reveal") {
        const scene = findScene(S.content, T.state?.sceneId ?? T.sceneId);
        if (scene) parts.push(el("div", { class: "card" }, el("h3", { text: "익명 집계 미리보기" }), heatmapBoard(publicScene(scene), T.agg, { prefix: "teach" })));
      }
    }
    if (T.message) parts.push(el("p", { class: "message", role: "alert", text: T.message }));
    view.replaceChildren(...parts);
    if (focusId) focusLater(focusId);
  }

  // =====================================================================
  // #projector — common screen, anonymous aggregate only
  // =====================================================================
  async function projectorPoll(force = false) {
    const R = S.projector;
    if (!R.key || destroyed || R.demo) return;
    if (!R.sessionId) { R.message = "프로젝터 키 형식을 확인해 주세요. 강사 콘솔에 보이는 키 전체를 넣어 주세요."; renderProjector("projector-key"); return; }
    const { status, data } = await api("GET", `/sessions/${encodeURIComponent(R.sessionId)}/state`, { bearer: R.key });
    if (status === 200 && data) {
      R.state = data;
      if (data.phase === "reveal") {
        const agg = await api("GET", `/sessions/${encodeURIComponent(R.sessionId)}/aggregate`, { bearer: R.key });
        R.agg = agg.status === 200 ? agg.data : null;
      } else R.agg = null;
      R.message = "";
    } else if (status === 401 || status === 403 || status === 404) {
      R.message = "프로젝터 키를 확인해 주세요. 세션이 끝났을 수도 있어요.";
      R.state = null;
    } else if (status === 0) R.message = "서버에 연결하지 못했어요.";
    const sig = JSON.stringify([R.state, R.agg, R.message]);
    if (force || sig !== R.sig) { R.sig = sig; if (S.view === "projector") keepFocus(() => renderProjector()); }
    if (R.state && R.state.phase !== "closed" && S.view === "projector") schedulePoll(() => projectorPoll());
  }

  function projectorUseKey(raw) {
    const R = S.projector;
    const parsed = parseProjectorKey(raw);
    if (!parsed) { R.message = "프로젝터 키를 확인해 주세요."; renderProjector("projector-key"); return; }
    R.key = parsed.key; R.sessionId = parsed.sessionId; R.demo = null;
    session.setItem(PROJECTOR_KEY, JSON.stringify(parsed));
    clearTimers();
    projectorPoll(true);
  }

  async function projectorDemo(sceneId) {
    const R = S.projector;
    const fn = await loadAggregate();
    if (!fn) { R.message = "집계 모듈을 불러오지 못했어요."; renderProjector(); return; }
    R.demo = { sceneId: sceneId ?? S.content.scenes[0].sceneId, agg: fn({ participants: S.demo.participants, responses: S.demo.responses }) };
    R.message = "";
    renderProjector("projector-title");
    announce("합성 데모를 보여 줘요.");
  }

  function renderProjector(focusId) {
    const R = S.projector;
    const view = views.projector;
    const parts = [el("h2", { id: "projector-title", tabindex: "-1", class: "projector-title", text: "함께 보는 화면" })];
    if (R.demo) {
      const scene = findScene(S.content, R.demo.sceneId);
      parts.push(
        el("div", { class: "scene-picker compact", role: "group", "aria-label": "합성 데모 장면" }, S.content.scenes.map(item => el("button", {
          type: "button", class: "scene-pick", "data-scene": item.sceneId, "aria-pressed": String(item.sceneId === scene.sceneId),
          onclick: () => { R.demo = { ...R.demo, sceneId: item.sceneId }; renderProjector(); },
        }, item.title))),
        el("div", { class: "projector-stage" }, el("h3", { class: "board-title", text: scene.title }), heatmapBoard(publicScene(scene), R.demo.agg, { synthetic: true, prefix: "projector" })),
        el("p", { class: "muted small", text: S.demo.notice ?? "합성 데모 데이터예요." }),
        el("button", { type: "button", class: "btn btn-quiet", onclick: () => { R.demo = null; renderProjector(); } }, "합성 데모 닫기"));
    } else if (R.key && R.state) {
      const phase = R.state.phase;
      const scene = R.state.sceneId ? findScene(S.content, R.state.sceneId) : null;
      parts.push(el("p", { class: "phase-line" }, el("span", { class: "phase-chip", text: PHASE_LABEL[phase] ?? phase })));
      const joinAddress = `${joinOrigin()}${win.location.pathname}#join`;
      if (phase === "lobby") parts.push(el("div", { class: "projector-join", id: "projector-join" },
        dori("welcome", "big-dori"),
        el("div", {}, el("p", { class: "label", text: "참가 코드" }),
          el("p", { class: "join-code", id: "projector-code", "aria-label": R.state.joinCode ? `참가 코드 ${R.state.joinCode.split("").join(" ")}` : undefined, text: R.state.joinCode ?? "" }),
          el("p", { class: "muted", text: `휴대폰에서 ${joinAddress} 를 열고 코드를 넣어 주세요.` }),
          el("p", { class: "count", text: `참가 ${R.state.participants ?? 0}명` })),
        qrBox(R.state.joinCode ? `${joinAddress}=${R.state.joinCode}` : null, "projector-qr")));
      else if (phase === "explore" && scene) parts.push(el("div", { class: "projector-stage" }, el("h3", { class: "board-title", text: scene.title }),
        el("div", { class: "scene-figure" }, el("img", { class: "scene-art", src: new URL(scene.art, doc.baseURI).href, alt: scene.artAlt, width: 1200, height: 800 }),
          el("div", { class: "hotspots", "aria-hidden": "true" }, publicScene(scene).regions.map(region => el("span", { class: "hotspot static", style: { left: pct(region.shape.x), top: pct(region.shape.y), width: pct(region.shape.w), height: pct(region.shape.h) } }, el("span", { class: "hotspot-badge" }, el("span", { class: "hotspot-num", text: String(region.number) })))))),
        el("p", { class: "facilitation", text: FACILITATION.explore }),
        R.state.joinCode ? el("p", { class: "join-strip", id: "projector-join-strip" }, "늦게 왔나요? 참가 코드 ", el("strong", { text: R.state.joinCode })) : null));
      else if (phase === "reveal" && scene) parts.push(el("div", { class: "projector-stage" }, el("h3", { class: "board-title", text: scene.title }), heatmapBoard(publicScene(scene), R.agg, { prefix: "projector" }), el("p", { class: "facilitation", text: FACILITATION.reveal })));
      else if (phase === "closed") parts.push(el("div", { class: "projector-wait" }, dori("welcome", "big-dori"), el("p", { text: "세션이 끝났어요. 함께해 주셔서 고마워요." })));
      parts.push(el("button", { type: "button", class: "btn btn-quiet", onclick: () => { session.removeItem(PROJECTOR_KEY); R.key = ""; R.state = null; R.agg = null; clearTimers(); renderProjector("projector-key"); } }, "다른 키 입력"));
    } else {
      const input = el("input", { id: "projector-key", class: "text-input", autocomplete: "off", spellcheck: "false", value: R.key ?? "" });
      parts.push(el("div", { class: "card" },
        S.server ? el("form", { class: "key-form", onsubmit: event => { event.preventDefault(); projectorUseKey(input.value); } },
          el("label", { for: "projector-key", class: "field-label", text: "프로젝터 키" }), input,
          el("p", { class: "muted small", text: "강사 콘솔에 보이는 프로젝터 키를 넣어 주세요. 개인 응답은 보이지 않고 익명 집계만 보여요." }),
          el("button", { type: "submit", class: "btn btn-primary" }, "연결하기"))
          : el("p", { text: "로컬 서버에 연결되지 않았어요. 실제 세션은 로컬 서버에서만 볼 수 있어요." }),
        el("button", { type: "button", class: "btn", id: "projector-demo", onclick: () => projectorDemo() }, "합성 데모 보기")));
    }
    if (R.message) parts.push(el("p", { class: "message", role: "alert", text: R.message }));
    view.replaceChildren(...parts);
    if (focusId) focusLater(focusId);
  }

  // The projector key shown to instructors is "<sessionId>.<projectorKey>" (base64url parts, so "." is a safe separator).
  // It also accepts a whole projector link.
  function parseProjectorKey(raw = "") {
    let value = String(raw).trim();
    const at = value.indexOf("#projector=");
    if (at >= 0) value = value.slice(at + "#projector=".length);
    else if (value.startsWith("projector=")) value = value.slice("projector=".length);
    try { value = decodeURIComponent(value); } catch { /* keep */ }
    const match = /^([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9_-]{16,64})$/.exec(value);
    if (!match) return null;
    return { sessionId: match[1], key: match[2] };
  }

  // =====================================================================
  // routing
  // =====================================================================
  function route() {
    const hash = win.location.hash || "#play";
    const name = hash.slice(1).split("=")[0];
    if (!Object.hasOwn(views, name)) { if (!S.view) show("play"); return; }
    if (name === "join" && hash.includes("=")) {
      const code = normalizeCode(decodeURIComponent(hash.split("=")[1] ?? ""));
      if (code.length === JOIN_CODE_LENGTH && !S.join.auth) S.join.prefill = code;
    }
    if (name === "projector" && hash.includes("=")) {
      const parsed = parseProjectorKey(hash);
      if (parsed) { S.projector.key = parsed.key; S.projector.sessionId = parsed.sessionId; session.setItem(PROJECTOR_KEY, JSON.stringify(parsed)); }
    }
    show(name);
  }

  function show(name) {
    clearTimers();
    S.view = name;
    for (const [key, node] of Object.entries(views)) node.hidden = key !== name;
    for (const link of doc.querySelectorAll("[data-nav]")) {
      if (link.dataset.nav === name) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    }
    html.dataset.view = name;
    if (name === "play") renderPlay();
    if (name === "join") {
      renderJoin();
      if (S.server && S.join.auth) joinPoll(true);
      else if (S.server && S.join.prefill) { const code = S.join.prefill; S.join.prefill = null; joinSubmitCode(code); } // link with code: one tap to join
    }
    if (name === "teach") { renderTeach(); if (S.server && S.teach.sess) teachPoll(true); }
    if (name === "projector") { renderProjector(); if (S.server && S.projector.key && !S.projector.demo) projectorPoll(true); }
  }

  // ---------- boot ----------
  try {
    const [content, framework, catalog, demo] = await Promise.all(["scenes.json", "framework.json", "catalog.json", "demo.json"].map(file => getJSON(new URL(file, contentBase).href)));
    Object.assign(S, { content, framework, catalog, demo, attrs: attributeIndex(framework) });
  } catch (error) {
    const loading = $("spot-loading");
    if (loading) { loading.textContent = "장면을 불러오지 못했어요. 새로고침해 주세요."; loading.setAttribute("role", "alert"); }
    return { state: S, error, destroy() { destroyed = true; } };
  }
  S.play.progress = loadProgress(storage, S.content, S.catalog) ?? createProgress(S.content.contentVersion);
  S.play.setId = S.play.progress.lastSet ?? S.catalog?.catalog?.[0]?.contentId ?? null;
  S.play.sceneId = S.play.progress.lastScene ?? null; // renderPlay keeps it only if it is in the open set

  const notice = $("spot-notice");
  if (notice && needsNotice()) { notice.textContent = `가상 교육용 초안 · 검토 전 — ${S.content.notice}`; notice.hidden = false; }
  $("spot-loading")?.remove();

  await detectServer();
  if (S.server) {
    const savedTeach = teachSaved();
    if (savedTeach?.sessionId && savedTeach?.instructorKey) { S.teach.sess = savedTeach; S.teach.contentId = savedTeach.contentId; }
    let savedJoin = null;
    try { savedJoin = JSON.parse(session.getItem(PARTICIPANT_KEY) ?? "null"); } catch { savedJoin = null; }
    if (savedJoin?.participantToken) S.join.auth = savedJoin;
    let savedProjector = null;
    try { savedProjector = JSON.parse(session.getItem(PROJECTOR_KEY) ?? "null"); } catch { savedProjector = null; }
    if (savedProjector?.key) { S.projector.key = savedProjector.key; S.projector.sessionId = savedProjector.sessionId; }
  }
  const onHash = () => route();
  win.addEventListener("hashchange", onHash);
  // Back online, or the phone screen turned on again: ask the server straight away instead of waiting.
  const onOnline = () => pollNow();
  const onVisible = () => { if (doc.visibilityState === "visible") pollNow(); };
  win.addEventListener("online", onOnline);
  doc.addEventListener("visibilitychange", onVisible);
  route();

  return {
    state: S,
    rerender: () => show(S.view),
    destroy() {
      destroyed = true; clearTimers();
      win.removeEventListener("hashchange", onHash); win.removeEventListener("online", onOnline); doc.removeEventListener("visibilitychange", onVisible);
    },
  };
}

function safeStorage(get) {
  try { const s = get(); if (s) return s; } catch { /* blocked */ }
  const map = new Map();
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) };
}

if (typeof window !== "undefined" && window.document && !window.__SPOT_MANUAL_MOUNT__) {
  mount().catch(error => { console.error(error); });
}
