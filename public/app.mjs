import { scenes, sampleSize } from "./scenes.mjs";
import { hitSpot, loadProgress, percent, saveProgress } from "./engine.mjs";

const get = id => document.getElementById(id);
const storage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};
const progress = loadProgress(storage, scenes);
const practiceAnswers = new Map();
const maxTotal = scenes.reduce((sum, scene) => sum + scene.spots.length, 0);
let scene = scenes[0];
let mode = "explore";
let showHints = false;
let selected = null;

function make(tag, className, label) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (label !== undefined) element.textContent = label;
  return element;
}

function action(label, className, onClick, focusKey) {
  const element = make("button", className, label);
  element.type = "button";
  if (focusKey) element.dataset.focus = focusKey;
  element.addEventListener("click", onClick);
  return element;
}

function announce(message) {
  get("announce").textContent = message;
}

function setMode(next) {
  mode = next;
  selected = null;
  render();
  if (next === "heatmap") announce(`가상 참가자 ${sampleSize}명의 예시 선택 비율입니다.`);
}

function choose(spot) {
  selected = spot;
  if (mode === "explore") {
    const found = progress[scene.id];
    if (!found.includes(spot.id)) {
      found.push(spot.id);
      saveProgress(storage, progress);
    }
    const completed = found.length === scene.spots.length ? " 장면 탐색을 완료했습니다." : "";
    announce(`${spot.title}. ${spot.observation} ${found.length}개 발견.${completed}`);
  } else {
    announce(`${spot.title}. ${spot.count}명, ${percent(spot.count, sampleSize)}퍼센트.`);
  }
  render();
}

function renderSceneButtons() {
  get("scene-list").replaceChildren(...scenes.map((item, index) => {
    const button = action("", "scene", () => {
      scene = item;
      if (location.hash.startsWith("#play-")) {
        history.replaceState(null, "", `#play-${scene.id}`);
        get("direct-scene-title").textContent = scene.title;
      }
      selected = null;
      render();
      announce(`${item.title} 장면을 열었습니다.`);
    }, `scene-${item.id}`);
    button.setAttribute("aria-pressed", String(item === scene));
    const thumbnail = make("img");
    thumbnail.src = item.image;
    thumbnail.alt = "";
    const label = make("span");
    label.append(make("small", "", `장면 ${String(index + 1).padStart(2, "0")}`), make("strong", "", item.title));
    const count = progress[item.id].length;
    const amount = make("span", "scene-progress", `${count}/${item.spots.length}`);
    amount.setAttribute("aria-label", `${item.spots.length}개 중 ${count}개 발견`);
    button.append(thumbnail, label, amount);
    return button;
  }));
}

function makeHeatBlob(spot, ratio) {
  const blob = make("div", "blob");
  blob.style.insetInlineStart = `${spot.x}%`;
  blob.style.top = `${spot.y}%`;
  blob.style.setProperty("--spot-color", ratio >= 75 ? "#ff754eea" : ratio >= 40 ? "#f8c854dd" : "#46b7e5d9");
  return blob;
}

function renderBoard(found) {
  const image = get("scene-image");
  if (image.getAttribute("src") !== scene.image) {
    image.alt = scene.alt;
    image.src = scene.image;
  }
  const isHeat = mode === "heatmap";
  get("board").className = `board is-${mode}`;
  get("hint").hidden = isHeat;
  get("hint").textContent = showHints ? "단서 숨기기" : "단서 보기";
  get("hint").setAttribute("aria-pressed", String(showHints));
  get("explore").setAttribute("aria-pressed", String(!isHeat));
  get("heatmap").setAttribute("aria-pressed", String(isHeat));
  get("clues").hidden = isHeat || !showHints;

  const pins = [];
  const blobs = [];
  const entries = [];
  scene.spots.forEach((spot, index) => {
    const known = found.includes(spot.id);
    const number = index + 1;
    const region = `단서 ${number} · ${spot.cue}`;
    const ratio = percent(spot.count, sampleSize);
    if (isHeat) blobs.push(makeHeatBlob(spot, ratio));
    if (isHeat || showHints || known) {
      const pin = action(isHeat ? `${ratio}%` : known ? "✓" : number,
        known && !isHeat ? "pin found" : "pin", () => choose(spot), `pin-${spot.id}`);
      pin.style.left = `${spot.x}%`;
      pin.style.top = `${spot.y}%`;
      pin.setAttribute("aria-label", isHeat ? `${spot.title} ${ratio}퍼센트` : known ? `발견한 단서 · ${spot.title}` : region);
      pin.setAttribute("aria-pressed", String(selected === spot));
      pins.push(pin);
    }
    if (showHints && !isHeat) {
      const entry = action(known ? `✓ ${spot.title}` : region, "quiet", () => choose(spot), `clue-${spot.id}`);
      entries.push(entry);
    }
  });
  get("overlay").replaceChildren(...blobs, ...pins);
  get("clues").replaceChildren(...entries);
  const caption = get("board-caption");
  if (isHeat) {
    const legend = make("span", "legend");
    legend.setAttribute("aria-hidden", "true");
    caption.replaceChildren(make("span", "tag", "가상 응답"), make("span", "", "낮음"), legend,
      make("span", "", "높음"), make("span", "", "낮음 <40% · 중간 40–74% · 높음 ≥75%"));
  } else {
    caption.textContent = `${scene.brief} · 단서 ${scene.spots.length}개`;
  }
}

function renderLesson(spot) {
  const lesson = spot.lesson;
  const block = make("section", "lesson");
  block.setAttribute("aria-label", "원자력안전문화 심화 학습");
  block.append(make("h4", "", "추가로 확인할 점"), make("p", "", lesson.check),
    make("p", "lesson-concept", `원자력안전문화 공통언어 · ${lesson.concept}`));

  const practice = make("details", "practice");
  practice.open = practiceAnswers.has(spot.id);
  const choices = make("div", "practice-choices");
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", "판단 연습 선택지");
  const feedback = make("div", "practice-feedback");
  const buttons = lesson.choices.map(([label], index) => action(label, "quiet", () => {
    practiceAnswers.set(spot.id, index);
    updateFeedback();
    announce(Array.from(feedback.children, item => item.textContent).join("\n"));
  }));
  function updateFeedback() {
    const answer = practiceAnswers.get(spot.id);
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === answer)));
    feedback.hidden = answer === undefined;
    if (feedback.hidden) return;

    const preferred = answer === lesson.preferred;
    feedback.replaceChildren(
      make("strong", "", preferred ? "상황에 맞는 대응입니다" : "이 선택에서 더 확인할 점"),
      make("p", "", lesson.choices[answer][1]),
    );
    if (!preferred) {
      const [alternative, reason] = lesson.choices[lesson.preferred];
      feedback.append(make("strong", "", "더 적절한 대응"), make("p", "", `${alternative} ${reason}`));
    }
    feedback.append(make("strong", "", "함께 토론하기"), make("p", "", lesson.discussion));
  }
  choices.append(...buttons);
  updateFeedback();
  practice.append(make("summary", "", "판단 연습"), make("p", "", lesson.situation), choices, feedback);
  block.append(practice);
  return block;
}

function showNotes(found) {
  const isHeat = mode === "heatmap";
  get("notebook-title").textContent = isHeat ? "가상 응답 분포" : "관찰 노트";
  get("scene-count").textContent = isHeat ? `가상 ${sampleSize}명` : `${found.length} / ${scene.spots.length} 발견`;
  const body = get("notebook-body");
  const actions = get("notebook-actions");
  body.replaceChildren();
  actions.replaceChildren();
  if (selected) {
    body.append(make("span", "tag", selected.topic), make("h3", "", selected.title),
      make("p", "", selected.observation));
    const detail = make("div", "topic");
    if (isHeat) {
      detail.append(make("strong", "", `가상 ${sampleSize}명 중 ${selected.count}명 선택 · ${percent(selected.count, sampleSize)}%`));
    }
    detail.append(make("p", "", selected.question));
    body.append(detail);
    if (!isHeat) body.append(renderLesson(selected));
  } else {
    const empty = make("div", "empty");
    empty.append(make("p", "", isHeat
      ? "가상 참가자가 어떤 단서를 더 자주 찾았는지 비교하세요. 한 사람이 여러 단서를 선택할 수 있습니다."
      : "그림에서 인물이나 사물을 누르면 관찰한 행동과 토론 질문이 여기에 표시됩니다."));
    body.append(empty);
  }

  const available = isHeat
    ? [...scene.spots].sort((a, b) => b.count - a.count)
    : found.map(id => scene.spots.find(spot => spot.id === id));
  if (available.length) {
    const list = make("ul", "entry-list");
    for (const spot of available) {
      const item = make("li");
      const button = action("", "", () => choose(spot), `note-${spot.id}`);
      button.append(make("span", "", spot.title), make("b", "", isHeat ? `${percent(spot.count, sampleSize)}%` : "✓"));
      button.setAttribute("aria-pressed", String(selected === spot));
      item.append(button);
      list.append(item);
    }
    body.append(list);
  }
  if (!isHeat && found.length === scene.spots.length) {
    const next = action("가상 히트맵 보기", "primary", () => {
      setMode("heatmap");
      get("heatmap").focus();
    });
    actions.append(next);
  }
  if (!isHeat && found.length) {
    actions.append(action("이 장면 다시 탐색", "quiet", () => {
      get("reset-dialog").returnValue = "";
      get("reset-dialog").showModal();
    }, "reset"));
  }
}

function render() {
  const focusKey = document.activeElement?.dataset.focus;
  const found = progress[scene.id];
  const total = Object.values(progress).reduce((sum, ids) => sum + ids.length, 0);
  get("total-count").textContent = `${total} / ${maxTotal}`;
  get("total-progress").max = maxTotal;
  get("total-progress").value = total;
  renderSceneButtons();
  renderBoard(found);
  showNotes(found);
  if (focusKey) document.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
}

get("board").addEventListener("click", event => {
  if (mode !== "explore" || event.target.closest("button")) return;
  const box = get("scene-image").getBoundingClientRect();
  if (!box.width || !box.height) return;
  const spot = hitSpot(scene.spots, (event.clientX - box.left) * 100 / box.width,
    (event.clientY - box.top) * 100 / box.height);
  if (spot) {
    choose(spot);
  } else {
    const message = "이 위치에는 단서가 없습니다. 인물의 손짓이나 들고 있는 물건을 살펴보세요.";
    get("board-caption").textContent = message;
    announce(message);
  }
});
get("explore").addEventListener("click", () => setMode("explore"));
get("heatmap").addEventListener("click", () => setMode("heatmap"));
get("hint").addEventListener("click", () => {
  showHints = !showHints;
  render();
  announce(showHints ? "번호가 붙은 단서 목록을 열었습니다." : "단서 목록을 닫았습니다.");
});
get("clues").addEventListener("keydown", event => {
  const direction = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1
    : ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 0;
  if (!direction) return;
  const buttons = Array.from(get("clues").querySelectorAll("button"));
  const active = buttons.indexOf(document.activeElement);
  if (active < 0) return;
  event.preventDefault();
  buttons[(active + direction + buttons.length) % buttons.length].focus();
});
get("help").addEventListener("click", () => get("help-dialog").showModal());
get("reset-dialog").addEventListener("close", () => {
  if (get("reset-dialog").returnValue !== "reset") return;
  progress[scene.id] = [];
  for (const spot of scene.spots) practiceAnswers.delete(spot.id);
  saveProgress(storage, progress);
  selected = null;
  render();
  get("explore").focus();
  announce("현재 장면의 진행을 초기화했습니다.");
});

function classroomMap(item) {
  const map = make("div", "board is-heatmap classroom-map");
  const image = make("img");
  image.src = item.image;
  image.alt = item.alt;
  image.width = 1536;
  image.height = 1024;
  image.loading = "lazy";
  const overlay = make("div", "overlay");
  overlay.setAttribute("aria-hidden", "true");
  const positions = item.spots.map((spot, index) => {
    const ratio = percent(spot.count, sampleSize);
    const pin = make("span", "pin", `${index + 1} · ${ratio}%`);
    pin.style.left = `${spot.x}%`;
    pin.style.top = `${spot.y}%`;
    return [makeHeatBlob(spot, ratio), pin];
  });
  overlay.append(...positions.map(([blob]) => blob), ...positions.map(([, pin]) => pin));
  map.append(image, overlay);
  return map;
}

function classroomScene(item, index) {
  const section = make("section", "classroom-scene");
  section.id = `classroom-${item.id}`;
  section.tabIndex = -1;
  const title = make("h2", "", item.title);
  title.id = `${section.id}-title`;
  section.setAttribute("aria-labelledby", title.id);
  const head = make("header", "classroom-scene-head");
  head.append(make("span", "tag", `장면 ${String(index + 1).padStart(2, "0")}`), title, make("p", "", item.brief));
  const list = make("ol", "classroom-clues");
  for (const [position, spot] of item.spots.entries()) {
    const entry = make("li", "classroom-clue");
    const label = make("div", "classroom-clue-label");
    label.append(make("span", "classroom-number", String(position + 1)), make("h3", "", spot.title),
      make("span", "classroom-rate", `가상 ${spot.count}/${sampleSize}명 · ${percent(spot.count, sampleSize)}%`));
    const question = make("p", "classroom-question");
    question.append(make("strong", "", "함께 토론하기"), document.createTextNode(spot.lesson.discussion));
    entry.append(label, make("p", "", spot.observation), question);
    list.append(entry);
  }
  const content = make("div", "classroom-content");
  content.append(classroomMap(item), list);
  section.append(head, content);
  return section;
}

function renderStudentStart() {
  const nav = get("student-scenes");
  if (nav.hasChildNodes()) return;
  for (const item of scenes) {
    const link = make("a", "student-scene route-link");
    link.href = `#play-${item.id}`;
    const photo = make("img");
    photo.src = item.image;
    photo.alt = "";
    photo.width = 1536;
    photo.height = 1024;
    const label = make("span");
    label.append(make("strong", "", item.title), make("small", "", `단서 ${item.spots.length}개`));
    link.append(photo, label);
    nav.append(link);
  }
}

function showRoute(focus = false) {
  const hash = location.hash;
  const classroomSceneId = scenes.find(item => hash === `#classroom-${item.id}`)?.id;
  const directScene = scenes.find(item => hash === `#play-${item.id}`);
  const isClassroom = hash === "#classroom" || Boolean(classroomSceneId);
  const isStudent = hash === "#student";
  const classroom = get("classroom");
  const main = get("main");
  const workspace = get("scene-workspace");
  main.hidden = isClassroom || isStudent;
  classroom.hidden = !isClassroom;
  get("student").hidden = !isStudent;
  get("help").hidden = main.hidden;
  get("open-classroom").hidden = isClassroom;
  get("direct-scene").hidden = !directScene;
  const skip = get("skip-link");
  skip.href = isClassroom ? "#classroom" : isStudent ? "#student" : directScene ? hash : "#main";
  skip.textContent = isClassroom ? "교실 공유 내용으로 건너뛰기"
    : isStudent ? "학생용 시작 화면으로 건너뛰기" : "게임으로 건너뛰기";
  if (isStudent) renderStudentStart();
  if (isClassroom && !get("classroom-scenes").hasChildNodes()) {
    get("classroom-scenes").append(...scenes.map(classroomScene));
    for (const item of scenes) {
      const link = make("a", "quiet route-link", item.title);
      link.href = `#classroom-${item.id}`;
      get("classroom-nav").append(link);
      const option = make("option", "", item.title);
      option.value = `#play-${item.id}`;
      get("classroom-share-target").append(option);
    }
  }
  if (directScene) {
    scene = directScene;
    mode = "explore";
    selected = null;
    get("direct-scene-title").textContent = scene.title;
  }
  if (!main.hidden && (directScene || !get("scene-image").hasAttribute("src"))) render();
  const target = classroomSceneId ? get(`classroom-${classroomSceneId}`)
    : isClassroom ? classroom : isStudent ? get("student") : directScene ? workspace : main;
  if (classroomSceneId || directScene) target.scrollIntoView();
  if (focus) target.focus({ preventScroll: Boolean(classroomSceneId || directScene) });
}

get("skip-link").addEventListener("click", event => {
  event.preventDefault();
  const hash = location.hash;
  const target = hash.startsWith("#play-") ? get("scene-workspace") : get(event.currentTarget.hash.slice(1));
  target.focus();
  target.scrollIntoView();
});

get("copy-classroom").addEventListener("click", async () => {
  const url = new URL(location.pathname, location.origin);
  url.hash = get("classroom-share-target").value;
  const status = get("classroom-copy-status");
  const address = get("classroom-share-address");
  try {
    await navigator.clipboard.writeText(url.href);
    address.hidden = true;
    status.textContent = "교실 공유 링크를 복사했습니다.";
  } catch {
    address.value = url.href;
    address.hidden = false;
    status.textContent = "주소를 길게 누르거나 선택해 복사하세요.";
    address.focus();
    address.select();
  }
});

const qrDialog = get("classroom-qr");
const qrImage = get("classroom-qr-image");
const defaultQr = qrImage.getAttribute("src");
const qrAssets = new Map(Array.from(get("share-qr-assets").content.querySelectorAll("img"), image =>
  [image.dataset.target, image.getAttribute("src")]
));
const printQr = get("print-classroom-qr");

get("classroom-share-target").addEventListener("change", () => {
  get("classroom-copy-status").textContent = "";
  get("classroom-share-address").hidden = true;
});

qrImage.addEventListener("load", () => { printQr.disabled = false; });
get("open-classroom-qr").addEventListener("click", () => {
  const picker = get("classroom-share-target");
  const hash = picker.value;
  const label = picker.selectedOptions[0].textContent;
  const picture = qrAssets.get(hash) ?? defaultQr;
  const address = get("qr-address");
  const url = new URL(hash, "https://culture-spot.ai.studio/");
  get("classroom-qr-title").textContent = hash === "#classroom" ? "CULTURE SPOT 교실 공유" : label;
  qrImage.alt = `${label}(으)로 연결되는 QR 코드`;
  address.href = url.href;
  address.textContent = url.href;
  if (qrImage.getAttribute("src") !== picture) qrImage.src = picture;
  printQr.disabled = !(qrImage.complete && qrImage.naturalWidth);
  qrDialog.showModal();
});
printQr.addEventListener("click", () => window.print());

window.addEventListener("hashchange", () => showRoute(true));
showRoute();
