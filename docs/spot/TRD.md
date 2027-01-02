# CULTURE SPOT SP 트랙 TRD (v0.12 초안)

인터페이스 원본은 [INTERFACES.md](INTERFACES.md), 데이터는 [DATA_SCHEMA.md](DATA_SCHEMA.md).

## 구성
- 스택: 기존과 같은 바닐라 ES 모듈 + Node 22 내장 모듈. 새 런타임 의존성 없음(DOM 시험만 `happy-dom`을 `--no-save`로 사용).
- `public/spot/spot-engine.mjs` 순수 엔진(검증·공개 뷰·해설·진행), `spot-aggregate.mjs` 집계 숨김, `spot-ui.mjs` 화면, `server/spot-server.mjs` 루프백 모의 서버.

## 상태
단계 `lobby → explore → reveal → closed`. 제출은 explore에서만. closed는 되돌릴 수 없다. 교육생 화면의 해설은 수업 모드에서 reveal 이후에만 연다.

## 권한
| 주체 | 자격 | 가능 |
| --- | --- | --- |
| 강사 생성 | `X-Spot-Instructor` 서버 토큰(상수 시간 비교) | 세션 생성 |
| 강사 | 세션별 instructorKey | 단계·집계·종료·삭제 |
| 교육생 | participantToken(익명, 128비트) | 본인 제출·상태 |
| 프로젝터 | `#projector=<sessionId>.<projectorKey>` 또는 직접 입력 | reveal 단계 집계 읽기 |
서버는 토큰의 sha256만 저장. 다른 세션 토큰 403, 미인증 401, 만료·삭제 404. 참가 시도 분당 20회(주소는 창 동안 솔트 해시로만 보관).

## 개인정보·집계·보존
- 저장: 영역별 건수, 토큰별 제출 영역→선택. 기기 ID·IP·실명·자유기술 저장 없음.
- 숨김: 참가자<5 전체, 영역 응답자<5, 0<칸<3, 0<(참가자−영역 응답자)<3 → 해당 분포 전체 숨김(수치 없음).
- 보존 기본 120분 후 삭제, 강사 삭제 즉시.
- 보안 헤더: CSP(self, 인라인 스크립트 없음), nosniff, no-referrer, X-Frame-Options, COOP, Permissions-Policy, API no-store. 본문 4KB 제한.

## 콘텐츠 게이트
`validateContent`가 시작 시 오류면 서버 기동 거부. `mode:"approved"` 세션은 모든 장면 approved일 때만. 데모 모드는 `qrAllowed:false`.

## 알려진 한계
- 수업 서버는 공개 필드만 담은 scenes.json을 주고, 해설은 reveal 단계에 `/reveal` API로만 준다. 정적 미리보기 ZIP(혼자 탐색용)은 전체 JSON을 담으므로 파일을 직접 열면 해설을 볼 수 있다. 미리보기는 응답을 모으지 않는다.
- 승인 환경 QR 생성기는 없다(의도적).
