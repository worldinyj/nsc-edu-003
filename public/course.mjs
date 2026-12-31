export const classroomOrigin = "https://culture-spot.ai.studio";
export const contentEdition = "0.9.0";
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

export const followUpCases = {
  briefing: {
    title: "같은 자료를 보고 있는지 확인하기",
    situation: "모의 작업 전 브리핑에서 팀원이 서로 다른 두 교육용 자료를 펼쳤습니다. 제목은 같지만 후속 확인란의 문구가 다릅니다.",
    turns: [
      ["발견한 사람", "그림에서 본 행동 한 가지와 가상 자료에서 발견한 차이를 따로 말하고, 어떤 정보를 대조할지 물어보세요."],
      ["브리핑 진행자", "누가 공식 경로에서 자료를 확인할지 정하세요. 확인 결과가 나오면 팀이 같은 내용을 이해했는지 어떻게 확인할지도 말해보세요."],
    ],
    example: "그림에서 두 사람이 자료를 함께 보고 있습니다. 가상 자료 두 장의 후속 확인란 문구가 다릅니다. 제가 공식 자료의 판본과 적용 범위를 대조하겠습니다. 결과를 함께 본 뒤, 각자 확인할 항목을 자기 말로 설명해 주세요.",
    criteria: ["그림에서 본 행동과 가상 자료의 차이를 구분한다.", "대조할 근거와 확인할 사람을 지정한다.", "되말하기로 공통 이해를 확인한다."],
  },
  handover: {
    title: "확인 중인 일을 다음 교대에 넘기기",
    situation: "교육용 브리핑 자료의 판본 차이는 확인했습니다. 후속 확인란의 문구를 오늘 사례에 어떻게 적용할지는 다음 교육 교대가 시작될 때까지 확인 중입니다.",
    turns: [
      ["인계자", "무엇을 확인했고 무엇이 남았는지 먼저 말하세요. 남은 일을 누가 언제 확인하고 어디에 남길지 정해 전달하세요."],
      ["인수자", "인계받은 항목을 자기 말로 되짚으세요. 약속한 시점까지 근거가 나오지 않으면 어떤 상태로 기록할지도 확인하세요."],
    ],
    example: "판본 차이는 확인했고 적용 범위는 확인 중입니다. 제가 다음 교육 브리핑 전까지 관리 기록을 대조해 교대 노트에 남기겠습니다. 그때까지 확인되지 않으면 ‘확인 중’을 유지하고 다음 확인 시점을 공유하겠습니다.",
    criteria: ["확인된 내용과 미확인 항목을 구분한다.", "담당·시점·기록 위치를 전달한다.", "확인 지연 시 표시할 상태와 후속 안내를 합의한다."],
  },
  "raising-concerns": {
    title: "답을 기다리는 동료에게 중간 회신하기",
    situation: "교육 교대 기록의 후속 확인란이 비어 있습니다. 처음 우려를 낸 동료에게는 ‘확인 중’이라는 답만 전달됐고, 약속했던 회신 시점이 다가옵니다.",
    turns: [
      ["우려를 제기한 사람", "어떤 기록이 빠졌는지와 왜 확인이 필요한지 말하세요. 다음 회신에서 알고 싶은 정보도 질문하세요."],
      ["회신 담당자", "우려를 한 문장으로 되짚고, 현재 확인된 사실과 아직 비교 중인 자료를 나눠 말하세요. 다음 회신 시점과 경로를 알려주세요."],
    ],
    example: "후속 확인란이 비어 있어 다음 교대가 확인 상태를 알기 어렵다는 우려로 이해했습니다. 빈칸은 확인했고 누락 경위는 기록 원본과 메모를 대조 중입니다. 내일 교육 시작 전에 합의한 경로로 확인 결과나 진행 상황을 알려드리겠습니다.",
    criteria: ["제기된 쟁점을 상대가 확인할 수 있도록 되짚는다.", "확인된 사실과 진행 중인 확인을 구분한다.", "다음 회신 시점과 경로를 제시한다."],
  },
  "operating-experience": {
    title: "조치 완료와 개선 효과를 각각 확인하기",
    situation: "가상 학습 회의에서 후속 확인란을 보완한 양식을 배포했습니다. 토론에 제출된 기록에는 일부 빈칸이 남아 있고, 어떤 판본을 썼는지는 기록마다 다릅니다.",
    turns: [
      ["사례 검토자", "지금 확인된 사실과 아직 검증하지 못한 설명을 하나씩 고르세요. 어떤 자료가 나오면 자신의 설명을 수정할지도 말하세요."],
      ["후속 확인 담당자", "배포 사실을 확인할 자료와 누락이 줄었는지 확인할 자료를 각각 정하세요. 비교할 기록의 조건과 개선이 부족할 때의 다음 행동을 합의하세요."],
    ],
    example: "빈칸이 남았다는 사실은 확인됐고, 새 양식이 쓰이지 않았다는 설명은 아직 가설입니다. 배포 이력으로 조치 완료를 확인하고, 같은 유형의 교육 교대 기록에서 변경 전후 누락 건수와 전체 건수를 비교하겠습니다. 누락이 계속되면 사용 판본과 작성 과정을 다시 살피겠습니다.",
    criteria: ["사실과 가설을 구분하고 가설을 바꿀 증거를 제시한다.", "배포 기록과 누락률 자료를 분리한다.", "비교 조건과 효과가 부족할 때의 대응을 정한다."],
  },
};

export function roleRoute(sceneId, role) {
  return `#role-${sceneId}-${role + 1}`;
}

export function readRoleRoute(hash) {
  const match = /^#role-([a-z-]+)-([12])$/.exec(hash);
  if (!match || !Object.hasOwn(followUpCases, match[1])) return null;
  return { sceneId: match[1], role: Number(match[2]) - 1 };
}

export function normalizeGroupCounts(saved, criterionCount) {
  const validCount = value => Number.isInteger(value) && value > 0 ? Math.min(value, 99) : 0;
  const total = validCount(saved?.total);
  const counts = Array.from({ length: criterionCount }, (_, i) =>
    Math.min(total, validCount(saved?.counts?.[i])));
  return { total, counts };
}
