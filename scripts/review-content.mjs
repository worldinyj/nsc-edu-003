import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { scenes, sampleSize } from "../public/scenes.mjs";
import { conceptNames, contentEdition, courseContents, followUpCases, referenceSources, sceneAssessments } from "../public/course.mjs";

const report = new URL("../docs/CONTENT_REGISTER.md", import.meta.url);
const publishedIds = {
  briefing: ["listen", "check", "question", "attention"],
  handover: ["handover-log", "note", "shared-board", "invite"],
  "raising-concerns": ["receive-concern", "check-concern-evidence", "follow-up-reply", "alternate-channel"],
  "operating-experience": ["source-facts", "separate-inference", "action-owner", "effectiveness-review"],
};
assert.deepEqual(Object.keys(publishedIds), scenes.map(({ id }) => id));
for (const records of [courseContents, followUpCases, sceneAssessments]) {
  assert.deepEqual(Object.keys(records), Object.keys(publishedIds));
}

const lines = [
  "# CULTURE SPOT 콘텐츠 검수 원장",
  "",
  `콘텐츠 판본 **${contentEdition}** · 네 장면과 단서 16개 · NSC Academy 가상 교육 사례`,
  "",
  "이 원장은 게임과 인쇄물에 쓰는 원천 데이터로 생성한다. 작성·구조 검수는 NSC Academy 작업본 기준이며 강사 독립 채점과 기관 승인은 별도 기록한다.",
  "",
  "사례, 캐릭터, 응답 수치는 교육용으로 제작했다. NRC 자료는 안전문화 속성의 용어와 의미를 확인하는 참고 자료다. 장면이나 학습 답안을 뒷받침하는 실제 발전소 기록으로 쓰지 않는다.",
  "",
  "## 출처와 판본 관리",
  "",
  ...Object.values(referenceSources).map(source => `- [${source.title}](${source.url})`),
  "- 교육 삽화와 캐릭터는 ImageGen으로 생성한 가상 자산이다. 안내 캐릭터에는 사용자 제공 클레이 이미지의 조형을 참고했다. 실제 기관의 사진이나 기록은 사례 입력으로 사용하지 않았다. 공개용 원화의 제작·이용 경위와 프롬프트는 제작 기록에 남긴다. [제작 기록](ART.md)",
  "- 이전 공개판의 장면·단서 ID와 순서는 고정한다. 이 원장을 생성할 때 기존 ID를 대조한다. 단서 위치와 그림을 바꾸면 모바일에서 해당 위치를 다시 검수한다.",
  "- 내용 변경 시 콘텐츠 판본을 올리고 원장을 다시 생성한다. 같은 빌드의 게임 화면, 교실 공유, 수업 안내·채점지·활동지에 판본이 표시되는지 확인한다. 작성자와 검토자는 [마무리 평가 검수표](ASSESSMENT_REVIEW.md)에 의견과 독립 채점 결과를 기록한다.",
  "",
];

for (const scene of scenes) {
  const course = courseContents[scene.id];
  const assessment = sceneAssessments[scene.id];
  const followUp = followUpCases[scene.id];
  const art = await readFile(new URL(`../public/${scene.image.slice(2)}`, import.meta.url));
  const digest = createHash("sha256").update(art).digest("hex");
  assert.deepEqual(scene.spots.map(({ id }) => id), publishedIds[scene.id], `${scene.id} record compatibility`);
  assert.ok(scene.alt);
  assert.equal(assessment.criteria.length, 3);
  lines.push(
    `## ${scene.title}`, "",
    `- 장면 ID · \`${scene.id}\``,
    `- 학습 목표 · ${course.goal}`,
    `- 가상 사례·학습 문항 출처 · ${course.source}`,
    `- 그림 자산 · \`public/${scene.image.slice(2)}\` · SHA-256 \`${digest}\``,
    `- 그림 대체 텍스트 · ${scene.alt}`,
    `- 개념 연결 · ${course.references.map(key => {
      const source = referenceSources[key];
      return `[${source.title}](${source.url})`;
    }).join(", ")}`,
    "",
  );
  for (const spot of scene.spots) {
    const { lesson } = spot;
    const code = lesson.concept.split(" · ")[0];
    assert.ok(conceptNames[code] && spot.observation && spot.learningPoint && spot.cue, spot.id);
    assert.ok(spot.x >= 0 && spot.x <= 100 && spot.y >= 0 && spot.y <= 100 && spot.rx > 0 && spot.ry > 0, spot.id);
    assert.ok(Number.isInteger(lesson.preferred) && lesson.choices[lesson.preferred]);
    assert.equal(lesson.choices.length, 3);
    lines.push(
      `### ${spot.title} · \`${spot.id}\``, "",
      `- 위치 · ${spot.cue} · 중심 x=${spot.x}%, y=${spot.y}%, 반경 ${spot.rx}% × ${spot.ry}%`,
      `- 관찰한 사실 · ${spot.observation}`,
      `- 학습 포인트 · ${spot.learningPoint}`,
      `- 추가 확인 · ${lesson.check}`,
      `- 공통언어 · ${lesson.concept} (${conceptNames[code]})`,
      `- 가상 표본 선택 · ${spot.count}/${sampleSize}명`,
      `- 관찰 질문 · ${spot.question}`,
      `- 판단 연습 · ${lesson.situation}`,
      ...lesson.choices.map(([answer, feedback], i) => `- 선택 ${i + 1}${i === lesson.preferred ? " (권장 대응)" : ""} · ${answer} 해설 · ${feedback}`),
      `- 토론 질문 · ${lesson.discussion}`,
      "",
    );
  }
  lines.push(
    "### 마무리 평가와 채점 기준", "",
    assessment.situation, "",
    "세 문항 모두 기준에 해당하는 내용이 빠졌거나 무관하면 0점이다. 총점은 0–6점이다.", "",
    ...assessment.criteria.flatMap(criterion => [
      `- ${criterion.label} · ${criterion.prompt}`,
      `  - 1점 · ${criterion.partial}`,
      `  - 2점 · ${criterion.complete}`,
    ]),
    "", `응답 예시 · ${assessment.example}`, "",
    "### 후속 역할 연습", "",
    `- 가상 상황 · ${followUp.situation}`,
    ...followUp.turns.map(([role, prompt]) => `- ${role} · ${prompt}`),
    `- 응답 예시 · ${followUp.example}`,
    ...followUp.criteria.map(criterion => `- 검토 기준 · ${criterion}`), "",
  );
}

lines.push(
  "## 📚 주요 용어 정리", "",
  "- **단서 ID**. 기존 관찰 기록과 복습 목록을 같은 단서에 연결하는 고정 식별자.",
  "- **가상 히트맵**. 수업 토론을 위한 사전 예시 선택 비율.",
  "- **콘텐츠 판본**. 화면, 검수 원장, 인쇄 자료의 교육 콘텐츠가 같은 시점의 것인지 확인하는 값.",
  "",
);
const expected = lines.join("\n");
if (process.argv.includes("--write")) await writeFile(report, expected);
else assert.equal(await readFile(report, "utf8"), expected, "콘텐츠 원장을 갱신하려면 npm run content:review -- --write를 실행하세요.");
console.log(`PASS 콘텐츠 판본 ${contentEdition}, 장면 ${scenes.length}개, 단서 ID 16개, 출처·해설·채점 기준`);
