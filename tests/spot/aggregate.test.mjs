// CULTURE SPOT SP · aggregation suppression (track C). All inputs are synthetic counts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { aggregate, regionCountsFromSubmissions } from "../../public/spot/spot-aggregate.mjs";

const demo = JSON.parse(readFileSync(new URL("../../content/demo.json", import.meta.url), "utf8"));
const numericKeys = ["total", "practice", "opportunity"];
const assertNoNumbers = region => {
  for (const key of numericKeys) assert.equal(key in region, false, key);
  assert.ok(Object.values(region).every(value => typeof value !== "number"));
};

test("참가자가 minGroup 미만이면 전체를 숨기고 participants는 null", () => {
  const result = aggregate({ participants: 4, responses: { a: { practice: 4, opportunity: 0 }, b: { practice: 2, opportunity: 2 } } });
  assert.equal(result.participants, null);
  assert.equal(result.suppressed, true);
  assert.equal(result.reason, "small-group");
  assert.deepEqual(Object.keys(result.regions), ["a", "b"]);
  for (const region of Object.values(result.regions)) { assert.equal(region.shown, false); assertNoNumbers(region); }
  assert.doesNotMatch(JSON.stringify(result), /\d/);
});

test("영역 응답자가 minGroup 미만이면 sparse-region으로 숨긴다", () => {
  const result = aggregate({ participants: 20, responses: { a: { practice: 4, opportunity: 0 } } }, { minGroup: 5, minCell: 3 });
  assert.equal(result.participants, 20);
  assert.deepEqual(result.regions.a, { shown: false, reason: "sparse-region" });
});

test("0보다 크고 minCell보다 작은 칸이 있으면 영역 전체를 rare-cell로 숨긴다", () => {
  const result = aggregate({ participants: 10, responses: { a: { practice: 8, opportunity: 2 }, b: { practice: 10, opportunity: 0 } } });
  assert.deepEqual(result.regions.a, { shown: false, reason: "rare-cell" });
  assert.deepEqual(result.regions.b, { shown: true, total: 10, practice: 10, opportunity: 0 });
});

test("미응답 보완 차이(0 < 참가자−응답자 < minCell)는 complement로 숨긴다", () => {
  const result = aggregate({ participants: 12, responses: { a: { practice: 6, opportunity: 4 }, b: { practice: 5, opportunity: 4 }, c: { practice: 4, opportunity: 4 } } });
  assert.deepEqual(result.regions.a, { shown: false, reason: "complement" }); // 2 missing
  assert.deepEqual(result.regions.b, { shown: true, total: 9, practice: 5, opportunity: 4 }); // 3 missing
  assert.deepEqual(result.regions.c, { shown: true, total: 8, practice: 4, opportunity: 4 });
});

test("숨긴 영역은 수치 필드를 전혀 담지 않고, 참가자보다 많은 응답은 게시하지 않는다", () => {
  const result = aggregate({ participants: 6, responses: { a: { practice: 1, opportunity: 5 }, b: { practice: 3, opportunity: 1 }, c: { practice: 5, opportunity: 5 } } });
  for (const region of Object.values(result.regions)) { assert.equal(region.shown, false); assertNoNumbers(region); }
});

test("경계값: minGroup과 minCell 정확히 같으면 공개된다", () => {
  const result = aggregate({ participants: 5, responses: { a: { practice: 3, opportunity: 0 }, b: { practice: 3, opportunity: 2 } } }, { minGroup: 3, minCell: 2 });
  assert.deepEqual(result.regions.a, { shown: true, total: 3, practice: 3, opportunity: 0 }); // missing 2 == minCell
  assert.deepEqual(result.regions.b, { shown: true, total: 5, practice: 3, opportunity: 2 });
});

test("content/demo.json 합성 집계는 숨김 영역과 공개 영역을 모두 만든다", () => {
  assert.equal(demo.synthetic, true);
  const result = aggregate(demo);
  const regions = Object.values(result.regions);
  const content = JSON.parse(readFileSync(new URL("../../content/scenes.json", import.meta.url), "utf8"));
  assert.equal(regions.length, content.scenes.reduce((sum, scene) => sum + scene.regions.length, 0), "demo numbers for every region of the pool");
  const shown = regions.filter(region => region.shown);
  const hidden = regions.filter(region => !region.shown);
  assert.ok(hidden.length >= 1, "hidden");
  assert.ok(shown.length >= 3, `shown ${shown.length}`);
  hidden.forEach(assertNoNumbers);
  assert.ok(new Set(hidden.map(region => region.reason)).size >= 2);
  for (const region of shown) assert.equal(region.total, region.practice + region.opportunity);
});

test("regionCountsFromSubmissions는 건수만 남기고 토큰을 옮기지 않는다", () => {
  const submissions = new Map([
    ["tokenhash-a", new Map([["r1", "practice"], ["r2", "opportunity"]])],
    ["tokenhash-b", new Map([["r1", "practice"], ["r9", "practice"], ["r2", "answer"]])],
  ]);
  const counts = regionCountsFromSubmissions(submissions, ["r1", "r2"]);
  assert.deepEqual(counts, { r1: { practice: 2, opportunity: 0 }, r2: { practice: 0, opportunity: 1 } });
  assert.doesNotMatch(JSON.stringify(counts), /tokenhash/);
});
