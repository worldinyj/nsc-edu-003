// CULTURE SPOT · SP track engine (v0.13 draft). Pure functions only: no DOM, no network.
// Shared by the trainee/instructor/projector UI (public/spot/) and the Node server (server/).

export const CHOICE_IDS = ["practice", "opportunity"];
export const REVIEW_STATUSES = ["draft", "review", "approved", "retired"];
export const ROLE_TAGS = ["senior", "middle", "junior", "employee"];
export const BASIS_KINDS = ["source-fact", "educational-inference", "fictional-example"];
export const STORAGE_KEY = "nsc-edu-003.spot.v1";
// Content is a pool of scenes; a class set (catalog entry) picks exactly SCENES_PER_SET of them.
export const SCENES_PER_SET = 3;
export const MIN_SCENES = SCENES_PER_SET;
export const REGIONS_PER_SCENE = 4;

// Fields a trainee may see before choosing. Anything else stays hidden until reveal.
const PUBLIC_REGION_FIELDS = ["id", "number", "shape", "label", "textAlternative", "choices"];

export function attributeIndex(framework) {
  const index = new Map();
  for (const principle of framework?.principles ?? []) {
    for (const attribute of principle.attributes ?? []) {
      index.set(attribute.code, { ...attribute, principle: principle.code, principleNameKo: principle.nameKo, principleStatementKo: principle.statementKo });
    }
  }
  return index;
}

// Returns a list of human-readable problems. Empty list = valid.
export function validateContent(content, framework, { requireApproved = false } = {}) {
  const errors = [];
  const push = message => errors.push(message);
  const attrs = attributeIndex(framework);
  const principles = framework?.principles ?? [];
  if (principles.length !== 10) push(`framework: 원칙 수가 10이 아님 (${principles.length})`);
  if (attrs.size !== 40) push(`framework: 속성 수가 40이 아님 (${attrs.size})`);
  const scenes = content?.scenes;
  if (!Array.isArray(scenes)) return [...errors, "content.scenes 배열이 없음"];
  if (scenes.length < MIN_SCENES) push(`장면 수가 ${MIN_SCENES}개보다 적음 (${scenes.length})`);
  const sceneIds = new Set();
  const regionIds = new Set();
  for (const scene of scenes) {
    const where = `scene ${scene?.sceneId ?? "?"}`;
    if (!scene?.sceneId || typeof scene.sceneId !== "string") push(`${where}: sceneId 누락`);
    else if (sceneIds.has(scene.sceneId)) push(`${where}: sceneId 중복`);
    sceneIds.add(scene?.sceneId);
    if (!Number.isInteger(scene?.version) || scene.version < 1) push(`${where}: version 누락`);
    if (scene?.fictional !== true) push(`${where}: fictional=true 아님`);
    if (!REVIEW_STATUSES.includes(scene?.reviewStatus)) push(`${where}: reviewStatus 값 오류`);
    if (requireApproved && scene?.reviewStatus !== "approved") push(`${where}: 승인(approved) 전 콘텐츠는 발행할 수 없음`);
    if (!Array.isArray(scene?.roleTags) || !scene.roleTags.length || scene.roleTags.some(tag => !ROLE_TAGS.includes(tag))) push(`${where}: roleTags 오류`);
    if (!scene?.artAlt) push(`${where}: artAlt 누락`);
    const regions = scene?.regions;
    if (!Array.isArray(regions) || regions.length !== REGIONS_PER_SCENE) {
      push(`${where}: 영역 수가 ${REGIONS_PER_SCENE}이 아님`);
      continue;
    }
    regions.forEach((region, i) => {
      const at = `${where} region ${region?.id ?? i}`;
      if (!region?.id) push(`${at}: id 누락`);
      else if (regionIds.has(region.id)) push(`${at}: region id 중복`);
      regionIds.add(region?.id);
      if (region?.number !== i + 1) push(`${at}: number는 ${i + 1}이어야 함`);
      const s = region?.shape;
      const inUnit = v => typeof v === "number" && v >= 0 && v <= 1;
      if (!s || s.type !== "rect" || ![s.x, s.y, s.w, s.h].every(inUnit) || s.w <= 0 || s.h <= 0 || s.x + s.w > 1 || s.y + s.h > 1) push(`${at}: 정규화 좌표가 0~1 경계를 벗어남`);
      if (!region?.label || !region?.textAlternative) push(`${at}: label/textAlternative 누락`);
      const choiceIds = (region?.choices ?? []).map(choice => choice.id);
      if (choiceIds.join() !== CHOICE_IDS.join()) push(`${at}: choices는 ${CHOICE_IDS.join("/")} 순서여야 함`);
      const interp = region?.interpretation;
      if (!interp || !CHOICE_IDS.includes(interp.primary) || !Array.isArray(interp.alsoReasonable) || interp.alsoReasonable.some(c => !CHOICE_IDS.includes(c) || c === interp.primary)) push(`${at}: interpretation 오류`);
      if (!Array.isArray(region?.attributeRefs) || !region.attributeRefs.length) push(`${at}: attributeRefs 누락`);
      for (const ref of region?.attributeRefs ?? []) if (!attrs.has(ref)) push(`${at}: 알 수 없는 속성 ${ref}`);
      if (!region?.explanation || !region?.practiceAction) push(`${at}: explanation/practiceAction 누락`);
      if (!BASIS_KINDS.includes(region?.basis)) push(`${at}: basis 값 오류`);
      if (!region?.sourceRef) push(`${at}: sourceRef 누락`);
      if (!("pageRef" in (region ?? {}))) push(`${at}: pageRef 필드 누락`);
      if (region?.basis === "source-fact" && !region?.pageRef) push(`${at}: 원문 사실은 pageRef가 필요함`);
      const role = region?.roleScenario;
      if (role && (!ROLE_TAGS.includes(role.tag) || role.kind !== "fictional-role-scenario")) push(`${at}: roleScenario는 가상 역할 시나리오로 표시해야 함`);
      if (role && Array.isArray(scene?.roleTags) && !scene.roleTags.includes(role.tag)) push(`${at}: roleScenario 역할이 장면 roleTags에 없음`);
      // Preview must not leak the answer: neutral fields must not contain classification words.
      for (const field of ["label", "textAlternative"]) {
        if (/안전문화 실천|개선 기회|정답|오답/.test(region?.[field] ?? "")) push(`${at}: ${field}에 분류나 정답 표현이 있음`);
      }
    });
  }
  return errors;
}

// Class sets (content/catalog.json). Returns a list of problems; empty list = valid.
// Each entry names exactly SCENES_PER_SET existing scenes, once each, for the same content version.
export function validateCatalog(catalog, content) {
  const errors = [];
  const push = message => errors.push(message);
  const entries = catalog?.catalog;
  if (!Array.isArray(entries) || !entries.length) return ["catalog.catalog 배열이 없거나 비어 있음"];
  const sceneIds = new Set((content?.scenes ?? []).map(scene => scene?.sceneId));
  const contentIds = new Set();
  entries.forEach((entry, i) => {
    const where = `catalog ${entry?.contentId ?? i}`;
    if (!entry?.contentId || typeof entry.contentId !== "string") push(`${where}: contentId 누락`);
    else if (contentIds.has(entry.contentId)) push(`${where}: contentId 중복`);
    contentIds.add(entry?.contentId);
    if (!entry?.title || typeof entry.title !== "string") push(`${where}: title 누락`);
    const ids = entry?.sceneIds;
    if (!Array.isArray(ids) || ids.length !== SCENES_PER_SET) push(`${where}: 장면 수가 ${SCENES_PER_SET}이 아님`);
    else {
      if (new Set(ids).size !== ids.length) push(`${where}: 같은 장면이 두 번 들어 있음`);
      for (const id of ids) if (!sceneIds.has(id)) push(`${where}: 없는 장면 ${id}`);
    }
    if (entry?.contentVersion !== content?.contentVersion) push(`${where}: contentVersion이 콘텐츠(${content?.contentVersion})와 다름 (${entry?.contentVersion})`);
    if (!REVIEW_STATUSES.includes(entry?.reviewStatus)) push(`${where}: reviewStatus 값 오류`);
    if (entry?.fictional !== true) push(`${where}: fictional=true 아님`);
    const minutes = entry?.activityMinutes;
    if (minutes !== undefined && !(Array.isArray(minutes) && minutes.length === 2 && minutes.every(m => Number.isInteger(m) && m > 0) && minutes[0] <= minutes[1])) push(`${where}: activityMinutes 오류`);
  });
  return errors;
}

// The scenes of one class set, in the set's order. Unknown set: the first SCENES_PER_SET scenes of the pool.
export function setScenes(content, catalog, contentId) {
  const entry = catalog?.catalog?.find(item => item.contentId === contentId);
  const scenes = entry ? entry.sceneIds.map(id => findScene(content, id)).filter(Boolean) : [];
  return scenes.length ? scenes : content.scenes.slice(0, SCENES_PER_SET);
}

export function findScene(content, sceneId) {
  return content.scenes.find(scene => scene.sceneId === sceneId);
}

// What a trainee (or projector) receives before the region is chosen.
export function publicScene(scene) {
  return {
    sceneId: scene.sceneId, version: scene.version, title: scene.title, summary: scene.summary,
    fictional: scene.fictional, art: scene.art, artAlt: scene.artAlt, reviewStatus: scene.reviewStatus,
    regions: scene.regions.map(region => Object.fromEntries(PUBLIC_REGION_FIELDS.map(key => [key, region[key]]))),
  };
}

// What is shown after a choice is fixed. Never framed as right/wrong.
export function revealRegion(region, choiceId, framework) {
  const attrs = attributeIndex(framework);
  const { primary, alsoReasonable } = region.interpretation;
  const fit = choiceId === primary ? "main" : alsoReasonable.includes(choiceId) ? "also" : "different";
  return {
    regionId: region.id,
    choiceId,
    fit,
    primaryLabel: region.choices.find(choice => choice.id === primary).label,
    attributes: region.attributeRefs.map(code => ({ code, nameKo: attrs.get(code)?.nameKo, definitionKo: attrs.get(code)?.definitionKo, principle: attrs.get(code)?.principle, principleNameKo: attrs.get(code)?.principleNameKo })),
    explanation: region.explanation,
    practiceAction: region.practiceAction,
    reflectionPrompt: region.reflectionPrompt,
    roleScenario: region.roleScenario,
    basis: region.basis,
  };
}

export const fitMessage = {
  main: "이 장면을 보는 주된 해석과 같아요.",
  also: "이렇게 볼 수도 있어요. 다른 해석도 함께 이야기해 보세요.",
  different: "다르게 볼 수도 있어요. 어떤 점이 그렇게 보였는지 나눠 보세요.",
};

// Region hit test with normalized coordinates (0..1). Smallest containing region wins.
export function hitRegion(regions, x, y) {
  return regions
    .filter(({ shape: s }) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h)
    .sort((a, b) => a.shape.w * a.shape.h - b.shape.w * b.shape.h)[0];
}

// ---- solo progress (local, per browser) ----
// Choices are kept per region id, so a region shared by two class sets keeps its choice in both.
export function createProgress(contentVersion) {
  return { contentVersion, choices: {}, lastScene: null, lastSet: null };
}

// Choices are fixed once made. Returns a new object; unchanged if already chosen or invalid.
export function choose(progress, content, sceneId, regionId, choiceId) {
  const scene = findScene(content, sceneId);
  const region = scene?.regions.find(item => item.id === regionId);
  if (!region || !CHOICE_IDS.includes(choiceId) || progress.choices[regionId]) return progress;
  return { ...progress, lastScene: sceneId, choices: { ...progress.choices, [regionId]: choiceId } };
}

export function sceneProgress(progress, scene) {
  const done = scene.regions.filter(region => progress.choices[region.id]).length;
  return { done, total: scene.regions.length, complete: done === scene.regions.length };
}

// Progress over a list of scenes (a class set); defaults to every scene in the content.
export function overallProgress(progress, content, scenes = content.scenes) {
  const total = scenes.reduce((sum, scene) => sum + scene.regions.length, 0);
  const done = scenes.reduce((sum, scene) => sum + sceneProgress(progress, scene).done, 0);
  return { done, total };
}

// Clears every choice; keeps which class set was open.
export function restart(progress) {
  return { ...createProgress(progress.contentVersion), lastSet: progress.lastSet ?? null };
}

export function saveProgress(storage, progress) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(progress)); return true; } catch { return false; }
}

// Drops unknown regions/choices and anything from another content version.
// lastSet is kept only when the given catalog still has that class set.
export function loadProgress(storage, content, catalog = null) {
  let raw;
  try { raw = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null"); } catch { raw = null; }
  const fresh = createProgress(content.contentVersion);
  if (!raw || raw.contentVersion !== content.contentVersion || !raw.choices || typeof raw.choices !== "object" || Array.isArray(raw.choices)) return fresh;
  const valid = new Set(content.scenes.flatMap(scene => scene.regions.map(region => region.id)));
  for (const [regionId, choiceId] of Object.entries(raw.choices)) {
    if (valid.has(regionId) && CHOICE_IDS.includes(choiceId)) fresh.choices[regionId] = choiceId;
  }
  if (content.scenes.some(scene => scene.sceneId === raw.lastScene)) fresh.lastScene = raw.lastScene;
  if (catalog?.catalog?.some(entry => entry.contentId === raw.lastSet)) fresh.lastSet = raw.lastSet;
  return fresh;
}
