# CULTURE SPOT SP 트랙 테스트 로그 (트랙 C)

> 이 기록은 **로컬 루프백(127.0.0.1)에서 합성 데이터로 실행한 모의 검증**이다. 실제 iOS/Android 기기, 스크린리더, 교실망, QR 실물 인식, 파일럿 인원, 운영 환경 검증이 아니며 운영 승인을 뜻하지 않는다. 테스트의 모든 참가자·응답은 테스트가 만든 합성 토큰이다. 운영 배포: NO-GO.

- 환경: Linux 클라우드 작업 공간, Node v22.24.0, 외부 의존성 설치 없음(Node 내장 모듈만)
- 브랜치: `develop/culture-spot-sp` (커밋 전 작업 트리, 커밋은 리드 담당)
- 콘텐츠: `content/scenes.json` contentVersion `0.12.0-draft.1`, 3장면 모두 `reviewStatus: draft`

## 1. SP 단위·통합 테스트

명령: `node --test tests/spot/engine.test.mjs tests/spot/aggregate.test.mjs tests/spot/server.test.mjs`
시각(UTC): 2027-01-02T07:53:21Z · 종료 코드 0

| 파일 | 테스트 | 통과 | 실패 | 건너뜀 | todo |
| --- | --- | --- | --- | --- | --- |
| engine.test.mjs | 10 | 9 | 0 | 0 | 1 |
| aggregate.test.mjs | 8 | 8 | 0 | 0 | 0 |
| server.test.mjs | 10 | 10 | 0 | 0 | 0 |
| 합계 | 28 | 27 | 0 | 0 | 1 |

todo 1건: 저장값 `{"choices": null}`이면 `loadProgress`가 TypeError를 던진다(`typeof null === "object"` 검사 통과 후 `Object.entries(null)`). 엔진은 리드 소유라 수정하지 않고 todo로 남겨 보고했다.

검증 내용 요약:
- 엔진: 10원칙·40속성(PA3 QA4 CO4 LA8 DM3 WE4 CL4 PI4 RC2 WP4), 역할 태그 4개, 3장면×4영역·고유 ID 12개·0~1 좌표·알려진 속성·basis/sourceRef/pageRef 필드, requireApproved가 draft 거부, publicScene 비노출 필드, 주입 결함 9종 검출, 선택 고정·재시작·진행률, fit 문구에 정답/점수 표현 없음, 저장·복구 시 미등록 영역·다른 판본 제거, hitRegion.
- 집계: small-group 전체 숨김(`participants:null`, 숫자 없음), sparse-region, rare-cell, complement, 경계값, 참가자보다 많은 응답 비공개, 숨김 영역 수치 필드 없음, `content/demo.json` 합성 집계(공개 3, 숨김 9: complement 7·rare-cell 2).
- 서버: 포트 0·주입 시계로 기동. 합성 참가자 8명 전체 흐름(생성→참가→탐색→제출 201→중복 409(기존 선택 반환)→공개→프로젝터 집계), lobby·reveal·closed 제출 거부, 미등록 영역·선택 400, 다른 세션 토큰 403, 토큰 없음/위조 401, 프로젝터 공개 전 403, 교육생 집계 403, 재접속(join·state) 시 제출 내역 복구와 **서버 측 응답 POST 증가 0건**, 종료 후 제출·참가·단계 변경 차단, 삭제 204 후 모든 키 404, 보존 시간 경과 삭제, 참가 시도 분당 20회 제한(429)과 창 경과 후 기록 삭제, demo 모드 `qrAllowed:false`, approved 모드 draft 콘텐츠 세션 409, 합성 승인 사본에서만 201, 4KB 초과 413·JSON 아님 415·깨진 JSON/배열 400, 정적 경로 이탈 10종 404, 보안 헤더(CSP·nosniff·no-referrer)와 API `no-store`.

## 2. SP 린트

명령: `node scripts/spot-lint.mjs`
시각(UTC): 2027-01-02T07:53:21Z · 종료 코드 0 · 출력 `모듈 8개 구문 검사, JSON 4개, 스타일 검사 8개` → 통과 (실패 0)

## 3. 기존 v0.11 테스트 회귀

명령: `npm test` (`node --test tests/engine.test.mjs`)
시각(UTC): 2027-01-02T07:53:22Z · 종료 코드 0 · 12 테스트, 통과 12, 실패 0, 건너뜀 0

## 4. CLI 실제 루프백 HTTP 확인

시각(UTC): 2027-01-02T07:52~07:53Z

```
node server/spot-server.mjs --port <빈 포트>   # 127.0.0.1 고정 바인딩, 강사 토큰은 콘솔에만 출력
curl -s --noproxy 127.0.0.1 http://127.0.0.1:<포트>/api/spot/config
curl -s --noproxy 127.0.0.1 -D - http://127.0.0.1:<포트>/
curl ... -X POST -H "X-Spot-Instructor: <토큰>" -d '{"contentId":"spot-daily-3"}' /api/spot/sessions
curl ... -X POST -d '{"joinCode":"<코드>"}' /api/spot/join
curl ... -H "Authorization: Bearer <instructorKey>" /api/spot/sessions/<id>/state
curl --path-as-is /../package.json, /content/%2e%2e/package.json
curl /content/scenes.json, /assets/guide/dori-poses.webp
curl -X DELETE /api/spot/sessions/<id> → 이후 state
```

결과: config `{"mode":"demo","approved":false,"qrAllowed":false,...}` · `/` 200, CSP·nosniff·no-referrer 헤더, index.html에 `data-content-base="/content/"` 주입 확인 · 세션 생성(참가 코드 6자) · 참가 200(`submitted:{}`) · 강사 state `{"phase":"lobby","sceneId":"office","participants":1}` · 경로 이탈 404/404 · scenes.json 200 JSON, dori-poses.webp 200 image/webp · 삭제 204 후 404. 시작한 서버 프로세스는 PID로 SIGTERM 종료 확인.

## 5. 실행하지 않은 것 (skip / 별도 승인 필요)

- 실제 브라우저 E2E(트랙 B 화면 `spot-ui.mjs`가 이 시점에 없음), Happy DOM 테스트(트랙 B 소유)
- CLI의 콘텐츠 오류 시 기동 거부: CLI는 고정 경로만 읽으므로 실파일을 바꾸지 않았다. 같은 검증 함수를 쓰는 `createSpotServer`의 거부는 server.test.mjs에서 확인.
- 비루프백 접속 차단(demo 모드 403): 루프백만 쓰는 환경이라 실측하지 않음.
- 실제 기기·스크린리더·교실망·QR 실물·5~10→30→100명 물리 파일럿·운영 계정/클라우드: 승인 후 별도 시험.

## 5. 리드 통합 후 재실행 (2027-01-02 UTC 08시대)

- 엔진 `loadProgress`의 `choices:null` 예외 수정, todo 시험을 일반 시험으로 전환. 역할 태그 일치 검증 추가.
- 콘텐츠 `0.12.0-draft.2`: 독립 검토 반영(속성 조정, 복수 해석 설명, office-r4 문구·역할, 답을 암시하던 "좋은 사례" 표현 제거). 합성 demo.json 조정: 공개 10 · 숨김 2(rare-cell 1, sparse-region 1).
- `npm test`(v0.11 12개 + SP 엔진·집계·서버·DOM): **52 시험, 통과 52, 실패 0, 건너뜀 0, todo 0**. DOM 시험은 `npm install --no-save --no-package-lock happy-dom`(21.0.4) 설치 상태에서 실행. 미설치 시 DOM 12개는 건너뜀으로 표시된다.
- `npm run lint`: 모듈 9개, JSON 4개, 스타일 14개 검사 통과.
- `npm run build`: 기존 운영판 빌드 정상.
- 실제 루프백 HTTP: `SPOT_INSTRUCTOR_TOKEN=… node server/spot-server.mjs --port 8741` → config(`qrAllowed:false`, draft.2), `/` 200, 세션 생성·6자 코드 발급 확인 후 시작한 프로세스만 종료.
- 실제 브라우저 E2E: 건너뜀(Chromium 없음·내려받기 차단).

## 6. 수업 서버 해설 비노출 (2027-01-02 UTC 08시 20분대)

- 서버가 `/content/scenes.json`을 공개 필드 판본(`publicOnly:true`)으로 주고, `GET /api/spot/sessions/:id/reveal`로 reveal 단계에만 교육생에게 해설을 준다.
- `npm test`: **53 시험, 통과 53, 실패 0, 건너뜀 0** (server.test.mjs에 비노출·reveal 권한 시험 1개 추가).
- `npm run test:integration`(happy-dom으로 화면을 실제 루프백 서버에 연결, 합성 참가자 6명): **PASS 19, FAIL 0**. 결과 공개 후 교육생 화면에 해설 표시, 재접속 시 재송신 0건 포함.
- `npm run lint` 통과. 실제 브라우저 E2E는 여전히 건너뜀(Chromium 없음).

## 7. 실제 Chromium E2E (GitHub Actions, 2027-01-02)

- 워크플로 `.github/workflows/spot-e2e.yml`: `develop/culture-spot-sp` push와 수동 실행에서만 돈다. 시험 도구(playwright, happy-dom)는 package.json 밖 임시 폴더에 설치한다.
- 실행 순서: `npm test` → `npm run lint` → `npm run test:integration` → `node tests/spot/e2e.mjs`.
- 커밋 697bf04: 64개 중 62개 통과(정적 미리보기의 config 404를 오류로 셈, 상태 문구를 30ms 지연 전에 읽음 → 시험 수정).
- 커밋 677b688: 63/64(세션 삭제 뒤 열린 화면의 정상 404를 오류로 셈 → 시험 수정).
- 커밋 6f9f008: **64/64 통과, 작업 전체 success**. 화면 코드는 바꾸지 않았다.
- 범위: 합성 참가자와 루프백 모의 서버. 실기기·스크린리더·교실망·WebKit은 아직이다.

## 8. Google AI Studio 미리보기 (2027-01-02 UTC 08시 40분대)

- 새 앱 "CULTURE SPOT SP 미리보기"에 `culture-spot-sp-aistudio.zip`을 Upload Zip으로 올리고 저장. 서버 로그: `npm run dev` → `node server.mjs`, "static preview on port 3000 (synthetic, no data collection)", 오류 없음.
- 확인: 혼자 탐색 3장면, 1번 영역 선택·확정 전 해설 없음, 확정 후 해설, 진행 1/12 복구, 프로젝터 합성 데모(합성 데이터 표시, 숨김 영역 문구).
- 발견·수정: 히트맵 원이 장면을 너무 많이 가려서 최대 크기를 장면 너비 16%→10%로 줄이고 투명도를 높임(ef6b3c3). 다시 올려 확인.
- Publish, 공유 설정 변경, Gemini 자동 수정 없음.

## 9. WebKit E2E와 axe 접근성 점검 (2027-01-02 UTC 09시대)

- CI에 WebKit 실행과 axe-core(WCAG 2.1 A/AA) 점검 5개 화면을 더했다.
- be736e6: axe가 번호 핫스폿의 `label-content-name-mismatch`(보이는 번호가 접근 이름 앞에 없음)를 찾음 → d5ed588에서 번호를 접근 이름 첫머리에 두고 나머지를 화면낭독기 글로 바꿔 고침.
- WebKit의 "Refused to apply a stylesheet" 콘솔 오류는 axe가 넣는 도구용 스타일이 페이지 CSP에 걸린 것이라, axe를 돌린 화면에서만 그 문구를 제외했다(e7342b5). 앱 자체 CSP 위반은 계속 오류로 센다.
- e7342b5: **Chromium 69/69, WebKit 69/69, 작업 success**.

## 10. 같은 Wi-Fi 교실 참가와 합성 부하 (2027-01-02 UTC 09시 30분대)

- 발견: 참가 제한이 주소별 분당 20회여서, 교실 전체가 같은 Wi-Fi 주소로 들어오면 21번째 교육생부터 429로 막혔다.
- 수정: 정상 참가는 세지 않고 틀린 코드만 주소별 분당 60회까지 허용한다(코드 추측 방지는 유지).
- 새 시험 `tests/spot/load.test.mjs`: 합성 10·30·100명이 같은 주소에서 동시에 참가 → 장면 4영역 동시 제출 → 중복 제출 폭주(모두 409, 첫 선택 유지) → 상태 조회 3회·재접속(재송신 0) → 공개·집계 정확도 → 해설 조회 → 30분 유지·120분 뒤 삭제.
- 로컬 결과: 10명 111건 p95 59.6ms, 30명 311건 p95 95.9ms, 100명 1,011건 p95 251.5ms, 오류 0. 루프백 합성 시험이며 실제 교실망·기기 파일럿이 아니다.

## 11. 참가 편의와 강사 진행 화면 (2027-01-02 UTC 09시 50분대)

- 프로젝터 로비에 참가 코드와 참가 인원을 크게 띄우고, 탐색 중에는 늦게 온 교육생용 코드 띠를 보인다. 결과 공개와 종료 단계에서는 코드를 보내지 않는다.
- `#join=코드` 링크(운영에서 QR이 열 주소)는 입력 없이 바로 참가한다. QR 그림은 여전히 승인된 운영 환경에서만이다.
- 강사 상태에 현재 장면의 영역별 제출 인원만 더했다. 누가 무엇을 골랐는지는 보내지 않는다(서버 시험으로 확인).
- 08ccb9c CI: 두 브라우저 72/73. 강사 화면이 제출 인원 변화에 다시 그려지지 않던 문제를 E2E가 찾았고, cd01477에서 고침.
- cd01477: npm test 57/57, 통합 19/19, lint 통과, **Chromium 73/73, WebKit 73/73**, axe 심각·치명 0(프로젝터 로비 화면 추가).

## 12. 운영 전환 기본안 연결부 (2027-01-02 UTC 10시대)

- QR: `public/spot/spot-qr.mjs`를 새로 짰다(바이트 모드, 오류 정정 M, 버전 1~10, 의존성 없음). 순백 바탕·4모듈 여백·검은 모듈만 그린다. 시험용으로만 설치한 jsQR로 버전 1·2·3·7·10 주소 6개가 모두 원래 주소로 읽혔다. CI도 시험용으로 jsqr를 설치한다(런타임 의존성 아님).
- 강사·프로젝터 화면은 서버가 qrAllowed일 때만 코드가 든 참가 주소의 QR을 그린다. 모의 서버와 정적 미리보기는 지금처럼 안내문만 보인다.
- 운영(approved) 모드: https 공개 origin과 강사 로그인 확인 함수가 없으면 서버가 시작하지 않는다. 로컬 `X-Spot-Instructor` 토큰은 거부한다. 쓰기 요청은 같은 origin에서만 받는다. `/teacher/*`는 v0.11 Google 로그인으로 넘기고, 로그인 뒤 `/teacher`는 `/spot/#teach`로 돌려보낸다.
- v0.11 `scripts/teacher-access.mjs`에 쓰기 없는 `isTeacher` 확인만 더했다. 기존 동작은 그대로다.
- `startApproved()`는 `SPOT_APPROVED=1`이 없으면 시작을 거부한다. 실제 배포, 계정, 클라우드 자원, 비용은 만들지 않았다.
- b16d7ec: npm test 63/63, 통합 19/19, lint 통과, v0.11 빌드 OK, **Chromium 73/73, WebKit 73/73**.

## 13. AI Studio 게시용 수업 묶음 (2027-01-02 UTC 10시대)

- 결정(Robert): 세션은 서버 메모리, 호스팅은 AI Studio → Cloud Run 게시 흐름, 교육생 주소는 `…run.app`(짧은 AI Studio 링크도 함께 쓰면 좋음).
- 새 `server/spot-classroom.mjs`: `SPOT_APPROVED` 없으면 정적 미리보기만, `SPOT_APPROVED=1`이면 운영 수업 서버. 묶음 `culture-spot-sp-classroom.zip`(절차는 `CLASSROOM_PUBLISH.md`).
- 로컬 실행 확인: 미리보기 `/`→`/spot/#play` 302, `/api` 404. 합성 설정으로 운영 모드: config `instructorSignIn:true`, 로그인 없이 세션 생성 401, `/teacher/login`이 Google 로그인으로 303. Google 설정 없이 `SPOT_APPROVED=1`이면 시작 거부. 가짜 값만 썼고 실제 OAuth·게시는 없다.
- 고친 점: 운영 서버는 화면을 `/`에서 주므로 로그인 뒤 `/teacher`는 `/#teach`로 보낸다(이전 `/spot/#teach`는 404였다). 참가 링크와 QR은 서버가 알려 준 `publicOrigin`(run.app)으로 만든다.

## 14. 공식 원문 대조와 운영 모드 QR 리허설 (2027-01-02 UTC 11시대)

- 사용자가 보낸 10원칙·40속성 공식 원문과 `content/framework.json`을 대조: 속성 40개의 코드·이름·순서, 원칙 10개의 코드·영문명이 모두 일치. 앞서 Drive 양식에서 보인 이름 차이(LA5, CL2)는 공식 원문 기준으로 지금 이름이 맞다. 정의 원문과 직급별 행동규범은 저장소에 넣지 않았다.
- 운영 모드가 로컬 리허설용 http 루프백 origin을 받도록 했다(v0.11 로그인과 같은 규칙, 그 밖에는 https만).
- E2E에 운영 모드 리허설 추가: 합성 승인 사본·가짜 강사 로그인으로 강사 화면과 프로젝터 로비가 그린 QR을 페이지에서 다시 읽어 jsQR로 해독 → 코드가 든 참가 주소와 일치. 132px로 줄이고 살짝 흐리게 한 읽기도 통과(먼 자리 흉내일 뿐 실물 스캔 아님). 해독한 주소를 휴대폰 크기 창에서 열면 입력 없이 참가, 프로젝터 인원 1명.
- 5362995: npm test 63/63, 통합 19/19, lint 통과, **Chromium 81/81, WebKit 81/81**, axe 심각·치명 0.
- 비용 원칙(Robert, 1월 2일): 새 게시·배포 없이 개발하고 거의 완성됐을 때 배포를 따로 확인받는다. 이미 게시된 run.app 앱은 결정 전까지 그대로 둔다.

## 15. 종료 후 수업 정리 (2027-01-02 UTC 11시대)

- 강사가 종료하면 장면별 영역 목록에 프로젝터와 같은 익명·숨김 집계를 보여 주고, 보일 수 있는 숫자만 담은 CSV(12행 + 머리글, UTF-8 BOM)를 내려받게 했다. 누가 무엇을 골랐는지는 없다.
- a616278: npm test 64/64, 통합 19/19, lint 통과, **Chromium 83/83, WebKit 82/82**(CSV 내려받기 확인은 Chromium만).

## 16. 선택 파일 저장소 (2027-01-02 UTC 11시대)

- `SPOT_STORE_FILE`을 주면 세션을 파일(권한 600)에도 적어, 같은 기계에서 서버가 다시 켜져도 단계·제출·토큰이 이어진다. 파일에 토큰 원문은 없다(테스트로 확인). 만료된 세션, 다른 콘텐츠 버전, 깨진 파일은 되살리지 않는다. 기본값은 메모리만.
- eb363db: npm test 66/66, 통합 19/19, lint 통과, **Chromium 83/83, WebKit 82/82**.
- Robert 결정(1월 2일 20:19 KST): 게시본 "CULTURE SPOT SP 수업"(run.app)을 지금 내린다.

## 17. 상용 수준 안정성 보강 (2027-01-02 UTC 11시대 후반)

- 화면: 서버 호출이 두 번 연속 실패하면 "연결이 잠시 끊겼어요" 안내를 띄우고, 확인 간격을 3·6·12초, 이후 15초로 늘린다. 응답 없는 요청은 10초 뒤 포기한다. 기기가 다시 온라인이 되거나 화면이 켜지면 바로 확인한다. 장면과 선택은 화면에 그대로 둔다.
- 서버: `GET /api/spot/health`(세부 정보 없음), 운영 https 모드의 HSTS, 헤더 15초·요청 30초·유휴 5초 제한.
- 합성 300명 교실: 한꺼번에 몰리는 최악 경우 p95 약 1.2초(로컬), 실제 수업처럼 3초마다 고르게 확인하면 p95 1ms 미만.
- 실제 브라우저: 운영 리허설에서 휴대폰을 오프라인으로 만들면 안내가 보이고, 복구하면 사라지고 그대로 이어짐.
- 974b86b: npm test 70/70, 통합 19/19, lint 통과, **Chromium 85/85, WebKit 84/84**.

## 18. 게시본 해제 (2027-01-02 UTC 11:46)

- Robert의 결정에 따라 AI Studio 앱 "CULTURE SPOT SP 수업"의 게시를 해제했다(Mac mini Chrome, AI Studio 안내 "App unpublished successfully"). 그 뒤 run.app 주소를 열면 오류 응답으로 페이지가 열리지 않는다. 앱과 코드는 AI Studio에 비공개로 남아 있다.

## 19. 운영 품질 마무리 (2027-01-02 UTC 11시 50분대)

- 정적 파일: ETag로 다시 불러올 때 304, 브라우저가 원하면 글 파일만 gzip(그림 제외), 304에도 보안 헤더 유지. 압축본도 선택 전 해설을 담지 않음.
- 모든 응답에 X-Request-Id. `SPOT_ACCESS_LOG=1`이면 요청마다 JSON 한 줄(경로 틀·상태·시간만, 토큰·참가 코드·세션 번호·주소 없음).
- API 퍼즈: 잘못되거나 악의적인 요청 1,500건에서 500 없음, 프로토타입 오염 없음, 이후에도 정상 동작.
- 8ae4caf: npm test 73/73, 통합 19/19, lint 통과, **Chromium 85/85, WebKit 84/84**.
- 실기기·화면낭독기·파일럿 점검표 `DEVICE_CHECK.md` 작성.

## 20. 병렬 작업과 장면 그림 교체 (2027-01-02 UTC 12시대)

- 세 갈래를 따로 작업해 합침: Firefox E2E와 320px 폭·글자 200% 점검, 강사 진행 안내서 자동 생성(FACILITATOR_GUIDE.md, 콘텐츠와 어긋나면 시험 실패), 한국어 404 화면과 SIGTERM 때 진행 중 요청을 마친 뒤 종료. 작업 중 정적 미리보기 서버가 잘못된 % 주소에 멈추던 문제를 찾아 400으로 고쳤다.
- cf3dfa9: npm test 79/79, **Chromium 99/99, WebKit 98/98, Firefox 99/99**.
- 장면 그림: Robert 요청(1월 2일)으로 임시 SVG를 AI Studio Nano Banana 3 그림 초안으로 바꿨다(무료 화면에서 생성, 승인 전). 한글 단서는 그림 위에 따로 얹고, 영역 사각형과 그림 설명을 새 그림에 맞췄다. 2b3edd3: 세 브라우저 CI 통과.

## 21. 병렬 3차와 콘텐츠 확대 (2027-01-02 UTC 12시 30분~13시)

- Robert 지시(크리티컬하지 않으면 권장안대로): 새 장면 그림 채택.
- 병렬: Chromium 접근성 트리 점검(이름 없는 단추·landmark·h1·확정 전 해설 비노출 — h1이 없던 것을 찾아 고침), 첫 화면 용량 예산, 개인정보 안내 초안 화면, CI 의존성 보안 점검(npm audit 0).
- 콘텐츠: 가상 장면 3개(교대 인수인계·휴게실·작업 준비실) 12개 영역 추가(실천 6·개선 기회 6, 속성 PA1·PA2·QA3·CO4·LA2·LA3·LA5·LA7·LA8·DM2·PI4·WP4 등 새로 다룸), 수업 묶음 3개(일상·일터·말하기와 듣기), 혼자 탐색 묶음 고르기. 같은 그림체로 Nano Banana 3 그림 3장 추가.
- 9c951ba: npm test 89/89, **Chromium 166/166, WebKit 108/108, Firefox 109/109**.
- KINS OPIS 공개 사건조사보고서: 이 게임은 그림 속 가상 일상 장면 형식이라 실제 사건 내용을 직접 넣지 않았다(실제 보고서 기반 사례 학습은 CASE DETECTIVE가 맡음). 필요하면 영역 해설의 근거로 보고서 번호를 다는 방식으로 확장할 수 있다.

## 22. 40개 속성 전부, 그림 톤 통일, 공식 정의 표시 (2027-01-02 UTC 13시대)

- 빠져 있던 속성 7개(QA1 원자력의 특수성, LA1 자원, LA4 전략적 안전방침, LA6 역할·책임 및 권한, DM3 의사결정 책임, WE4 갈등 해소, WP2 설계 여유도)를 다루는 가상 장면 3개(부서장 회의실·설계 검토 회의·점검 준비 자료실), 영역 12개 추가. 장면 9개·영역 36개로 40개 속성을 모두 한 번 이상 다룬다(engine.test가 빠진 속성이 생기면 실패).
- 4번째 수업 묶음 `spot-lead-3` '리더와 결정, 배움'. 콘텐츠 판본 0.14.0-draft.1.
- 새 그림 3장: AI Studio Nano Banana 3(3:2, 2K, 불투명, 검색 연결 끔), 같은 그림체 문구. 한글 메모는 bake-notes.py로 입힘.
- 그림 9장 톤 통일: `docs/spot/art/tone-unify.py`가 CIE Lab에서 밝기 평균·폭과 색조(a·b 평균)를 전체 평균 쪽으로 60% 맞춤. 전후 밝기 평균 67.3~78.7 → 모두 72 부근.
- 공식 원칙 문장·속성 정의를 framework.json에 넣고, 선택 확정 뒤 해설의 속성 칩 아래에 정의를 보여 줌(확정 전에는 정의 문장도 화면에 없음을 dom.test가 확인). 강사 안내서에 '10원칙 40속성과 장면 지도' 부록.
- npm test 91/91, lint 통과(장면 9개·묶음 4개), 통합 시험 통과.

