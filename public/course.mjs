export const classroomOrigin = "https://culture-spot.ai.studio";
export const contentEdition = "0.5.1";
export const editorialStatus = "pilot-review-pending";

export const courseContents = {
  briefing: {
    goal: "관찰한 행동과 근거 없이 추정한 의도를 구분한다.",
    debrief: "다음 브리핑에서 서로의 이해를 확인할 질문을 한 문장으로 작성하세요.",
    source: "NSC Academy 작업 전 브리핑 가상 시나리오",
    artwork: "ImageGen 가상 교육 삽화 · 제작 기록 docs/ART.md",
  },
  handover: {
    goal: "남은 확인 항목과 담당·시점을 인수인계할 수 있다.",
    debrief: "확인된 내용, 남은 항목, 담당과 시점이 들어간 교대 기록을 한 줄로 남겨보세요.",
    source: "NSC Academy 교대 인수인계 가상 시나리오",
    artwork: "ImageGen 가상 교육 삽화 · 제작 기록 docs/ART.md",
  },
  "raising-concerns": {
    goal: "우려를 되짚고 확인 과정과 다음 회신 시점을 설명한다.",
    debrief: "접수한 우려에 대해 확인된 내용, 남은 내용, 다음 연락을 20초 안에 말해보세요.",
    source: "NSC Academy 우려 제기와 답변 가상 시나리오",
    artwork: "ImageGen 가상 교육 삽화 · 제작 기록 docs/ART.md",
  },
  "operating-experience": {
    goal: "확인된 사실, 가설, 조치의 효과를 나누어 판단한다.",
    debrief: "자신의 조치안에 완료 증거와 효과 확인 증거를 하나씩 붙여보세요.",
    source: "NSC Academy 운전경험 학습 회의 가상 시나리오",
    artwork: "ImageGen 가상 교육 삽화 · 제작 기록 docs/ART.md",
  },
};

export const lessonFormats = {
  10: { count: 1, activity: [2, 3, 3, 2] },
  15: { count: 2, activity: [3, 4, 6, 2] },
  30: { count: 4, activity: [5, 8, 12, 5] },
};

export function classroomLink(base, sceneId = "") {
  const link = new URL(base);
  link.search = "";
  link.hash = sceneId ? `classroom-${sceneId}` : "classroom";
  return link.href;
}
