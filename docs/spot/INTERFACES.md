# CULTURE SPOT SP 트랙 인터페이스 (v0.12 초안, 리드 고정)

기존 v0.11 운영판(`public/index.html`, `src/`, `public/scenes.mjs`, `public/course.mjs`, `scripts/serve.mjs`)은 수정하지 않는다. SP 트랙은 아래 새 경로에만 추가한다.

## 파일 소유

| 트랙 | 소유 경로 |
| --- | --- |
| 리드·A 콘텐츠 | `content/*.json`, `public/spot/spot-engine.mjs`, `docs/spot/*.md`(TEST_LOG 제외), `scripts/spot-validate.mjs` |
| B 화면 | `public/spot/index.html`, `public/spot/spot.css`, `public/spot/spot-ui.mjs`, `public/spot/assets/*.svg`, `tests/spot/dom.test.mjs` |
| C 서버 | `public/spot/spot-aggregate.mjs`, `server/*.mjs`, `tests/spot/engine.test.mjs`, `tests/spot/aggregate.test.mjs`, `tests/spot/server.test.mjs`, `scripts/spot-lint.mjs`, `docs/spot/TEST_LOG.md` |

`package.json`의 scripts 변경은 리드가 통합 단계에서 한다.

## 콘텐츠 (`content/`)

- `framework.json`: 10원칙·40속성 색인, 역할 태그 4개. `attributeIndex(framework)`로 조회.
- `scenes.json`: `{schemaVersion, contentVersion, frameworkRef, notice, scenes[≥3]}` (장면 풀). 장면은 `{sceneId, version, title, summary, fictional, roleTags, art, artAlt, reviewStatus, regions[4]}`. 영역은 `{id, number, shape:{type:"rect",x,y,w,h}(0~1 정규화), label, textAlternative, choices[practice, opportunity], interpretation:{primary, alsoReasonable[]}, attributeRefs[], explanation, practiceAction, reflectionPrompt, roleScenario:{tag, kind:"fictional-role-scenario", text}, basis, sourceRef, pageRef}`.
- `catalog.json`: 강사와 혼자 탐색이 고르는 수업 묶음. 묶음마다 풀의 장면 정확히 3개(`spot-daily-3`, `spot-field-3`, `spot-voice-3`). `validateCatalog(catalog, content)`, `setScenes(content, catalog, contentId)`.
- `demo.json`: 합성 집계 `{synthetic:true, participants, responses:{regionId:{practice, opportunity}}}`. 실제 응답 아님.

장면 그림은 1200×800 viewBox SVG(`public/spot/assets/{sceneId}.svg`). 영역 좌표는 viewBox 비율이며 SVG 안의 사물·인물은 해당 사각형 안에 그린다.

## 엔진 (`public/spot/spot-engine.mjs`, 순수 함수)

`validateContent(content, framework, {requireApproved})` → 오류 문자열 배열 · `publicScene(scene)` → 선택 전 공개 필드만(id, number, shape, label, textAlternative, choices) · `revealRegion(region, choiceId, framework)` → `{fit: main|also|different, primaryLabel, attributes[{code,nameKo,principle,principleNameKo}], explanation, practiceAction, reflectionPrompt, roleScenario, basis}` · `fitMessage[fit]` · `hitRegion(regions, x, y)` · `createProgress / choose / sceneProgress / overallProgress / restart / saveProgress / loadProgress` (저장 키 `nsc-edu-003.spot.v1`, 선택 고정).

정답·오답·점수·순위 표현을 쓰지 않는다. `fit`은 해석 안내 문구 선택에만 쓴다.

## 집계 (`public/spot/spot-aggregate.mjs`, 트랙 C)

```
aggregate({ participants, responses }, { minGroup = 5, minCell = 3 } = {})
→ { participants: number|null, suppressed: boolean, reason?: "small-group",
    regions: { [regionId]: { shown: boolean, reason?: "sparse-region"|"rare-cell"|"complement",
                             total?: number, practice?: number, opportunity?: number } } }
```

규칙: 참가자 < minGroup이면 전체 숨김(`participants:null`). 영역 응답자 < minGroup → 숨김(sparse-region). 0 < 칸 < minCell → 영역 전체 숨김(rare-cell). 0 < (참가자 − 영역 응답자) < minCell → 영역 전체 숨김(complement). 숨김 영역은 수치를 전혀 담지 않는다. 입력 `responses`는 영역별 선택 건수이며 개인 단위 기록을 받지 않는다.

## 서버 (`server/spot-server.mjs`, 트랙 C, 의존성 없음)

`createSpotServer({ content, framework, demo, mode = "demo", approved = false, instructorToken, now = Date.now, retentionMinutes = 120 })` → `http.Server`. CLI: `node server/spot-server.mjs --port 8740` (기본 127.0.0.1 바인딩, 정적 파일은 `public/spot/`과 `content/` 제공).

JSON API (`/api/spot/...`). 인증 헤더: 강사 `Authorization: Bearer <instructorKey>`, 교육생 `Authorization: Bearer <participantToken>`, 프로젝터 `Authorization: Bearer <projectorKey>`.

| 메서드·경로 | 주체 | 요청 → 응답 |
| --- | --- | --- |
| `GET /api/spot/config` | 누구나 | `{mode, approved, qrAllowed, contentVersion, reviewNotice}` — `qrAllowed`는 `approved && mode==="approved"`일 때만 true |
| `POST /api/spot/sessions` | 강사(`X-Spot-Instructor: <instructorToken>`) | `{contentId}` → `{sessionId, joinCode(6자, 혼동 문자 제외), instructorKey, projectorKey, expiresAt}` |
| `POST /api/spot/join` | 교육생 | `{joinCode}` → `{sessionId, participantToken, contentId, phase, submitted:{regionId:choiceId}}` |
| `GET /api/spot/sessions/:id/state` | 강사·교육생·프로젝터 | `{phase: lobby|explore|reveal|closed, sceneId, participants(강사만), submitted(교육생 본인만)}` |
| `POST /api/spot/sessions/:id/phase` | 강사 | `{phase, sceneId?}` → state |
| `POST /api/spot/sessions/:id/responses` | 교육생 | `{regionId, choiceId}` → 201 `{regionId, choiceId}`; 이미 제출 시 409 `{regionId, choiceId(기존)}`; phase≠explore 시 409 |
| `GET /api/spot/sessions/:id/aggregate` | 강사, 프로젝터(phase=reveal일 때만) | `aggregate()` 결과 |
| `POST /api/spot/sessions/:id/close` | 강사 | 제출 중단, phase=closed |
| `DELETE /api/spot/sessions/:id` | 강사 | 세션·응답 삭제 → 204 |

- 교육생 응답은 명시 제출 시에만 전송한다. 재접속 시 `join` 또는 `state`의 `submitted`를 받아 화면을 복구하며 이전 응답을 자동 재송신하지 않는다.
- 다른 세션의 토큰으로 접근하면 403. 만료·삭제 세션은 404.
- 서버는 영역별 건수와 (참가자 토큰 → 제출 영역 집합)만 메모리에 두며 기기 ID·IP·실명·자유기술을 저장하지 않는다. 보존 시간이 지나면 삭제.
- `mode="demo"`(기본)는 루프백 전용 모의 검증이다. `approved`가 아니면 QR을 만들지 않고, `reviewStatus`가 approved가 아닌 콘텐츠로는 `mode="approved"` 세션을 만들 수 없다(409).

## 화면 (`public/spot/index.html`, 트랙 B)

해시 경로: `#play`(혼자 탐색, 기본) · `#join`(참가 코드 입력) · `#teach`(강사 콘솔) · `#projector`(프로젝터). 프로젝터 키는 해시 `#projector=<key>`로 받되, AI Studio 미리보기에서 해시가 사라질 수 있으므로 키 직접 입력칸도 둔다. 서버가 없으면(정적 미리보기) `#play`와 합성 데모 프로젝터만 동작하고 나머지는 "로컬 서버에서만" 안내를 보인다.

## 통합 때 확정한 보완 (리드)

- 프로젝터 키 문자열은 `<sessionId>.<projectorKey>`이며 `#projector=<그 문자열>` 또는 직접 입력으로 받는다.
- 재접속: `POST /api/spot/join`에 기존 `Authorization: Bearer <participantToken>`을 보내면 같은 토큰과 `submitted`를 돌려준다. 헤더가 없으면 새 익명 참가자다.
- 미인증·위조 토큰은 401, 다른 세션 토큰은 403, 만료·삭제는 404. join 성공은 200.
- `/phase`는 lobby·explore·reveal만 받는다. closed는 `/close`로만, 되돌릴 수 없다.
- 프로젝터 집계는 reveal 단계의 현재 장면 4영역만, 강사는 전체 또는 `?sceneId=`.
- CSP `style-src 'self'`: 화면 코드는 `element.style`과 클래스만 쓴다.
- 수업 모드 교육생 해설은 결과 공개(reveal) 이후 연다. 혼자 탐색(`#play`)은 확정 즉시 연다.
- `GET /api/spot/sessions/:id/reveal?sceneId=` (2027-01-02 추가): 강사는 언제나, 교육생은 reveal 단계의 현재 장면만 해설 필드(interpretation, attributeRefs, explanation, practiceAction, reflectionPrompt, roleScenario, basis, sourceRef, pageRef)를 받는다.
- 이 서버가 내보내는 `/content/scenes.json`은 `publicOnly:true`인 공개 필드 판본이다. 해설은 위 API로만 간다. 서버 화면의 `#play`는 참가 코드 안내로 바뀌고, 혼자 탐색은 정적 미리보기 ZIP에서 한다.
