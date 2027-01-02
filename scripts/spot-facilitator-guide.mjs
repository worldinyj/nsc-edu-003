// Builds the instructor's facilitator guide (Markdown) from content/*.json and the server's suppression defaults.
// Usage: node scripts/spot-facilitator-guide.mjs > docs/spot/FACILITATOR_GUIDE.md
import { readFileSync } from "node:fs";
import { SCENES_PER_SET, attributeIndex, setScenes } from "../public/spot/spot-engine.mjs";

const text = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const read = name => JSON.parse(text(`content/${name}`));
const content = read("scenes.json");
const framework = read("framework.json");
const catalog = read("catalog.json");
const attrs = attributeIndex(framework);
const roles = Object.fromEntries(framework.roles.map(role => [role.tag, role.nameKo]));
const choice = id => (id === "practice" ? "안전문화 실천" : "개선 기회");

// Suppression values come from the classroom server's defaults; the pure aggregate module must agree.
const serverDefault = name => {
  const match = new RegExp(`\\b${name} = (\\d+)`).exec(text("server/spot-server.mjs"));
  if (!match) throw new Error(`server/spot-server.mjs: ${name} 기본값을 찾지 못함`);
  return Number(match[1]);
};
const minGroup = serverDefault("minGroup");
const minCell = serverDefault("minCell");
const retentionMinutes = serverDefault("retentionMinutes");
const aggSource = text("public/spot/spot-aggregate.mjs");
if (!aggSource.includes(`minGroup = ${minGroup}, minCell = ${minCell}`)) {
  throw new Error("server/spot-server.mjs와 public/spot/spot-aggregate.mjs의 숨김 기본값이 다름");
}

// The pool holds every scene; a class (session) uses one catalog set of SCENES_PER_SET scenes.
const scenes = content.scenes;
const regionCount = scenes.reduce((sum, scene) => sum + scene.regions.length, 0);
const sets = catalog.catalog.map(entry => ({ entry, scenes: setScenes(content, catalog, entry.contentId) }));
const setsOf = sceneId => sets.filter(set => set.entry.sceneIds.includes(sceneId)).map(set => set.entry.title);
const minutes = [...new Set(catalog.catalog.map(item => item.activityMinutes?.join("~")).filter(Boolean))];
const exploreMin = 3;
const discussMin = 5;
const lobbyMin = 3;
const closeMin = 30 - lobbyMin - SCENES_PER_SET * (exploreMin + discussMin);

const out = [
  "# CULTURE SPOT SP 강사 진행 안내서",
  "",
  `콘텐츠 판본 ${content.contentVersion} · 틀 ${content.frameworkRef} · 자동 생성(scripts/spot-facilitator-guide.mjs, \`npm run spot:facilitator-guide\`). 게임 입력은 content/scenes.json이다.`,
  "",
  "> **가상 초안 — 전문가 검토 전.** 이 안내서의 장면·해석·속성 연결은 검토 전 가상 교육 자료다. 강사 전용이며, 교육생이 선택을 제출하기 전에는 해석·설명·속성을 보여 주거나 읽어 주지 않는다.",
  ">",
  `> ${content.notice}`,
  "",
  "진행 원칙: 결과는 맞고 틀림이 아니다. 누가 무엇을 골랐는지 묻거나 추측하지 않고, 개인을 평가하지 않는다. 그림 속 인물도 탓하지 않고 \"무엇이 이 행동을 쉽게(어렵게) 만들었을까\"를 함께 본다.",
  "",
  "## 수업 묶음",
  "",
  `장면 풀: 장면 ${scenes.length}개 · 영역 ${regionCount}개. 한 수업(세션)은 아래 묶음 가운데 하나를 골라 장면 ${SCENES_PER_SET}개(영역 ${SCENES_PER_SET * 4}개)를 차례로 다룬다. 강사 콘솔의 "콘텐츠"에서 묶음을 고른다. 혼자 탐색(#play)에서도 같은 묶음을 고를 수 있다.`,
  "",
  "| 묶음 | contentId | 장면(순서대로) | 장면당 활동 시간 | 상태 |",
  "| --- | --- | --- | --- | --- |",
  ...sets.map(({ entry, scenes: list }) => `| ${entry.title} | ${entry.contentId} | ${list.map((scene, i) => `${i + 1}. ${scene.title}`).join(" · ")} | ${entry.activityMinutes ? `${entry.activityMinutes.join("~")}분` : "-"} | ${entry.reviewStatus} |`),
  "",
  "## 30분 수업 흐름",
  "",
  `고른 묶음의 장면 ${SCENES_PER_SET}개 · 영역 ${SCENES_PER_SET * 4}개${minutes.length ? ` · 카탈로그의 장면당 활동 시간 ${minutes.join(", ")}분` : ""}. 아래 시간은 제안이며 인원과 토론 흐름에 맞춰 조절한다. 장면 이름은 위 표의 묶음 순서를 따른다.`,
  "",
  "| 단계 | 시간 | 강사 콘솔(#teach) | 프로젝터(#projector) | 교육생(#join) |",
  "| --- | --- | --- | --- | --- |",
  `| 1. 로비 | ${lobbyMin}분 | 콘텐츠(묶음) 선택 → 세션 만들기 → 참가 코드 확인 | 큰 참가 코드와 참가 인원 | 참가 코드 입력 후 대기 |`,
];
for (let i = 0; i < SCENES_PER_SET; i += 1) {
  out.push(`| ${i + 2}a. 장면 ${i + 1} 탐색 | ${exploreMin}분 | 장면 고르기 → 탐색 시작, 영역별 제출 인원 보기 | 장면 그림과 영역 번호, 늦게 온 사람용 코드 | 영역마다 선택 → 제출(제출 후 고정) |`);
  out.push(`| ${i + 2}b. 장면 ${i + 1} 결과 공개·토론 | ${discussMin}분 | 결과 공개, 익명 집계 미리보기 | 익명 집계(숨김 규칙 적용) | 내가 제출한 영역의 해설 보기 |`);
}
out.push(`| ${SCENES_PER_SET + 2}. 마무리 | ${closeMin}분 | 종료 → 수업 정리 확인, 정리표 내려받기(CSV) | 종료 인사 | 작은 실천 하나 정하기 |`, "");
out.push(`합계 ${lobbyMin + SCENES_PER_SET * (exploreMin + discussMin) + closeMin}분.`, "");

out.push(
  "## 화면별 진행 방법",
  "",
  "- **강사 콘솔 `#teach`**: 강사 토큰(로컬 서버를 켤 때 터미널에 표시, 이 탭에서만 쓰고 저장하지 않음)을 넣고 콘텐츠를 고른 뒤 \"세션 만들기\"를 누른다. 참가 코드, 코드가 든 참가 주소(`#join=코드`), 참가 인원, 진행 단계 버튼(로비 · 탐색 시작 · 결과 공개 · 종료)이 나온다. 탐색 전에 \"탐색할 장면\"을 고른다. 다음 장면은 장면을 바꾸고 다시 \"탐색 시작\"을 누른다. 화면 위쪽의 진행 안내 문장을 그대로 읽어도 된다.",
  "- **프로젝터 `#projector`**: 강사 콘솔의 \"프로젝터 화면 열기\"로 연다. 주소의 `#` 뒤가 사라지면 콘솔에 보이는 프로젝터 키를 직접 넣는다. 개인 응답은 보이지 않고 익명 집계만 보인다. 세션 없이 연습할 때는 \"합성 데모 보기\"로 합성 데이터를 띄워 본다.",
  "- **교육생 `#join`**: 휴대폰에서 참가 주소를 열고 6자리 참가 코드를 넣는다. 탐색 단계에서만 제출할 수 있고, 해설은 강사가 결과를 공개한 뒤 자기가 제출한 영역만 열린다.",
  "- QR은 승인된 운영 환경에서만 그려진다. 지금은 참가 코드와 참가 주소로 안내한다.",
  "- 종료 후에는 단계를 되돌릴 수 없다. \"세션 삭제\"는 세션과 모든 응답을 지우며 되돌릴 수 없다.",
  `- 세션은 서버 기본값으로 ${retentionMinutes}분 뒤 만료된다.`,
  "",
  "## 익명 집계와 숨김 규칙",
  "",
  "서버는 사람별 기록이 아니라 영역별 선택 수만 모은다. 강사 콘솔·프로젝터·정리표(CSV) 어디에도 누가 무엇을 골랐는지는 없다. 적은 수가 특정인을 가리키지 않도록 다음 경우 숫자를 숨긴다(서버 기본값).",
  "",
  `- **최소 인원 ${minGroup}명**: 참가자가 ${minGroup}명보다 적으면 결과 전체를 숨긴다. 한 영역에 응답이 ${minGroup}개보다 적어도 그 영역을 숨긴다.`,
  `- **최소 칸 ${minCell}명**: 한 선택지의 응답이 1~${minCell - 1}명이면 그 영역을 숨긴다(소수 의견을 가리키지 않게).`,
  `- **미응답 보완**: 참가자 중 그 영역에 응답하지 않은 사람이 1~${minCell - 1}명이어도 숨긴다(빠진 사람을 역산하지 않게).`,
  "",
  "화면에서 숨겨진 영역은 \"응답이 적어 숨겼어요\", 정리표 CSV에서는 \"숨김(인원 적음)\"으로 보인다. 숨김은 오류가 아니다. 숫자 대신 \"이 영역은 어떻게 보였나요?\"처럼 손을 들지 않아도 되는 열린 질문으로 이어 간다. 정리표 CSV도 같은 규칙을 따른다.",
  "",
  "## 장면·영역별 토론 안내 (강사 전용)",
  "",
  "교육생이 제출하고 결과를 공개한 뒤에만 사용한다. \"함께 인정\"이 있는 영역은 두 선택 모두 근거가 있으니, 생각이 갈린 이유를 양쪽에서 먼저 들어 본다. 장면 풀 전체를 싣는다. 오늘 고른 묶음의 장면만 보면 된다.",
  "",
);
for (const scene of scenes) {
  out.push(`### ${scene.title} (${scene.sceneId} v${scene.version}) · 상태 ${scene.reviewStatus}`, "");
  out.push(`- 장면 소개(로비·탐색 시작 때 한 문장): ${scene.summary}`);
  out.push(`- 들어 있는 묶음: ${setsOf(scene.sceneId).join(", ") || "없음"}`);
  out.push(`- 역할 태그: ${scene.roleTags.map(tag => `${tag}(${roles[tag]})`).join(", ")}`, "");
  for (const region of scene.regions) {
    const also = region.interpretation.alsoReasonable;
    out.push(`#### ${region.number}. ${region.label} (${region.id})`, "");
    out.push(`- 교육생에게 보이는 설명: ${region.textAlternative}`);
    out.push(`- 주된 해석: ${choice(region.interpretation.primary)}${also.length ? ` · 함께 인정: ${also.map(choice).join(", ")}` : ""}`);
    out.push(`- 속성: ${region.attributeRefs.map(code => `${code} ${attrs.get(code)?.nameKo}`).join(", ")}`);
    out.push(`- 토론 질문: ${region.reflectionPrompt}`);
    out.push(`- 작은 실천: ${region.practiceAction}`);
    out.push(`- 해설 요지: ${region.explanation}`, "");
  }
}
out.push("## 부록: 10원칙 40속성과 장면 지도", "", "원칙마다 공식 문장, 속성마다 공식 정의와 그 속성을 다루는 영역이다. 특정 속성을 중심으로 수업할 때 장면을 고르는 데 쓴다.", "");
const where = new Map();
for (const scene of content.scenes) for (const region of scene.regions) for (const code of region.attributeRefs) {
  if (!where.has(code)) where.set(code, []);
  where.get(code).push(`${scene.title} ${region.number}`);
}
for (const principle of framework.principles) {
  out.push(`### ${principle.code} ${principle.nameKo}`, "", principle.statementKo ? `> ${principle.statementKo}` : "", "");
  for (const attribute of principle.attributes) {
    out.push(`- **${attribute.code} ${attribute.nameKo}**${attribute.definitionKo ? `: ${attribute.definitionKo}` : ""} — 영역: ${(where.get(attribute.code) ?? ["없음"]).join(", ")}`);
  }
  out.push("");
}
out.push(
  "## 마무리",
  "",
  "- 종료를 누르면 강사 콘솔에 장면별 익명 집계가 \"수업 정리\"로 모인다. \"정리표 내려받기 (CSV)\"로 저장할 수 있다(숨김 규칙 그대로).",
  "- 각자 오늘 해 볼 작은 실천 하나를 정하게 한다. 발표는 원하는 사람만 한다.",
  "- 정리표는 수업 개선용이다. 개인이나 부서를 평가하는 자료로 쓰지 않는다.",
  "",
);
process.stdout.write(out.join("\n"));
