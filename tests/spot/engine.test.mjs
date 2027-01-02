// CULTURE SPOT SP · engine and content checks (track C). Synthetic/fictional draft content only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  CHOICE_IDS, ROLE_TAGS, STORAGE_KEY, attributeIndex, choose, createProgress, fitMessage, hitRegion,
  loadProgress, overallProgress, publicScene, restart, revealRegion, saveProgress, sceneProgress, validateContent,
} from "../../public/spot/spot-engine.mjs";

const read = name => JSON.parse(readFileSync(new URL(`../../content/${name}`, import.meta.url), "utf8"));
const framework = read("framework.json");
const content = read("scenes.json");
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

test("콘텐츠는 3장면×4영역, 고유 ID, 0~1 좌표, 알려진 속성, 검토·근거 필드를 갖는다", () => {
  assert.deepEqual(validateContent(content, framework), []);
  assert.equal(content.scenes.length, 3);
  const ids = content.scenes.flatMap(scene => scene.regions.map(region => region.id));
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids).size, 12);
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
  assert.deepEqual(overallProgress(progress, content), { done: 1, total: 12 });
  const fresh = restart(progress);
  assert.deepEqual(fresh, createProgress(content.contentVersion));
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
  const progress = { contentVersion: content.contentVersion, lastScene: scene.sceneId, choices: { [scene.regions[0].id]: "opportunity", ghost: "practice", [scene.regions[1].id]: "correct" } };
  assert.equal(saveProgress(storage, progress), true);
  assert.deepEqual(loadProgress(storage, content), { contentVersion: content.contentVersion, lastScene: scene.sceneId, choices: { [scene.regions[0].id]: "opportunity" } });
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
