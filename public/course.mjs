export const classroomOrigin = "https://culture-spot.ai.studio";
export const contentEdition = "0.12.0";
export const referenceSources = {
  commonLanguage: { title: "NRC · NUREG-2165, Safety Culture Common Language (2014)", url: "https://www.nrc.gov/reading-rm/doc-collections/nuregs/staff/sr2165/index" },
  concerns: { title: "NRC · Safety Conscious Work Environment", url: "https://www.nrc.gov/facilities-safety/safety-culture/safety-conscious-work-environment" },
};
export const conceptNames = {
  "CL.1": "Operating Experience",
  "CO.1": "Work Process Communications",
  "CO.3": "Free Flow of Information",
  "LA.7": "Constant Examination",
  "PI.2": "Evaluation",
  "PI.3": "Resolution",
  "QA.2": "Challenge the Unknown",
  "QA.3": "Challenge Assumptions",
  "RC.1": "Safety-Conscious Work Environment Policy",
  "RC.2": "Alternate Process for Raising Concerns",
  "WE.2": "Opinions are Valued",
  "WP.3": "Documentation",
};
export const editorialStatus = "pilot-review-pending";

export const courseContents = {
  briefing: {
    goal: "작업 전 설명에서 확인한 사실과 추정을 구분하고, 서로의 이해를 확인할 질문을 만든다.",
    debrief: "다음 브리핑에서 서로의 이해를 확인할 질문을 한 문장으로 작성하세요.",
    source: "NSC Academy 작업 전 브리핑 가상 시나리오",
    references: ["commonLanguage"],
    artwork: "ImageGen 가상 교육 삽화 · 제작 기록 docs/ART.md",
  },
  handover: {
    goal: "인수인계에서 확인된 상태와 남은 일을 구분하고, 후속 확인의 근거·담당·시점을 전달한다.",
    debrief: "확인된 내용, 남은 항목, 담당과 시점이 들어간 교대 기록을 한 줄로 남겨보세요.",
    source: "NSC Academy 교대 인수인계 가상 시나리오",
    references: ["commonLanguage"],
    artwork: "ImageGen 가상 교육 삽화 · 제작 기록 docs/ART.md",
  },
  "raising-concerns": {
    goal: "동료의 우려를 되짚고, 대조할 근거와 다음 회신 시점·경로를 설명한다.",
    debrief: "접수한 우려에 대해 확인된 내용, 남은 내용, 다음 연락을 20초 안에 말해보세요.",
    source: "NSC Academy 우려 제기와 답변 가상 시나리오",
    references: ["commonLanguage", "concerns"],
    artwork: "ImageGen 가상 교육 삽화 · 제작 기록 docs/ART.md",
  },
  "operating-experience": {
    goal: "확인된 사실과 가설을 구분하고, 조치 완료와 재발방지 효과를 각각 설명한다.",
    debrief: "자신의 조치안에 완료 증거와 효과 확인 증거를 하나씩 붙여보세요.",
    source: "NSC Academy 운전경험 학습 회의 가상 시나리오",
    references: ["commonLanguage"],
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

export const sceneAssessments = {
  briefing: {
    situation: "가상 작업 전 브리핑에서 화면 표지에는 3판, 탁자의 인쇄물에는 2판이 표시되어 있습니다. 어느 자료가 이번 작업에 적용되는지는 아직 확인하지 못했습니다.",
    criteria: [
      { label: "관찰", prompt: "직접 확인한 사실과 아직 모르는 점을 나누어 쓰세요.",
        partial: "두 자료의 표시가 다르다고 하거나 적용 판본이 미확인이라고만 말한다.",
        complete: "화면 3판과 인쇄물 2판을 비교해 말하고, 적용 판본은 미확인이라고 구분한다." },
      { label: "근거 확인", prompt: "사본이 서로 다를 때 어떤 기록에서 무엇을 확인하겠습니까?",
        partial: "공식 자료를 찾아본다고만 말한다.",
        complete: "공식 문서 목록 또는 관리 원문에서 번호·판본과 이번 작업에 적용되는 범위를 확인한다." },
      { label: "현장 적용", prompt: "확인 결과를 팀에 어떻게 공유하고 이해 여부를 확인하겠습니까? 그 방법을 고른 이유도 쓰세요.",
        partial: "팀에 공유하거나 되말하기를 요청하지만, 방법을 고른 이유는 설명하지 않는다.",
        complete: "확인된 판본과 적용 항목을 공유하고 팀원의 되말하기를 요청한다. 되말하기로 이해 차이를 확인할 수 있다고 설명한다." },
    ],
    example: "화면에는 3판, 인쇄물에는 2판이 적혀 있고 이번 작업의 적용 판본은 미확인입니다. 공식 문서 목록에서 판본과 적용 범위를 확인한 뒤 결과를 팀에 알리겠습니다. 이해가 다른 부분을 찾을 수 있도록 각자 사용할 항목을 자기 말로 설명해 달라고 하겠습니다.",
  },
  handover: {
    situation: "가상 교대 기록의 후속 항목은 ‘확인 중’으로 남아 있습니다. 인계자는 ‘아마 끝났을 것’이라고 말했지만 완료 기록은 제시하지 않았습니다.",
    criteria: [
      { label: "관찰", prompt: "기록에서 확인한 상태와 인계자가 추정한 내용을 구분하세요.",
        partial: "‘확인 중’이거나 완료 증거가 없다고만 말한다.",
        complete: "기록상 상태는 ‘확인 중’이고, 완료됐다는 말은 증거가 제시되지 않은 추정이라고 구분한다." },
      { label: "근거 확인", prompt: "완료 여부를 확인하려면 누구에게 어떤 근거를 요청하겠습니까?",
        partial: "인계자나 담당자에게 다시 묻는다고만 말한다.",
        complete: "기록 담당자에게 해당 항목의 완료 기록과 확인 시점을 요청하고 교대 기록과 대조한다." },
      { label: "현장 적용", prompt: "미확인 항목을 교대 노트에 어떻게 남기겠습니까? 그 기록 방식을 고른 이유를 덧붙이세요.",
        partial: "미확인 상태를 남겼지만 항목·담당·시점이나 그 방식의 이유 중 일부가 빠졌다.",
        complete: "미확인 상태, 확인할 항목, 담당과 다음 확인 시점을 남긴다. 추정이 완료로 전달되거나 후속 확인이 빠지는 일을 줄이기 위해서라고 설명한다." },
    ],
    example: "교대 기록은 ‘확인 중’이며 완료 증거는 아직 없습니다. 담당자에게 완료 기록과 확인 시점을 받아 대조하겠습니다. 교대 노트에는 ‘후속 확인 항목 미확인 · 인수 담당자가 다음 브리핑 전까지 확인’이라고 적겠습니다. 담당과 시점을 남겨 추정이 완료로 전달되거나 확인이 누락되는 일을 줄이겠습니다.",
  },
  "raising-concerns": {
    situation: "가상 교육 교대에서 한 동료가 ‘지난번에 전달한 우려의 답을 아직 받지 못했다’고 말합니다. 접수 목록에는 같은 제목의 항목이 있지만, 그 동료가 제기한 건인지는 확인되지 않았습니다.",
    criteria: [
      { label: "관찰", prompt: "동료가 전한 내용과 목록에서 확인한 내용을 따로 쓰세요.",
        partial: "회신을 받지 못했거나 같은 제목의 항목이 있다고만 말한다.",
        complete: "동료의 미회신 진술과 제목이 같은 목록 항목을 나누고, 같은 건인지 미확인이라고 표시한다." },
      { label: "근거 확인", prompt: "같은 건인지 어떤 정보로 확인하겠습니까?",
        partial: "목록을 다시 확인한다고만 말한다.",
        complete: "접수 시점·참조번호·우려 내용 중 대응 항목을 대조해 같은 건인지 확인한다." },
      { label: "현장 적용", prompt: "아직 결론이 없다면 동료에게 어떻게 중간 회신하겠습니까? 그 대응을 고른 이유도 쓰세요.",
        partial: "확인 중이라고 답하지만 다음 연락 시점·경로나 중간 회신을 하는 이유가 빠졌다.",
        complete: "확인 중인 항목과 다음 회신 시점·경로를 약속한다. 제기자가 확인 상태와 다음 연락을 알 수 있게 하려는 이유를 설명한다." },
    ],
    example: "회신을 받지 못하셨고 같은 제목의 항목이 보이지만 같은 건인지 확인 중입니다. 접수 시점과 항목 내용을 대조해 내일 교육 시작 전까지 합의한 연락 경로로 진행 상황을 알려드리겠습니다. 같은 건인지 단정하지 않으면서 다음 연락을 예측할 수 있게 하려는 대응입니다.",
  },
  "operating-experience": {
    situation: "가상 학습 회의에 개정 양식 배포 기록과 후속 확인란이 비어 있는 교대 기록 세 건이 올라왔습니다. 개정 양식 사용 여부와 변경 전후의 교대 기록 전체 건수는 제시되지 않았습니다.",
    criteria: [
      { label: "관찰", prompt: "확인된 사실과 지금 자료로 결론 내리기 어려운 내용을 구분하세요.",
        partial: "배포 기록과 빈칸 사례만 나열한다.",
        complete: "배포와 빈칸 세 건을 사실로 쓰고, 사용 판본이나 누락 변화는 결론 내릴 수 없다고 설명한다." },
      { label: "근거 확인", prompt: "개정 전후의 누락 변화를 비교하려면 어떤 자료가 더 필요합니까?",
        partial: "개정 전후 기록을 더 모으겠다고만 말한다.",
        complete: "유사한 유형의 교대에서 사용 판본과 변경 전후 누락 건수·전체 건수를 모아 비교한다." },
      { label: "현장 적용", prompt: "조치 완료와 효과는 각각 어떻게 확인하겠습니까? 누락이 계속될 때의 대응과 그 이유도 쓰세요.",
        partial: "완료 증거와 효과 지표 중 하나만 제시하거나, 누락이 계속될 때의 대응 또는 이유가 빠졌다.",
        complete: "배포 이력은 완료, 누락률은 효과의 근거로 쓴다. 누락이 계속되면 적용 문제를 찾기 위해 사용 판본과 실제 기록 과정을 다시 살핀다." },
    ],
    example: "개정 양식 배포와 빈칸 세 건은 확인됐습니다. 배포 이력으로 완료를 확인하고, 같은 유형의 교대 기록에서 판본과 변경 전후 누락률을 대조하겠습니다. 배포만으로 효과를 판단할 수 없으므로, 누락이 이어지면 사용 판본과 실제 기록 과정을 다시 살피겠습니다.",
  },
};
