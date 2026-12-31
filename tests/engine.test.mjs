import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { hitSpot, loadProgress, loadStudy, percent, saveProgress, saveStudy, storageKey, studyKey } from "../public/engine.mjs";
import { classroomLink, contentEdition, courseContents, editorialStatus, followUpCases, lessonFormats, normalizeGroupCounts, readRoleRoute, roleRoute, sceneAssessments } from "../public/course.mjs";
import { sampleSize, scenes } from "../public/scenes.mjs";

test("각 장면의 고유 식별자, 자산, 좌표, 가상 응답 범위가 유효하다", () => {
  assert.equal(new Set(scenes.map(scene => scene.id)).size, scenes.length);
  assert.equal(sampleSize, 40);
  for (const scene of scenes) {
    assert.ok(existsSync(new URL(scene.image, new URL("../public/", import.meta.url))));
    assert.equal(scene.spots.length, 4);
    assert.equal(new Set(scene.spots.map(spot => spot.id)).size, scene.spots.length);
    for (const spot of scene.spots) {
      assert.ok(0 < spot.x && spot.x < 100 && 0 < spot.y && spot.y < 100);
      assert.ok(spot.rx > 0 && spot.ry > 0);
      assert.ok(Number.isInteger(spot.count) && spot.count >= 0 && spot.count <= sampleSize);
      assert.equal(hitSpot(scene.spots, spot.x, spot.y), spot);
    }
  }
});
test("빈 좌표에는 단서가 없으며 겹치는 영역에서는 가까운 단서가 선택된다", () => {
  assert.equal(hitSpot(scenes[0].spots, 0, 100), undefined);
  const spots = [{ x: 15, y: 20, rx: 8, ry: 6 }, { x: 20, y: 20, rx: 8, ry: 6 }];
  assert.equal(hitSpot(spots, 19, 20), spots[1]);
});
test("복구 시 중복·미등록 단서를 무시하며 스토리지 오류를 처리한다", () => {
  const saved = { briefing: ["listen", "invalid", "listen"], handover: "invalid" };
  let payload;
  saveProgress({ setItem: (key, value) => { assert.equal(key, storageKey); payload = value; } }, saved);
  assert.deepEqual(loadProgress({ getItem: () => payload }, scenes), { briefing: ["listen"], handover: [], "raising-concerns": [], "operating-experience": [] });
  assert.deepEqual(loadProgress({ getItem: () => "{" }, scenes), { briefing: [], handover: [], "raising-concerns": [], "operating-experience": [] });
  assert.doesNotThrow(() => saveProgress({ setItem: () => { throw Error("blocked"); } }, saved));
});
test("가상 응답 비율을 단서별로 계산한다", () => {
  assert.equal(percent(13, 40), 33);
  assert.equal(percent(30, 40), 75);
  assert.equal(percent(40, 40), 100);
});

test("열여섯 단서 각각에 근거 확인, 세 가지 응답과 토론이 있다", () => {
  const lessons = scenes.flatMap(scene => scene.spots.map(spot => spot.lesson));
  assert.equal(lessons.length, 16);
  for (const lesson of lessons) {
    for (const field of ["concept", "check", "situation", "discussion"]) assert.ok(lesson[field].trim());
    assert.equal(lesson.choices.length, 3);
    assert.equal(new Set(lesson.choices.map(([label]) => label)).size, 3);
    assert.ok(lesson.choices[lesson.preferred]);
    for (const [label, explanation] of lesson.choices) assert.ok(label.trim() && explanation.trim());
  }
});

test("기존 두 장면을 마친 기록을 복구하고 새 장면의 진행을 초기화한다", () => {
  const legacy = Object.fromEntries(scenes.slice(0, 2).map(scene =>
    [scene.id, scene.spots.map(spot => spot.id)]
  ));
  const restored = loadProgress({ getItem: () => JSON.stringify(legacy) }, scenes);
  assert.deepEqual(restored, { ...legacy, "raising-concerns": [], "operating-experience": [] });
});

test("v0.3의 탐색 기록 12개를 복구하고 네 번째 장면을 미탐색으로 설정한다", () => {
  const previous = Object.fromEntries(scenes.slice(0, 3).map(scene =>
    [scene.id, scene.spots.map(spot => spot.id)]
  ));
  const restored = loadProgress({ getItem: () => JSON.stringify(previous) }, scenes);
  assert.deepEqual(restored, { ...previous, "operating-experience": [] });
});

test("복습 기록은 유효한 장면과 단서만 복구하고 저장 실패를 알린다", () => {
  let payload;
  const storage = {
    setItem(key, value) { assert.equal(key, studyKey); payload = value; },
    getItem(key) { assert.equal(key, studyKey); return payload; },
  };
  const id = scenes[0].spots[0].id;
  assert.equal(saveStudy(storage, { lastScene: "handover", review: [id, id, "unknown"] }), true);
  assert.deepEqual(loadStudy(storage, scenes), { lastScene: "handover", review: [id], answers: {} });
  assert.deepEqual(loadStudy({ getItem: () => '{"lastScene":"unknown","review":true}' }, scenes),
    { lastScene: null, review: [], answers: {} });
  assert.deepEqual(loadStudy({ getItem: () => { throw Error("blocked"); } }, scenes),
    { lastScene: null, review: [], answers: {} });
  const other = scenes[0].spots[1].id;
  assert.equal(saveStudy(storage, { answers: { [id]: 1, [other]: 9, unknown: 0 } }), true);
  assert.deepEqual(loadStudy(storage, scenes).answers, { [id]: 1 });
  const blocked = { setItem: () => { throw Error("blocked"); } };
  assert.equal(saveStudy(blocked, {}), false);
  assert.equal(saveProgress(blocked, {}), false);
});

test("수업 목표와 출처를 기록하고 탐색 상태 없이 장면을 공유한다", () => {
  assert.deepEqual(Object.keys(courseContents), scenes.map(({ id }) => id));
  assert.match(contentEdition, /^\d+\.\d+\.\d+$/);
  assert.equal(editorialStatus, "pilot-review-pending");
  for (const scene of scenes) {
    assert.ok(scene.alt.trim());
    for (const field of ["goal", "debrief", "source", "artwork"]) assert.ok(courseContents[scene.id][field].trim());
  }
  for (const [minutes, { activity, count }] of Object.entries(lessonFormats)) {
    assert.equal(activity.reduce((sum, value) => sum + value, 0), Number(minutes));
    assert.ok(count <= scenes.length);
  }
  const preview = "https://example.test/lessons/culture-spot/?preview=private#play-briefing";
  assert.equal(classroomLink(preview), "https://example.test/lessons/culture-spot/#classroom");
  assert.equal(classroomLink(preview, "handover"), "https://example.test/lessons/culture-spot/#classroom-handover");
});

test("후속 사례 네 개에 두 역할, 응답 예시와 관찰 가능한 확인 기준이 있다", () => {
  assert.deepEqual(Object.keys(followUpCases), scenes.map(({ id }) => id));
  for (const item of Object.values(followUpCases)) {
    assert.ok(item.title.trim() && item.situation.trim() && item.example.trim());
    assert.equal(item.turns.length, 2);
    assert.equal(new Set(item.turns.map(([role]) => role)).size, 2);
    assert.ok(item.turns.every(([role, task]) => role.trim() && task.trim()));
    assert.equal(item.criteria.length, 3);
    assert.ok(item.criteria.every(criterion => criterion.trim()));
  }
});

test("역할 링크는 등록된 장면과 역할만 열고 발표 집계는 발표 모둠 수를 넘지 않는다", () => {
  for (const sceneId of Object.keys(followUpCases)) {
    for (const role of [0, 1]) assert.deepEqual(readRoleRoute(roleRoute(sceneId, role)), { sceneId, role });
  }
  for (const invalid of ["#role-briefing-9", "#role-unknown-1", "#role-briefing-1?draft=x", "#play-briefing"]) {
    assert.equal(readRoleRoute(invalid), null);
  }
  assert.deepEqual(normalizeGroupCounts({ total: 5, counts: [8, -1, 2] }, 3), { total: 5, counts: [5, 0, 2] });
  assert.deepEqual(normalizeGroupCounts({ total: 130, counts: [100, 2.5, "4"] }, 3),
    { total: 99, counts: [99, 0, 0] });
  assert.deepEqual(normalizeGroupCounts(null, 3), { total: 0, counts: [0, 0, 0] });
});

test("마무리 평가가 네 장면 각각의 관찰, 근거 확인, 현장 적용을 다룬다", () => {
  assert.deepEqual(Object.keys(sceneAssessments), scenes.map(({ id }) => id));
  for (const { situation, criteria, example } of Object.values(sceneAssessments)) {
    assert.ok(situation.trim() && example.trim());
    assert.deepEqual(criteria.map(({ label }) => label), ["관찰", "근거 확인", "현장 적용"]);
    for (const { prompt, partial, complete } of criteria) {
      assert.ok(prompt.trim() && partial.trim() && complete.trim());
      assert.notEqual(partial, complete);
    }
  }
});
