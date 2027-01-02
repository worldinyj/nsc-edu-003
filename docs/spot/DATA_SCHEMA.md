# CULTURE SPOT SP 콘텐츠 스키마

게임 입력은 `content/*.json`, 검토 자료는 Markdown으로 분리한다. 검증은 `validateContent()`(엔진)와 `npm run lint`.

## framework.json
`{frameworkId, version, source, officialTextVerified, officialTextCheck, principles[10]{code,nameKo,nameEn,statementKo,attributes[]{code,nameKo,definitionKo}}, roles[4]{tag,nameKo}, roleGuidanceStatus}` — PA3 QA4 CO4 LA8 DM3 WE4 CL4 PI4 RC2 WP4 = 40. 사용자 제공 요약 색인. 2027-01-02 사용자가 보낸 공식 원문과 코드·이름·순서·영문명을 대조해 모두 일치(`officialTextVerified:true`). 1월 2일 Robert가 근거문서는 공개자료라고 확인해, 원칙 문장(`statementKo`)과 속성 정의(`definitionKo`)를 공식 원문 그대로 넣었다. 직급별 행동규범 전문은 아직 넣지 않았다.

## scenes.json
```
{ schemaVersion:1, contentVersion:"0.12.0-draft.2", frameworkRef, notice,
  scenes[3]: { sceneId, version, title, summary, fictional:true, roleTags[], art, artAlt,
               reviewStatus: draft|review|approved|retired,
    regions[4]: { id, number(1..4), shape:{type:"rect", x,y,w,h ∈ [0,1], x+w≤1, y+h≤1},
                  label, textAlternative,                 ← 선택 전 공개
                  choices:[practice(안전문화 실천), opportunity(개선 기회)],
                  interpretation:{primary, alsoReasonable[]}, attributeRefs[],
                  explanation, practiceAction, reflectionPrompt,
                  roleScenario:{tag∈roleTags, kind:"fictional-role-scenario", text},
                  basis: source-fact|educational-inference|fictional-example,
                  sourceRef, pageRef(원문 사실이면 필수) } } }
```
검증 규칙(`validateContent`): 장면 풀 3개 이상·장면마다 정확히 4영역, 장면·영역 ID 고유, 좌표 경계, 속성 참조 존재, 선택지 순서, 해석 값, 역할 태그, 공개 필드(label·textAlternative)에 분류·정답 표현 금지, `requireApproved`이면 approved 아닌 장면 거부.

## catalog.json
`{schemaVersion, catalog[]{contentId, title, sceneIds, contentVersion, reviewStatus, activityMinutes, fictional}}`

검증 규칙(`validateCatalog`, 서버 시작·`npm run lint`): 항목 1개 이상, contentId 고유, title 있음, sceneIds는 풀에 있는 장면 정확히 3개·중복 없음, contentVersion은 scenes.json과 같음, reviewStatus 값, fictional=true, activityMinutes는 [최소, 최대] 양의 정수. 한 세션(수업)과 혼자 탐색의 묶음 하나가 장면 3개(영역 12개)다. 혼자 탐색 진행은 영역 id별로 저장되어 같은 장면이 든 다른 묶음에서도 이어지고, 마지막으로 연 묶음(`lastSet`)을 기억한다.

## demo.json
`{synthetic:true, notice, participants, responses{regionId:{practice,opportunity}}, notes}` — 합성 데이터. 숨김 규칙 확인용 사례(office-r4 희소 칸, meeting-r4 소수 응답) 포함.
