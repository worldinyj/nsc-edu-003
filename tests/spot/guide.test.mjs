// Facilitator guide generator (scripts/spot-facilitator-guide.mjs): runs, covers every region, keeps the draft notice,
// and matches the committed docs/spot/FACILITATOR_GUIDE.md so the doc cannot go stale.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const url = path => new URL(`../../${path}`, import.meta.url);
const content = JSON.parse(readFileSync(url("content/scenes.json"), "utf8"));
const generate = () => execFileSync(process.execPath, [fileURLToPath(url("scripts/spot-facilitator-guide.mjs"))], { encoding: "utf8" });

test("강사 안내서 생성: 실행되고 가상 초안 안내가 맨 위에 있음", () => {
  const guide = generate();
  assert.match(guide, /^# CULTURE SPOT SP 강사 진행 안내서/);
  const head = guide.split("## 30분 수업 흐름")[0];
  assert.match(head, /가상 초안 — 전문가 검토 전/);
  assert.match(head, /교육생이 선택을 제출하기 전에는/);
  assert.ok(head.includes(content.notice));
});

test("강사 안내서: 12개 영역과 각 영역의 토론 질문·작은 실천을 모두 담음", () => {
  const guide = generate();
  const regions = content.scenes.flatMap(scene => scene.regions);
  assert.equal(regions.length, 12);
  for (const region of regions) {
    assert.ok(guide.includes(`(${region.id})`), `${region.id} 없음`);
    assert.ok(guide.includes(region.reflectionPrompt), `${region.id} 토론 질문 없음`);
    assert.ok(guide.includes(region.practiceAction), `${region.id} 작은 실천 없음`);
    for (const code of region.attributeRefs) assert.ok(guide.includes(code), `${region.id} 속성 ${code} 없음`);
  }
  assert.match(guide, /최소 인원 5명/);
  assert.match(guide, /최소 칸 3명/);
});

test("강사 안내서: 저장소의 docs/spot/FACILITATOR_GUIDE.md와 같음 (npm run spot:facilitator-guide)", () => {
  assert.equal(readFileSync(url("docs/spot/FACILITATOR_GUIDE.md"), "utf8"), generate());
});
