// Builds the Markdown review sheet for content experts from content/*.json (JSON stays the game input).
// Usage: node scripts/spot-review-sheet.mjs > docs/spot/REVIEW_SHEET.md
import { readFileSync } from "node:fs";
import { attributeIndex } from "../public/spot/spot-engine.mjs";

const read = name => JSON.parse(readFileSync(new URL(`../content/${name}`, import.meta.url), "utf8"));
const content = read("scenes.json");
const framework = read("framework.json");
const catalog = read("catalog.json");
const setsOf = sceneId => catalog.catalog.filter(entry => entry.sceneIds.includes(sceneId)).map(entry => `${entry.title}(${entry.contentId})`);
const attrs = attributeIndex(framework);
const roles = Object.fromEntries(framework.roles.map(role => [role.tag, role.nameKo]));
const choice = id => (id === "practice" ? "안전문화 실천" : "개선 기회");
const out = [
  "# CULTURE SPOT SP 콘텐츠 검토표",
  "",
  `콘텐츠 판본 ${content.contentVersion} · 틀 ${content.frameworkRef} · 자동 생성(scripts/spot-review-sheet.mjs). 이 표는 검토용이며 게임 입력은 content/scenes.json이다.`,
  "",
  `> ${content.notice}`,
  "",
  "검토 절차: draft → review → approved → retired. 승인은 검토자가 아래 확인란을 모두 채운 뒤 사용자가 결정한다. 이 문서의 체크만으로 승인되지 않는다.",
  "",
];
for (const scene of content.scenes) {
  out.push(`## ${scene.title} (${scene.sceneId} v${scene.version}) · 상태 ${scene.reviewStatus}`, "", `- 그림 설명: ${scene.artAlt}`, `- 역할 태그: ${scene.roleTags.map(tag => `${tag}(${roles[tag]})`).join(", ")}`, `- 들어 있는 수업 묶음: ${setsOf(scene.sceneId).join(", ") || "없음"}`, "");
  for (const region of scene.regions) {
    out.push(`### ${region.number}. ${region.label} (${region.id})`, "");
    out.push(`- 선택 전 보이는 설명: ${region.textAlternative}`);
    out.push(`- 주된 해석: ${choice(region.interpretation.primary)}${region.interpretation.alsoReasonable.length ? ` · 함께 인정: ${region.interpretation.alsoReasonable.map(choice).join(", ")}` : ""}`);
    out.push(`- 속성: ${region.attributeRefs.map(code => `${code} ${attrs.get(code)?.nameKo}`).join(", ")}`);
    out.push(`- 설명: ${region.explanation}`, `- 작은 실천: ${region.practiceAction}`, `- 성찰 질문: ${region.reflectionPrompt}`);
    out.push(`- 역할 시나리오(${region.roleScenario.tag} ${roles[region.roleScenario.tag]}): ${region.roleScenario.text}`);
    out.push(`- 근거 유형: ${region.basis} · 출처 ${region.sourceRef} · 쪽 ${region.pageRef ?? "없음"}`, "");
    out.push("- [ ] 선택 전 설명에 정답 암시 없음", "- [ ] 해석과 속성 연결이 타당함", "- [ ] 비난·개인 평가 표현 없음", "- [ ] 실제 설비·보안·실명·조직 정보 없음", "- [ ] 작은 실천이 구체적임", "- 검토 의견:", "");
  }
}
process.stdout.write(out.join("\n"));
