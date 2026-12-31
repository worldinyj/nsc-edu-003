import { scenes, sampleSize } from "./scenes.mjs";
import { hitSpot, loadProgress, loadStudy, percent, saveProgress, saveStudy } from "./engine.mjs";
import { classroomOrigin, courseContents, followUpCases, lessonFormats, contentEdition, referenceSources, normalizeGroupCounts, readRoleRoute, roleRoute, sceneAssessments } from "./course.mjs";

import { mountSessions, isSessionJoinRoute } from "./sessions.mjs";

const get = id => document.getElementById(id);
let sessionScope = "";
const scopedKey = key => sessionScope ? `${key}.class.${sessionScope}` : key;
const storage = {
  getItem: key => window.localStorage.getItem(scopedKey(key)),
  setItem: (key, value) => window.localStorage.setItem(scopedKey(key), value),
};
let progress = loadProgress(storage, scenes);
let study = loadStudy(storage, scenes);
study.lastScene ??= scenes.findLast(item => progress[item.id].length)?.id ?? null;
const mobileImage = matchMedia("(max-width: 760px)");
let imageTimer;
let imageState = "idle";
const maxTotal = scenes.reduce((sum, scene) => sum + scene.spots.length, 0);
let scene = scenes.find(item => item.id === study.lastScene) ?? scenes[0];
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

function guideImage(pose, size) {
  const picture = make("img", "guide-illustration");
  picture.src = `./assets/guide/${pose}.webp`;
  picture.alt = "";
  picture.width = size;
  picture.height = size;
  picture.loading = "lazy";
  picture.decoding = "async";
  return picture;
}

function editionLabel() {
  const label = make("p", "content-edition", `콘텐츠 판본 ${contentEdition}`);
  label.dataset.contentEdition = contentEdition;
  return label;
}

function sceneProvenance(item) {
  const course = courseContents[item.id];
  const disclosure = make("details", "scene-provenance");
  const list = make("ul");
  for (const key of course.references) {
    const source = referenceSources[key];
    const link = make("a", "", source.title);
    link.href = source.url;
    const entry = make("li");
    entry.append(link);
    list.append(entry);
  }
  disclosure.append(make("summary", "", "장면 출처와 적용 범위"),
    make("p", "", `사례·문항·해설 · ${course.source}. 장면 이미지는 ImageGen으로 제작한 가상 교육 삽화입니다.`),
    make("p", "", "아래 문서는 공통언어 연결에 사용했습니다. 그림에서 확인한 행동과 교육용 가정을 구분해 보세요."), list);
  return disclosure;
}

function announce(message) {
  get("announce").textContent = message;
}

function reportStorage(saved) {
  if (!saved) get("storage-status").hidden = false;
}

function selectScene(item, guide = false) {
  scene = item;
  const direct = get("direct-scene");
  if (!direct.hidden) {
    history.replaceState(null, "", `#play-${scene.id}`);
    get("direct-scene-title").textContent = scene.title;
  }
  study.lastScene = item.id;
  reportStorage(saveStudy(storage, study));
  if (guide) {
    mode = "explore";
    showHints = true;
  }
  selected = null;
  render();
  onlineClassroom.renderStudent(item.id);
  announce(`${item.title} 장면을 열었습니다.`);
}

function startLearning(item) {
  selectScene(item, true);
  get("clues").querySelector("button")?.focus();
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
      reportStorage(saveProgress(storage, progress));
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
    const button = action("", "scene", () => selectScene(item), `scene-${item.id}`);
    button.setAttribute("aria-pressed", String(item === scene));
    const thumbnail = make("img");
    thumbnail.dataset.src = item.image.replace("./assets/", "./assets/thumbs/");
    if (imageState !== "loading") thumbnail.src = thumbnail.dataset.src;
    thumbnail.alt = "";
    thumbnail.width = 160;
    thumbnail.height = 107;
    thumbnail.loading = "lazy";
    thumbnail.decoding = "async";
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
  const address = mobileImage.matches ? scene.image.replace("/assets/", "/assets/mobile/") : scene.image;
  if (get("scene-image").dataset.source !== address) loadSceneImage(address);
  const isHeat = mode === "heatmap";
  get("board").className = `board is-${mode}`;
  get("hint").hidden = isHeat;
  get("hint").textContent = showHints ? "단서 숨기기" : "단서 보기";
  get("hint").setAttribute("aria-expanded", String(showHints));
  get("explore").setAttribute("aria-pressed", String(!isHeat));
  get("heatmap").setAttribute("aria-pressed", String(isHeat));
  get("clue-panel").hidden = isHeat || !showHints;
  get("read-note").hidden = !selected;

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
      const entry = make("li");
      const button = action(known ? `단서 ${number} · ${spot.title} · 발견` : region,
        "quiet", () => choose(spot), `clue-${spot.id}`);
      button.setAttribute("aria-pressed", String(selected === spot));
      entry.append(button);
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
  practice.open = Object.hasOwn(study.answers, spot.id);
  const choices = make("div", "practice-choices");
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", "판단 연습 선택지");
  const feedback = make("div", "practice-feedback");
  const buttons = lesson.choices.map(([label], index) => action(label, "quiet", () => {
    study.answers[spot.id] = index;
    reportStorage(saveStudy(storage, study));
    updateFeedback();
    announce(Array.from(feedback.children, item => item.textContent).join("\n"));
  }));
  function updateFeedback() {
    const answer = study.answers[spot.id];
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
  const review = action("", "quiet review-toggle", () => {
    study.review = study.review.includes(spot.id)
      ? study.review.filter(id => id !== spot.id) : [...study.review, spot.id];
    reportStorage(saveStudy(storage, study));
    updateReviewButton();
    renderReview();
    announce(review.textContent);
  });
  function updateReviewButton() {
    const saved = study.review.includes(spot.id);
    review.textContent = saved ? "복습 목록에서 빼기" : "복습 목록에 담기";
    review.setAttribute("aria-pressed", String(saved));
  }
  updateReviewButton();
  block.append(practice, review);
  return block;
}

function renderReview() {
  const panel = get("review-list");
  const list = make("ul", "entry-list");
  for (const item of scenes) {
    for (const spot of item.spots.filter(({ id }) => study.review.includes(id))) {
      const entry = make("li");
      entry.append(action(`${item.title} · ${spot.title}`, "quiet", () => {
        selectScene(item, true);
        choose(spot);
        get("notebook-title").focus();
      }));
      list.append(entry);
    }
  }
  const remaining = scenes.find(item => progress[item.id].length < item.spots.length);
  const intro = make("p", "", list.childElementCount ? `저장한 단서 ${list.childElementCount}개` : "관찰 노트에서 다시 볼 단서를 저장할 수 있습니다.");
  panel.replaceChildren(intro, list);
  if (remaining) panel.append(action(`미발견 단서 찾기 · ${remaining.title}`, "quiet", () => startLearning(remaining)));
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
      make("p", "", `관찰한 사실 · ${selected.observation}`),
      make("p", "learning-point", `학습 포인트 · ${selected.learningPoint}`));
    const detail = make("div", "topic");
    if (isHeat) {
      detail.append(make("strong", "", `가상 ${sampleSize}명 중 ${selected.count}명 선택 · ${percent(selected.count, sampleSize)}%`));
    }
    detail.append(make("p", "", selected.question));
    body.append(detail);
    if (!isHeat) body.append(renderLesson(selected));
  } else {
    const empty = make("div", "empty");
    if (!isHeat) {
      empty.classList.add("observe-guide");
      empty.append(guideImage("observe", 144));
    }
    empty.append(make("p", "", isHeat
      ? "가상 참가자가 어떤 단서를 더 자주 찾았는지 비교하세요. 한 사람이 여러 단서를 선택할 수 있습니다."
      : "그림이나 단서 목록에서 단서를 고르면 관찰한 행동과 토론 질문이 여기에 표시됩니다."));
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

function renderFollowUp(item, student = false) {
  const practice = followUpCases[item.id];
  const section = make("section", "case-exercise");
  section.append(make("h3", "", practice.title), make("p", "", practice.situation));
  const roles = make("ol", "case-roles");
  for (const [index, [role, task]] of practice.turns.entries()) {
    const turn = make("li");
    turn.append(make("strong", "", role), make("p", "", task));
    if (student) {
      const link = make("a", "quiet route-link", `${role} 역할로 시작`);
      link.href = roleRoute(item.id, index);
      turn.append(link);
    }
    roles.append(turn);
  }
  const feedback = make("details", "case-feedback");
  const criteria = make("ul", "case-criteria");
  criteria.append(...practice.criteria.map(text => make("li", "", text)));
  feedback.append(make("summary", "", "응답 예시와 확인 기준"), make("p", "", practice.example), criteria);
  section.append(roles, feedback);
  return section;
}

const assessmentDrafts = new Map();
const responseLimit = 500;

function getAssessmentDraft(item, length) {
  if (!assessmentDrafts.has(item.id)) {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(`nsc-edu-003.assessment.v1.${item.id}`));
    } catch {}
    const answers = Array.from({ length }, (_, index) => {
      const answer = saved?.answers?.[index];
      return typeof answer === "string" ? answer.slice(0, responseLimit) : "";
    });
    assessmentDrafts.set(item.id, { answers, submitted: saved?.submitted === true && answers.every(answer => answer.trim()) });
  }
  return assessmentDrafts.get(item.id);
}

function assessmentForm(item, criteria, example) {
  const form = make("form", "assessment-form");
  form.noValidate = true;
  const draft = getAssessmentDraft(item, criteria.length);
  const list = make("ol", "assessment-criteria");
  const status = make("p", "assessment-status");
  status.setAttribute("role", "status");
  const feedback = make("section", "case-feedback assessment-feedback");
  feedback.setAttribute("aria-labelledby", "assessment-feedback-title");
  const feedbackTitle = make("h3", "", "내 답변과 채점 기준 비교");
  feedbackTitle.id = "assessment-feedback-title";
  feedbackTitle.tabIndex = -1;

  function saveDraft() {
    try {
      sessionStorage.setItem(`nsc-edu-003.assessment.v1.${item.id}`, JSON.stringify(draft));
      return true;
    } catch {
      return false;
    }
  }

  function showFeedback() {
    const checks = make("ol", "assessment-criteria");
    criteria.forEach(({ label, partial, complete }, index) => {
      const row = make("li");
      row.append(make("strong", "", label), make("p", "assessment-answer", `내 답변 · ${draft.answers[index]}`),
        make("p", "", `1점 · ${partial}`), make("p", "", `2점 · ${complete}`));
      checks.append(row);
    });
    const heading = make("header", "feedback-guide");
    heading.append(feedbackTitle, guideImage("review", 160));
    feedback.replaceChildren(heading,
      make("p", "", "문항별 0–2점, 세 문항 합계 0–6점입니다. 기준에 해당하는 내용이 없으면 0점입니다."),
      checks, make("h4", "", "응답 예시"), make("p", "assessment-example", example));
    feedback.hidden = false;
  }

  const inputs = criteria.map(({ label, prompt }, index) => {
    const row = make("li");
    const id = `assessment-answer-${index + 1}`;
    const question = make("label", "", `${label} · ${prompt}`);
    question.htmlFor = id;
    const input = make("textarea");
    input.id = id;
    input.rows = 3;
    input.maxLength = responseLimit;
    input.required = true;
    input.value = draft.answers[index];
    input.addEventListener("input", () => {
      draft.answers[index] = input.value;
      draft.submitted = false;
      feedback.hidden = true;
      input.removeAttribute("aria-invalid");
      status.textContent = saveDraft() ? "" : "이 브라우저에서는 새로고침 후 답변을 복구할 수 없습니다.";
    });
    row.append(question, input);
    list.append(row);
    return input;
  });
  const submit = make("button", "primary", "피드백 확인");
  submit.type = "submit";
  form.addEventListener("submit", event => {
    event.preventDefault();
    const empty = draft.answers.findIndex(answer => !answer.trim());
    if (empty !== -1) {
      status.textContent = `${empty + 1}번 문항에 답을 작성해 주세요.`;
      inputs[empty].setAttribute("aria-invalid", "true");
      inputs[empty].focus();
      return;
    }
    draft.submitted = true;
    status.textContent = saveDraft() ? "" : "이 브라우저에서는 새로고침 후 답변을 복구할 수 없습니다.";
    showFeedback();
    feedbackTitle.focus();
  });
  feedback.hidden = true;
  if (draft.submitted) showFeedback();
  form.append(list, submit, status, feedback);
  return form;
}

function assessmentContent(item, mode) {
  const { situation, criteria, example } = sceneAssessments[item.id];
  const result = make("div", "assessment-content");
  result.append(make("p", "", situation));
  if (mode === "student") {
    result.append(assessmentForm(item, criteria, example));
    return result;
  }
  const list = make("ol", "assessment-criteria");
  for (const { label, prompt, partial, complete } of criteria) {
    const row = make("li");
    row.append(make("strong", "", label), make("p", "", prompt));
    if (mode === "student-print") row.append(make("p", "response-line", "응답"));
    if (mode === "teacher-print") {
      row.append(make("p", "", `1점 · ${partial}`), make("p", "", `2점 · ${complete}`));
    }
    list.append(row);
  }
  result.append(list);
  if (mode === "teacher-print") {
    result.append(make("p", "", "0점은 응답이 없거나 기준에 해당하는 내용이 없는 경우입니다. 세 문항의 합계는 0–6점입니다."),
      make("p", "", `응답 예시 · ${example}`));
  }
  return result;
}

function printAssessment(item, mode) {
  const heading = make("header", "assessment-print-header");
  const title = make("div");
  const material = {
    "teacher-print": "강사용 채점지", "student-print": "학생용 활동지", guide: "교사용 수업 안내",
  }[mode];
  title.append(make("p", "", "NSC Academy · CULTURE SPOT"),
    make("h1", "", `${item.title} · ${material}`), make("p", "", courseContents[item.id].goal));
  const entry = make("p", "", "공개판의 해당 그림");
  const address = make("a", "", `culture-spot.ai.studio/#play-${item.id}`);
  address.href = new URL(`#play-${item.id}`, classroomOrigin).href;
  entry.append(document.createTextNode(" · "), address);
  title.append(entry);
  heading.append(title);
  const image = make("img", "assessment-print-qr");
  image.alt = `${item.title} 공개판으로 연결되는 QR 코드`;
  image.src = qrAssets.get(`#play-${item.id}`);
  heading.append(image);
  const body = mode === "guide" ? lessonGuide(item, teacher.duration) : assessmentContent(item, mode);
  if (mode !== "guide") body.prepend(make("h2", "", "마무리 평가"));
  printTextWorksheet(heading, body);
}

function lessonGuide(item, duration) {
  const guide = make("section", "assessment-content");
  const timings = make("ol", "assessment-criteria");
  const activities = [
    "장면 QR과 학생용 활동지를 배포하고 학습 목표를 확인합니다.",
    "각자 그림이나 단서 목록에서 찾은 행동과 확인할 점을 적습니다.",
    "가상 히트맵과 단서 해설을 보면서 관찰 근거를 비교합니다.",
    duration === 30 ? "토론 뒤 마무리 평가 세 문항에 답하고 기준으로 검토합니다."
      : "토론 뒤 마무리 평가에서 한 문항을 고릅니다. 나머지 응답은 수업 후 이어갈 수 있습니다.",
  ];
  teacherSteps.forEach(({ label }, index) => {
    timings.append(make("li", "", `${label} ${lessonTimes[duration][index]}분 · ${activities[index]}`));
  });
  const questions = make("ul", "assessment-criteria");
  for (const spot of item.spots) questions.append(make("li", "", spot.lesson.discussion));
  guide.append(make("p", "", "준비물 · 화면 또는 프로젝터, 학생용 활동지, 필기구"),
    make("h2", "", `${duration}분 진행안`), timings, make("h2", "", "투사·토론 질문"), questions);
  return guide;
}

function teacherAssessment(item, showRubric) {
  const panel = make("section", "role-card assessment-kit");
  const buttons = make("div", "classroom-actions");
  buttons.append(
    action("학생용 활동지 인쇄", "quiet", () => printAssessment(item, "student-print")),
    action("강사용 채점지 인쇄", "quiet", () => printAssessment(item, "teacher-print")),
    action("교사용 수업 안내 인쇄", "quiet", () => printAssessment(item, "guide")),
  );
  panel.append(make("h3", "", "마무리 평가 자료"), buttons);
  if (showRubric) {
    const rubric = make("details", "case-feedback");
    rubric.append(make("summary", "", "문항과 0–2점 채점 기준"), assessmentContent(item, "teacher-print"));
    panel.append(rubric);
  }
  return panel;
}

function render() {
  const focusKey = document.activeElement?.dataset.focus;
  const found = progress[scene.id];
  const total = Object.values(progress).reduce((sum, ids) => sum + ids.length, 0);
  get("total-count").textContent = `${total} / ${maxTotal}`;
  get("total-progress").max = maxTotal;
  get("total-progress").value = total;
  get("start-learning").textContent = study.lastScene ? `이어하기 · ${scene.title}` : "그림 탐색 시작";
  renderBoard(found);
  renderSceneButtons();
  showNotes(found);
  renderReview();
  const followUp = get("follow-up-case");
  if (followUp.dataset.scene !== scene.id) {
    followUp.dataset.scene = scene.id;
    followUp.replaceChildren(renderFollowUp(scene, true));
    get("follow-up").open = false;
    get("assessment-body").replaceChildren(assessmentContent(scene, "student"));
    get("game-provenance").replaceChildren(sceneProvenance(scene));
    get("scene-assessment").open = false;
  }
  if (focusKey) document.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
}

function showImageState(state) {
  imageState = state;
  const status = get("image-status");
  const retry = get("retry-scene-image");
  status.hidden = state === "ready";
  retry.hidden = state !== "failed";
  get("board").hidden = state === "failed";
  if (state === "ready") {
    for (const thumbnail of document.querySelectorAll("#scene-list img[data-src]:not([src])")) {
      thumbnail.src = thumbnail.dataset.src;
    }
    if (document.activeElement === retry) get("hint").focus();
    return;
  }
  status.textContent = state === "loading"
    ? "장면 그림을 불러오는 중입니다. 단서 목록에서 먼저 시작할 수 있습니다."
    : "장면 그림을 불러오지 못했습니다. 단서 목록과 판단 연습을 계속 이용할 수 있습니다.";
  if (state === "failed" && mode === "explore" && !showHints) {
    showHints = true;
    render();
  }
}

function loadSceneImage(path, retry = false) {
  clearTimeout(imageTimer);
  const image = get("scene-image");
  image.dataset.source = path;
  image.alt = scene.alt;
  showImageState("loading");
  const address = retry ? `${path}?retry=${Date.now()}` : path;
  image.src = address;
  imageTimer = setTimeout(() => showImageState("failed"), 6500);
}

const sceneImage = get("scene-image");
sceneImage.addEventListener("load", () => {
  clearTimeout(imageTimer);
  showImageState("ready");
});
sceneImage.addEventListener("error", () => {
  clearTimeout(imageTimer);
  showImageState("failed");
});
get("retry-scene-image").addEventListener("click", () => {
  loadSceneImage(sceneImage.dataset.source, true);
  get("image-status").focus();
});
get("start-learning").addEventListener("click", () => startLearning(scene));
get("start-learning").disabled = false;
mobileImage.addEventListener("change", () => {
  if (!get("main").hidden) render();
});
function showNetworkStatus() {
  get("network-status").hidden = navigator.onLine;
  if (!navigator.onLine && !get("main").hidden && mode === "explore" && !showHints) {
    showHints = true;
    render();
  }
}
window.addEventListener("online", () => {
  showNetworkStatus();
  if (!get("main").hidden && imageState === "failed") loadSceneImage(sceneImage.dataset.source, true);
});
window.addEventListener("offline", showNetworkStatus);

function printTextWorksheet(...contents) {
  get("text-worksheet").replaceChildren(...contents, editionLabel());
  document.body.classList.add("text-worksheet-print");
  window.print();
}

get("student-worksheet").addEventListener("click", () => {
  const cards = make("ol");
  for (const spot of scene.spots) {
    const card = make("li");
    card.append(make("h2", "", spot.cue), make("p", "", spot.observation),
      make("p", "learning-point", spot.learningPoint),
      make("p", "", spot.lesson.discussion), make("p", "response-line", "토론 메모"));
    cards.append(card);
  }
  printTextWorksheet(make("h1", "", `${scene.title} · 단서 활동지`),
    make("p", "", "관찰 내용과 추가로 확인할 점을 구분해 이야기해 보세요."), cards);
});
get("open-assessment").addEventListener("click", () => {
  const panel = get("scene-assessment");
  panel.open = true;
  panel.querySelector("summary").focus();
});
get("assessment-print-student").addEventListener("click", () => printAssessment(scene, "student-print"));
window.addEventListener("afterprint", () => document.body.classList.remove("text-worksheet-print"));

get("board").addEventListener("click", event => {
  if (mode !== "explore" || imageState !== "ready" || event.target.closest("button")) return;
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
});
get("read-note").addEventListener("click", event => {
  event.preventDefault();
  get("notebook-title").focus();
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
  for (const spot of scene.spots) delete study.answers[spot.id];
  reportStorage(saveStudy(storage, study));
  reportStorage(saveProgress(storage, progress));
  selected = null;
  render();
  get("explore").focus();
  announce("현재 장면의 진행을 초기화했습니다.");
});

function classroomMap(item) {
  const map = make("div", "board is-heatmap classroom-map");
  const image = make("img");
  image.addEventListener("error", () => {
    map.replaceChildren(make("p", "image-status", "그림을 표시할 수 없습니다. 단서 목록과 가상 응답 비율을 읽어보세요."));
  }, { once: true });
  image.srcset = `${item.image.replace("/assets/", "/assets/mobile/")} 576w, ${item.image} 1536w`;
  image.sizes = "(max-width: 760px) 85vw, 40vw";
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

function classroomDetails(item, includeDiscussion) {
  const list = make("ol", "classroom-clues");
  for (const [position, spot] of item.spots.entries()) {
    const entry = make("li", "classroom-clue");
    const label = make("div", "classroom-clue-label");
    label.append(make("span", "classroom-number", String(position + 1)), make("h3", "", spot.title),
      make("span", "classroom-rate", `가상 ${spot.count}/${sampleSize}명 · ${percent(spot.count, sampleSize)}%`));
    entry.append(label, make("p", "", spot.observation), make("p", "learning-point", spot.learningPoint));
    if (includeDiscussion) {
      const question = make("p", "classroom-question");
      question.append(make("strong", "", "함께 토론하기"), document.createTextNode(spot.lesson.discussion));
      const [response, explanation] = spot.lesson.choices[spot.lesson.preferred];
      const answer = make("p", "classroom-answer", `권장 대응 · ${response} ${explanation}`);
      answer.hidden = true;
      entry.append(question, answer);
    }
    list.append(entry);
  }
  const content = make("div", "classroom-content");
  content.append(classroomMap(item), list);
  return content;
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
  const links = make("div", "classroom-actions scene-share-actions");
  links.append(action("장면 QR", "quiet", () => openShareQr(`#classroom-${item.id}`, `${item.title} · 교실 공유`, item.id)),
    action("장면 링크 복사", "quiet", () => copyClassroom(item.id)));
  head.append(links);
  section.append(head, classroomDetails(item, true), sceneProvenance(item));
  return section;
}

const agendaLabels = ["도입", "그림 탐색", "판단과 토론", "마무리"];
let isProjection = false;

function lessonSelection() {
  const chosen = Array.from(get("lesson-scenes").querySelectorAll(":checked"), input => input.value);
  return scenes.filter(item => chosen.includes(item.id));
}

function renderTeachingPlan(changed) {
  const format = lessonFormats[get("lesson-duration").value];
  if (changed?.checked && lessonSelection().length > format.count) changed.checked = false;
  const chosen = lessonSelection();
  get("lesson-limit").textContent = `장면 최대 ${format.count}개 · 현재 ${chosen.length}개 선택`;
  get("lesson-projection").disabled = chosen.length === 0;
  get("lesson-print").disabled = chosen.length === 0;
  if (!chosen.length) {
    isProjection = false;
    get("lesson-projection").setAttribute("aria-pressed", "false");
  }
  const timeline = make("ol", "agenda-times");
  agendaLabels.forEach((label, index) => timeline.append(make("li", "", `${label} ${format.activity[index]}분`)));
  const agenda = make("div", "agenda-content");
  agenda.append(timeline);
  for (const item of chosen) {
    const content = courseContents[item.id];
    agenda.append(make("h3", "", item.title), make("p", "", `목표 · ${content.goal}`),
      make("p", "", `마무리 질문 · ${content.debrief}`));
  }
  get("lesson-agenda").replaceChildren(agenda);
  for (const item of scenes) {
    const section = get(`classroom-${item.id}`);
    const show = chosen.includes(item);
    section.hidden = isProjection && !show;
    section.classList.toggle("lesson-picked", show);
    get("classroom-nav").querySelector(`[href="#classroom-${item.id}"]`).hidden = section.hidden;
  }
}

function resetTeachingPlan() {
  const count = lessonFormats[get("lesson-duration").value].count;
  Array.from(get("lesson-scenes").querySelectorAll("input")).forEach((input, index) => { input.checked = index < count; });
  renderTeachingPlan();
}

function setupTeachingPlan() {
  for (const item of scenes) {
    const label = make("label", "lesson-choice");
    const input = make("input");
    input.type = "checkbox";
    input.value = item.id;
    input.addEventListener("change", () => renderTeachingPlan(input));
    label.append(input, document.createTextNode(item.title));
    get("lesson-scenes").append(label);
  }
  resetTeachingPlan();
}

function renderStudentStart() {
  const nav = get("student-scenes");
  if (nav.hasChildNodes()) return;
  for (const item of scenes) {
    const link = make("a", "student-scene route-link");
    link.href = `#play-${item.id}`;
    const photo = make("img");
    photo.src = item.image.replace("./assets/", "./assets/thumbs/");
    photo.alt = "";
    photo.loading = "lazy";
    photo.fetchPriority = "low";
    photo.width = 160;
    photo.height = 107;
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
  const isTeacher = hash === "#teach";
  const isJoin = isSessionJoinRoute(hash);
  const role = readRoleRoute(hash);
  const classroom = get("classroom");
  const main = get("main");
  const workspace = get("scene-workspace");
  main.hidden = isClassroom || isStudent || isTeacher || isJoin || Boolean(role);
  classroom.hidden = !isClassroom;
  get("student").hidden = !isStudent;
  get("teach").hidden = !isTeacher;
  get("join").hidden = !isJoin;
  onlineClassroom.route(hash);
  get("role-practice").hidden = !role;
  get("help").hidden = main.hidden;
  get("open-classroom").hidden = isClassroom || isTeacher || isStudent || isJoin || Boolean(directScene || role);
  get("direct-scene").hidden = !directScene;
  const skip = get("skip-link");
  skip.href = isJoin ? "#join" : role ? "#role-practice" : isClassroom ? "#classroom" : isStudent ? "#student" : isTeacher ? "#teach" : directScene ? hash : "#main";
  skip.textContent = isJoin ? "수업 참여로 건너뛰기" : role ? "역할 연습으로 건너뛰기" : isClassroom ? "교실 공유 내용으로 건너뛰기"
    : isStudent ? "학생용 시작 화면으로 건너뛰기" : isTeacher ? "수업 진행으로 건너뛰기" : "게임으로 건너뛰기";
  if (isStudent) renderStudentStart();
  if (isTeacher) renderTeacher();
  if (role) {
    renderStudentRole(role);
    return;
  }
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
    setupTeachingPlan();
  }
  if (isClassroom) {
    const direct = scenes.find(item => hash === `#classroom-${item.id}`);
    const entry = direct ?? scenes.find(item => item.id === study.lastScene) ?? scenes[0];
    const start = get("classroom-start");
    start.href = `#play-${entry.id}`;
    start.textContent = !direct && study.lastScene ? `이어하기 · ${entry.title}` : "게임 시작";
    if (direct && get(hash.slice(1)).hidden) {
      isProjection = false;
      get("lesson-projection").setAttribute("aria-pressed", "false");
      renderTeachingPlan();
    }
  }
  if (directScene) {
    selectScene(directScene, true);
    workspace.scrollIntoView();
    if (focus) workspace.focus({ preventScroll: true });
    return;
  }
  if (!main.hidden && !get("scene-image").hasAttribute("src")) render();
  const target = classroomSceneId ? get(`classroom-${classroomSceneId}`)
    : isJoin ? get("join") : isClassroom ? classroom : isStudent ? get("student") : isTeacher ? get("teach") : main;
  if (classroomSceneId) target.scrollIntoView();
  if (focus) target.focus({ preventScroll: Boolean(classroomSceneId) });
}

get("skip-link").addEventListener("click", event => {
  event.preventDefault();
  const hash = location.hash;
  const target = hash.startsWith("#play-") ? get("scene-workspace") : get(event.currentTarget.hash.slice(1));
  target.focus();
  target.scrollIntoView();
});

async function copyForUser(text, status, fallback, message, manualMessage) {
  try {
    await navigator.clipboard.writeText(text);
    fallback.hidden = true;
    status.textContent = message;
  } catch {
    fallback.value = text;
    fallback.hidden = false;
    status.textContent = manualMessage;
    fallback.focus();
    fallback.select();
  }
}

function copyShareLink(hash, status, address, message) {
  const url = new URL(location.pathname, location.origin);
  url.hash = hash;
  return copyForUser(url.href, status, address, message, "주소를 길게 누르거나 선택해 복사하세요.");
}

const roleDrafts = new Map();
let currentRole;
const draftInput = get("role-draft");
const copyResponse = get("role-copy-response");

function renderStudentRole({ sceneId, role }) {
  const item = scenes.find(entry => entry.id === sceneId);
  const practice = followUpCases[sceneId];
  currentRole = roleRoute(sceneId, role);
  const [name, task] = practice.turns[role];
  get("role-scene-name").textContent = item.title;
  get("role-title").textContent = name;
  get("role-situation").textContent = practice.situation;
  get("role-task").textContent = task;
  get("role-game-link").href = `#play-${sceneId}`;
  get("role-switch").replaceChildren(...practice.turns.map(([label], index) => {
    const link = make("a", "quiet route-link", label);
    link.href = roleRoute(sceneId, index);
    if (index === role) link.setAttribute("aria-current", "page");
    return link;
  }));
  draftInput.value = roleDrafts.get(currentRole) ?? "";
  copyResponse.disabled = !draftInput.value.trim();
  get("role-copy-status").textContent = "";
  get("role-copy-fallback").hidden = true;
  get("role-practice").focus();
}

draftInput.addEventListener("input", () => {
  roleDrafts.set(currentRole, draftInput.value);
  copyResponse.disabled = !draftInput.value.trim();
  get("role-copy-status").textContent = "";
  get("role-copy-fallback").hidden = true;
});
copyResponse.addEventListener("click", () => {
  const text = draftInput.value.trim();
  if (!text) return;
  const label = get("role-title").textContent;
  void copyForUser(`${label} · ${text}`, get("role-copy-status"), get("role-copy-fallback"),
    "발표 문장을 복사했습니다.", "문장을 길게 누르거나 선택해 복사하세요.");
});

function copyClassroom(sceneId) {
  const hash = sceneId ? `#classroom-${sceneId}` : get("classroom-share-target").value;
  return copyShareLink(hash, get("classroom-copy-status"), get("classroom-share-address"),
    "교실 공유 링크를 복사했습니다.");
}

get("copy-classroom").addEventListener("click", () => copyClassroom());
get("lesson-duration").addEventListener("change", resetTeachingPlan);
get("lesson-projection").addEventListener("click", () => {
  isProjection = !isProjection;
  get("lesson-projection").setAttribute("aria-pressed", String(isProjection));
  renderTeachingPlan();
});
get("lesson-reveal").addEventListener("click", event => {
  const reveal = event.currentTarget.getAttribute("aria-pressed") === "false";
  event.currentTarget.setAttribute("aria-pressed", String(reveal));
  document.querySelectorAll(".classroom-answer").forEach(answer => { answer.hidden = !reveal; });
});
get("lesson-print").addEventListener("click", () => {
  document.body.classList.add("worksheet-print");
  window.print();
});
window.addEventListener("afterprint", () => document.body.classList.remove("worksheet-print"));

for (const slot of document.querySelectorAll("[data-edition-slot]")) slot.replaceWith(editionLabel());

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
function openShareQr(hash, label, sceneId) {
  const picture = sceneId ? `./assets/classroom-qr-${sceneId}.png` : qrAssets.get(hash) ?? defaultQr;
  const address = get("qr-address");
  const url = new URL(hash, classroomOrigin);
  get("classroom-qr-title").textContent = label;
  qrImage.alt = `${label}(으)로 연결되는 QR 코드`;
  address.href = url.href;
  address.textContent = url.href;
  if (qrImage.getAttribute("src") !== picture) qrImage.src = picture;
  printQr.disabled = !qrImage.complete || !qrImage.naturalWidth;
  qrDialog.showModal();
}

get("open-classroom-qr").addEventListener("click", () => {
  const picker = get("classroom-share-target");
  openShareQr(picker.value, picker.value === "#classroom" ? "CULTURE SPOT 교실 공유" : picker.selectedOptions[0].textContent);
});
get("qr-address").addEventListener("click", event => {
  const url = new URL(event.currentTarget.href);
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  qrDialog.close();
  if (url.origin === location.origin && url.pathname === location.pathname && url.hash === location.hash) {
    event.preventDefault();
    showRoute(true);
  }
});
printQr.addEventListener("click", () => window.print());

const teacherSteps = [
  { label: "준비", next: "개별 탐색 시작" },
  { label: "개별 탐색", next: "결과 공개" },
  { label: "결과 공개", next: "토론 시작" },
  { label: "토론", next: "수업 마치기" },
];

const lessonTimes = {
  10: [2, 3, 2, 3],
  15: [2, 5, 3, 5],
  30: [4, 9, 6, 11],
};

const teacherKey = "nsc-edu-003.teacher.v1";
const teacher = { scene: scenes[0].id, duration: 15, step: 0, large: false, groups: {} };
try {
  const saved = JSON.parse(sessionStorage.getItem(teacherKey));
  if (scenes.some(item => item.id === saved?.scene)) teacher.scene = saved.scene;
  if (Object.hasOwn(lessonTimes, saved?.duration)) teacher.duration = Number(saved.duration);
  if (Number.isInteger(saved?.step) && teacherSteps[saved.step]) teacher.step = saved.step;
  teacher.large = saved?.large === true;
  for (const { id } of scenes) {
    if (saved?.groups?.[id]) {
      teacher.groups[id] = normalizeGroupCounts(saved.groups[id], followUpCases[id].criteria.length);
    }
  }
} catch {
  // The teacher can continue in this tab when storage is unavailable.
}

function rememberTeacher() {
  try {
    sessionStorage.setItem(teacherKey, JSON.stringify(teacher));
  } catch {
    // The current selection stays available in memory.
  }
}

function teacherScene() {
  return scenes.find(item => item.id === teacher.scene);
}

function teacherRoleLinks(item) {
  const section = make("section", "role-card teacher-roles");
  const actions = make("div", "classroom-actions");
  const status = make("p");
  status.setAttribute("role", "status");
  const address = make("input");
  address.readOnly = true;
  address.hidden = true;
  address.setAttribute("aria-label", "복사할 역할 링크");
  for (const [index, [role]] of followUpCases[item.id].turns.entries()) {
    actions.append(action(`${role} 링크 복사`, "quiet", () =>
      copyShareLink(roleRoute(item.id, index), status, address, "역할 링크를 복사했습니다.")));
  }
  section.append(make("h3", "", "짝에게 역할 나누기"),
    make("p", "", "두 역할의 링크를 각각 전달하고, 준비한 문장을 짝과 말해 본 뒤 모둠에서 발표하도록 안내하세요."),
    actions, status, address);
  return section;
}

function teacherGroupSummary(item) {
  const criteria = followUpCases[item.id].criteria;
  const fieldset = make("fieldset", "role-card group-summary");
  fieldset.append(make("legend", "", "모둠 발표 확인"), make("p", "",
    "발표를 들은 모둠 수와 각 기준을 충족한 모둠 수를 직접 입력하세요."));
  const stored = teacher.groups[item.id] ?? normalizeGroupCounts(null, criteria.length);
  const inputs = ["발표를 들은 모둠 수", ...criteria].map((caption, index) => {
    const label = make("label", "group-count");
    const input = make("input");
    input.type = "number";
    input.inputMode = "numeric";
    input.min = "0";
    input.step = "1";
    input.max = String(index === 0 ? 99 : stored.total);
    input.value = String(index === 0 ? stored.total : stored.counts[index - 1]);
    label.append(make("span", "", caption), input);
    fieldset.append(label);
    return input;
  });
  const [total, ...counts] = inputs;
  const result = make("p", "group-result");
  result.setAttribute("role", "status");
  function display({ total, counts }) {
    result.textContent = total === 0 ? "발표 모둠 수가 아직 입력되지 않았습니다."
      : counts.map((value, index) => `기준 ${index + 1} · ${value}/${total}모둠`).join(" / ");
  }
  const save = () => {
    const record = normalizeGroupCounts({
      total: total.valueAsNumber, counts: counts.map(input => input.valueAsNumber),
    }, criteria.length);
    teacher.groups[item.id] = record;
    total.value = String(record.total);
    counts.forEach((input, index) => {
      input.max = String(record.total);
      input.value = String(record.counts[index]);
    });
    rememberTeacher();
    display(record);
  };
  for (const input of inputs) input.addEventListener("change", save);
  display(stored);
  fieldset.append(result);
  return fieldset;
}

function renderTeacher(focusStage = false) {
  const item = teacherScene();
  const step = teacher.step;
  const setScene = get("teacher-scene");
  if (!setScene.options.length) {
    for (const candidate of scenes) {
      const option = make("option", "", candidate.title);
      option.value = candidate.id;
      setScene.append(option);
    }
  }
  setScene.value = item.id;
  get("teacher-duration").value = String(teacher.duration);
  get("teacher-settings").hidden = step !== 0;
  get("teach").classList.toggle("teacher-large", teacher.large);
  get("teacher-project").setAttribute("aria-pressed", String(teacher.large));
  get("teacher-steps").replaceChildren(...teacherSteps.map(({ label }, index) => {
    const part = make("li", "", label);
    if (index === step) part.setAttribute("aria-current", "step");
    return part;
  }));
  const times = lessonTimes[teacher.duration];
  get("teacher-time").textContent = `${item.title} · 이 단계 ${times[step]}분 / 전체 ${teacher.duration}분`;
  const title = get("teacher-stage-title");
  title.textContent = teacherSteps[step].label;
  const body = get("teacher-stage-body");
  body.replaceChildren();
  if (step === 0) {
    body.append(make("h3", "", "학습 목표"), make("p", "", courseContents[item.id].goal),
      make("p", "", "학생들이 선택한 장면을 열 수 있도록 링크 또는 QR을 공유하세요."));
  } else if (step === 1) {
    body.append(make("p", "", "그림에서 인물이나 사물을 누르거나 단서 목록에서 선택하세요."),
      make("p", "", "무엇을 직접 확인했는지 한 문장으로 적고, 추가로 확인할 점을 하나 고르세요."));
  } else if (step === 2) {
    body.append(make("p", "classroom-legend",
      `가상 참가자 ${sampleSize}명의 예시 선택 비율입니다. 숫자가 낮은 단서를 함께 찾아보세요.`),
    classroomDetails(item, false));
  } else {
    const questions = make("ol", "teacher-questions");
    for (const spot of item.spots) {
      const question = make("li", "classroom-clue");
      question.append(make("h3", "", spot.title), make("p", "", spot.lesson.discussion));
      questions.append(question);
    }
    body.append(questions, make("h3", "", "후속 역할 연습"), renderFollowUp(item),
      make("p", "teacher-takeaway", `마무리 질문 · ${courseContents[item.id].debrief}`));
  }
  if (step < 2 || step === 3) body.append(teacherRoleLinks(item));
  if (step === 0 || step === 3) body.append(teacherAssessment(item, step === 3));
  if (step === 3) body.append(teacherGroupSummary(item));
  get("teacher-sharing").hidden = step > 1;
  get("teacher-share-address").hidden = true;
  get("teacher-previous").disabled = step === 0;
  get("teacher-next").textContent = teacherSteps[step].next;
  if (focusStage) title.focus();
}

get("teacher-scene").addEventListener("change", event => {
  teacher.scene = event.target.value;
  get("teacher-status").textContent = "";
  rememberTeacher();
  renderTeacher();
});
get("teacher-duration").addEventListener("change", event => {
  teacher.duration = Number(event.target.value);
  rememberTeacher();
  renderTeacher();
});
get("teacher-project").addEventListener("click", () => {
  teacher.large = !teacher.large;
  rememberTeacher();
  get("teach").classList.toggle("teacher-large", teacher.large);
  get("teacher-project").setAttribute("aria-pressed", String(teacher.large));
});
get("teacher-previous").addEventListener("click", () => {
  teacher.step -= 1;
  get("teacher-status").textContent = "";
  rememberTeacher();
  renderTeacher(true);
});
get("teacher-next").addEventListener("click", () => {
  teacher.step = (teacher.step + 1) % teacherSteps.length;
  get("teacher-status").textContent = teacher.step === 0 ? "수업을 마쳤습니다." : "";
  rememberTeacher();
  renderTeacher(true);
});
get("teacher-copy").addEventListener("click", () => {
  void copyShareLink(`#play-${teacher.scene}`, get("teacher-status"), get("teacher-share-address"),
    "학생용 장면 링크를 복사했습니다.");
});
get("teacher-qr").addEventListener("click", () => {
  openShareQr(`#play-${teacher.scene}`, teacherScene().title);
});

const onlineClassroom = mountSessions({
  scenes,
  getScene: () => scene.id,
  getSubmission: id => ({
    clues: progress[id],
    answers: Object.fromEntries(scenes.find(item => item.id === id).spots
      .filter(spot => Object.hasOwn(study.answers, spot.id))
      .map(spot => [spot.id, study.answers[spot.id]])),
  }),
  setScope(code) {
    if (sessionScope === code) return;
    sessionScope = code;
    progress = loadProgress(storage, scenes);
    study = loadStudy(storage, scenes);
    selected = null;
    render();
  },
});
window.addEventListener("hashchange", () => showRoute(true));
showRoute();
showNetworkStatus();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./recovery-sw.js").catch(() => {
      // The already loaded activity still works when the browser blocks offline storage.
    });
  }, { once: true });
}
