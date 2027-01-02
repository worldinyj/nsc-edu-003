// CULTURE SPOT SP · engine and content checks (track C). Synthetic/fictional draft content only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  CHOICE_IDS, ROLE_TAGS, SCENES_PER_SET, STORAGE_KEY, attributeIndex, choose, createProgress, fitMessage, hitRegion,
  loadProgress, overallProgress, publicScene, restart, revealRegion, saveProgress, sceneProgress, setScenes, validateCatalog, validateContent,
} from "../../public/spot/spot-engine.mjs";

const read = name => JSON.parse(readFileSync(new URL(`../../content/${name}`, import.meta.url), "utf8"));
const framework = read("framework.json");
const content = read("scenes.json");
const catalog = read("catalog.json");
const clone = value => structuredClone(value);
const memoryStorage = (initial = null) => {
  let value = initial;
  return { getItem: () => value, setItem: (key, next) => { assert.equal(key, STORAGE_KEY); value = next; } };
};

test("10원칙·40속성과 원칙별 속성 수가 고정 색인과 같다", () => {
  const expected = { PA: 3, QA: 4, CO: 4, LA: 8, DM: 3, WE: 4, CL: 4, PI: 4, RC: 2, WP: 4 };
  assert.deepEqual(framework.principles.map(p => p.code), Object.keys(expected));
  for (const principle of framework.principles) {
    assert.equal(principle.attributes.length, expected[principle.code], principle.code);
    principle.attributes.forEach((attribute, i) => assert.equal(attribute.code, `${principle.code}${i + 1}`));
    assert.ok(principle.nameKo && principle.attributes.every(a => a.nameKo));
  }
  assert.equal(attributeIndex(framework).size, 40);
  assert.deepEqual(framework.roles.map(role => role.tag), ROLE_TAGS);
  assert.equal(attributeIndex(framework).get("RC2").principle, "RC");
});

test("콘텐츠는 9장면×4영역(36영역) 풀, 고유 ID, 0~1 좌표, 알려진 속성, 검토·근거 필드를 갖는다", () => {
  assert.deepEqual(validateContent(content, framework), []);
  assert.equal(content.scenes.length, 9);
  assert.equal(new Set(content.scenes.map(scene => scene.sceneId)).size, 9);
  const ids = content.scenes.flatMap(scene => scene.regions.map(region => region.id));
  assert.equal(ids.length, 36);
  assert.equal(new Set(ids).size, 36);
  const attrs = attributeIndex(framework);
  for (const scene of content.scenes) {
    assert.equal(scene.regions.length, 4);
    assert.equal(scene.fictional, true);
    assert.ok(["draft", "review", "approved", "retired"].includes(scene.reviewStatus));
    assert.ok(Number.isInteger(scene.version));
    for (const region of scene.regions) {
      const { x, y, w, h } = region.shape;
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1 && y + h <= 1, region.id);
      assert.ok(region.attributeRefs.length && region.attributeRefs.every(code => attrs.has(code)), region.id);
      for (const field of ["basis", "sourceRef", "explanation", "practiceAction", "textAlternative", "label"]) assert.ok(region[field], `${region.id}.${field}`);
      assert.ok("pageRef" in region, `${region.id}.pageRef`);
      assert.deepEqual(region.choices.map(choice => choice.id), CHOICE_IDS);
    }
  }
});

test("승인 필수 검증은 draft 콘텐츠를 거부한다", () => {
  const errors = validateContent(content, framework, { requireApproved: true });
  assert.equal(errors.length, content.scenes.filter(scene => scene.reviewStatus !== "approved").length);
  assert.ok(errors.every(message => message.includes("승인")));
  const approved = clone(content);
  approved.scenes.forEach(scene => { scene.reviewStatus = "approved"; });
  assert.deepEqual(validateContent(approved, framework, { requireApproved: true }), []);
});

test("선택 전 공개 장면에는 해석·해설·속성·실천·역할 시나리오가 없다", () => {
  const hidden = ["interpretation", "explanation", "attributeRefs", "practiceAction", "roleScenario", "reflectionPrompt", "basis", "sourceRef", "pageRef"];
  for (const scene of content.scenes) {
    const view = publicScene(scene);
    const text = JSON.stringify(view);
    for (const region of view.regions) {
      assert.deepEqual(Object.keys(region).sort(), ["choices", "id", "label", "number", "shape", "textAlternative"]);
      for (const key of hidden) assert.equal(key in region, false, `${region.id}.${key}`);
    }
    for (const region of scene.regions) {
      assert.equal(text.includes(region.explanation), false);
      assert.equal(text.includes(region.practiceAction), false);
      if (region.roleScenario) assert.equal(text.includes(region.roleScenario.text), false);
    }
  }
});

test("검증기는 주입한 결함(중복 ID, 경계 밖 좌표, 미등록 속성, 레이블의 분류어)을 잡는다", () => {
  const cases = [
    [c => { c.scenes[0].regions[1].id = c.scenes[0].regions[0].id; }, /중복/],
    [c => { c.scenes[1].regions[0].shape.x = 0.9; }, /경계/],
    [c => { c.scenes[1].regions[2].shape.h = -0.1; }, /경계/],
    [c => { c.scenes[2].regions[3].attributeRefs = ["ZZ9"]; }, /알 수 없는 속성/],
    [c => { c.scenes[0].regions[0].label = "개선 기회가 보이는 자리"; }, /분류나 정답/],
    [c => { c.scenes[0].regions[2].textAlternative = "정답은 실천입니다"; }, /분류나 정답/],
    [c => { delete c.scenes[0].regions[0].pageRef; }, /pageRef/],
    [c => { c.scenes[0].regions.pop(); }, /영역 수/],
    [c => { c.scenes[0].fictional = false; }, /fictional/],
    [c => { c.scenes[4].sceneId = c.scenes[1].sceneId; }, /sceneId 중복/],
    [c => { c.scenes[5].regions.push(structuredClone(c.scenes[5].regions[0])); }, /영역 수/],
    [c => { c.scenes = c.scenes.slice(0, 2); }, /장면 수가 3개보다 적음/],
  ];
  for (const [inject, pattern] of cases) {
    const broken = clone(content);
    inject(broken);
    const errors = validateContent(broken, framework);
    assert.ok(errors.some(message => pattern.test(message)), `${pattern}: ${errors.join(" | ")}`);
  }
  const shortFramework = clone(framework);
  shortFramework.principles[0].attributes.pop();
  assert.ok(validateContent(content, shortFramework).some(message => message.includes("40")));
});

test("선택은 고정되고 재시작은 초기화하며 진행률을 센다", () => {
  const [scene] = content.scenes;
  let progress = createProgress(content.contentVersion);
  progress = choose(progress, content, scene.sceneId, scene.regions[0].id, "practice");
  const fixed = choose(progress, content, scene.sceneId, scene.regions[0].id, "opportunity");
  assert.equal(fixed, progress);
  assert.equal(fixed.choices[scene.regions[0].id], "practice");
  assert.equal(choose(progress, content, scene.sceneId, "no-such-region", "practice"), progress);
  assert.equal(choose(progress, content, scene.sceneId, scene.regions[1].id, "answer"), progress);
  assert.deepEqual(sceneProgress(progress, scene), { done: 1, total: 4, complete: false });
  assert.deepEqual(overallProgress(progress, content), { done: 1, total: 36 }, "whole pool by default");
  assert.deepEqual(overallProgress(progress, content, setScenes(content, catalog, "spot-daily-3")), { done: 1, total: 12 });
  assert.deepEqual(overallProgress(progress, content, setScenes(content, catalog, "spot-field-3")), { done: 0, total: 12 });
  const fresh = restart({ ...progress, lastSet: "spot-field-3" });
  assert.deepEqual(fresh, { ...createProgress(content.contentVersion), lastSet: "spot-field-3" }, "restart clears choices, keeps the open set");
});

test("카탈로그: 네 묶음 모두 있는 장면 정확히 3개, 같은 판본; 묶음 장면은 카탈로그 순서", () => {
  assert.deepEqual(validateCatalog(catalog, content), []);
  assert.deepEqual(catalog.catalog.map(entry => entry.contentId), ["spot-daily-3", "spot-field-3", "spot-voice-3", "spot-lead-3"]);
  for (const entry of catalog.catalog) {
    const scenes = setScenes(content, catalog, entry.contentId);
    assert.equal(scenes.length, SCENES_PER_SET);
    assert.deepEqual(scenes.map(scene => scene.sceneId), entry.sceneIds);
  }
  assert.deepEqual(setScenes(content, catalog, "no-such-set").map(scene => scene.sceneId), content.scenes.slice(0, 3).map(scene => scene.sceneId), "unknown set falls back to the first three scenes");
  // Every scene of the pool is in at least one class set.
  const used = new Set(catalog.catalog.flatMap(entry => entry.sceneIds));
  for (const scene of content.scenes) assert.ok(used.has(scene.sceneId), `${scene.sceneId} in no set`);
});

test("카탈로그 검증기는 잘못된 묶음(장면 수, 중복, 없는 장면, 판본, contentId 중복, 빈 목록)을 잡는다", () => {
  const cases = [
    [c => { c.catalog[0].sceneIds = ["office", "meeting"]; }, /장면 수가 3이 아님/],
    [c => { c.catalog[0].sceneIds = ["office", "meeting", "learning", "handover"]; }, /장면 수가 3이 아님/],
    [c => { c.catalog[1].sceneIds = ["handover", "breakroom", "handover"]; }, /두 번/],
    [c => { c.catalog[2].sceneIds = ["meeting", "breakroom", "plant-floor"]; }, /없는 장면 plant-floor/],
    [c => { c.catalog[1].contentVersion = "0.12.0-draft.2"; }, /contentVersion/],
    [c => { c.catalog[2].contentId = "spot-daily-3"; }, /contentId 중복/],
    [c => { delete c.catalog[0].title; }, /title/],
    [c => { c.catalog[0].reviewStatus = "ok"; }, /reviewStatus/],
    [c => { c.catalog[0].fictional = false; }, /fictional/],
    [c => { c.catalog[0].activityMinutes = [3, 2]; }, /activityMinutes/],
    [c => { c.catalog = []; }, /비어/],
  ];
  for (const [inject, pattern] of cases) {
    const broken = clone(catalog);
    inject(broken);
    const errors = validateCatalog(broken, content);
    assert.ok(errors.some(message => pattern.test(message)), `${pattern}: ${errors.join(" | ")}`);
  }
  assert.ok(validateCatalog(null, content).length);
});

test("해설은 fit 안내만 고르고 정답·점수 표현이 없다", () => {
  const region = content.scenes[0].regions[0];
  const main = revealRegion(region, region.interpretation.primary, framework);
  assert.equal(main.fit, "main");
  assert.ok(main.attributes.every(a => a.nameKo && a.principleNameKo));
  const other = CHOICE_IDS.find(id => id !== region.interpretation.primary);
  assert.ok(["also", "different"].includes(revealRegion(region, other, framework).fit));
  for (const text of Object.values(fitMessage)) assert.doesNotMatch(text, /정답|오답|점수|순위|틀렸/);
});

test("저장·불러오기는 미등록 영역·잘못된 선택·다른 판본을 버린다", () => {
  const storage = memoryStorage();
  const [scene] = content.scenes;
  const newRegion = content.scenes[5].regions[2];
  const progress = { contentVersion: content.contentVersion, lastScene: scene.sceneId, lastSet: "spot-field-3", choices: { [scene.regions[0].id]: "opportunity", ghost: "practice", [scene.regions[1].id]: "correct", [newRegion.id]: "practice" } };
  assert.equal(saveProgress(storage, progress), true);
  const expected = { contentVersion: content.contentVersion, lastScene: scene.sceneId, lastSet: "spot-field-3", choices: { [scene.regions[0].id]: "opportunity", [newRegion.id]: "practice" } };
  assert.deepEqual(loadProgress(storage, content, catalog), expected, "choices of every set are kept, per region id");
  assert.deepEqual(loadProgress(storage, content), { ...expected, lastSet: null }, "no catalog: the set is not trusted");
  const gone = memoryStorage(JSON.stringify({ ...progress, lastSet: "spot-retired-3" }));
  assert.equal(loadProgress(gone, content, catalog).lastSet, null, "a set no longer in the catalog is dropped");
  const old = memoryStorage(JSON.stringify({ ...progress, contentVersion: "0.0.1" }));
  assert.deepEqual(loadProgress(old, content), createProgress(content.contentVersion));
  assert.deepEqual(loadProgress(memoryStorage("{"), content), createProgress(content.contentVersion));
  assert.equal(saveProgress({ setItem: () => { throw new Error("blocked"); } }, progress), false);
});

test("hitRegion은 정규화 좌표로 영역을 찾고 빈 곳은 undefined", () => {
  for (const scene of content.scenes) {
    for (const region of scene.regions) {
      const { x, y, w, h } = region.shape;
      assert.equal(hitRegion(scene.regions, x + w / 2, y + h / 2)?.id, region.id);
    }
  }
  assert.equal(hitRegion(content.scenes[0].regions, 0.001, 0.999), undefined);
  const nested = [{ id: "big", shape: { x: 0, y: 0, w: 1, h: 1 } }, { id: "small", shape: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 } }];
  assert.equal(hitRegion(nested, 0.5, 0.5).id, "small");
});

test("저장값 choices:null도 예외 없이 새 진행으로 복구한다", () => {
  const storage = memoryStorage(JSON.stringify({ contentVersion: content.contentVersion, choices: null }));
  assert.deepEqual(loadProgress(storage, content), createProgress(content.contentVersion));
});

test("콘텐츠 풀이 10개 원칙 40개 속성을 모두 한 번 이상 다룬다", () => {
  const used = new Set(content.scenes.flatMap(scene => scene.regions.flatMap(region => region.attributeRefs)));
  const all = framework.principles.flatMap(principle => principle.attributes.map(attribute => attribute.code));
  assert.equal(all.length, 40);
  assert.deepEqual(all.filter(code => !used.has(code)), [], "every attribute appears in at least one region");
});

test("공식 원칙 문장과 속성 정의가 모두 있고, 공개 해설에 속성 정의가 함께 나온다", () => {
  for (const principle of framework.principles) {
    assert.ok(principle.statementKo?.length > 10, principle.code);
    for (const attribute of principle.attributes) assert.ok(attribute.definitionKo?.length > 10, attribute.code);
  }
  const region = content.scenes[0].regions[0];
  const info = revealRegion(region, region.interpretation.primary, framework);
  assert.ok(info.attributes.every(attr => attr.definitionKo && attr.nameKo));
});
