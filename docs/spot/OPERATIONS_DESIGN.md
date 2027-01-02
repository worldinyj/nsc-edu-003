# CULTURE SPOT SP 운영 전환 설계 (초안, 결정 전)

이 문서는 승인된 운영 환경으로 옮길 때의 설계안이다. 아무것도 배포하거나 계정·비용을 만들지 않았다. 운영 배포: **NO-GO**.

## 원칙
- 교육생은 익명·단기 세션. 실명, 기기 ID, IP, 자유기술은 저장하지 않는다.
- 저장하는 것은 영역별 건수와 토큰별 제출 영역뿐이며, 보존 시간이 지나면 지운다.
- 콘텐츠는 `reviewStatus: approved`일 때만 운영 세션에 쓸 수 있다(이미 서버에서 막고 있음).

## 결정이 필요한 것 (Robert)
| 항목 | 안 A (권장) | 안 B | 판단 기준 |
| --- | --- | --- | --- |
| 세션 저장 | 서버 메모리, 단일 인스턴스, 120분 보존 | Firestore 문서(세션·건수), TTL 정책 | 수업 중 서버 재시작 시 세션을 잃어도 되는지 |
| 강사 인증 | v0.11 운영판의 Google 로그인(`scripts/teacher-access.mjs`, 허용 계정 1개)을 SP 서버에 연결 | Firebase Authentication + 허용 목록 | 강사가 한 명인지 여러 명인지 |
| 호스팅 | 기존 AI Studio → Cloud Run 게시 흐름 | 별도 Cloud Run 서비스 | 공개 주소와 접근 범위 |
| QR | 서버가 참가 주소(`/spot/#join`+코드)를 QR로 그려 강사·프로젝터에 표시 | 인쇄용 고정 QR + 화면의 6자 코드 입력 | 의존성 추가 허용 여부(QR 생성기) |

## 안 A 구현 범위(승인 후)
1. `server/spot-server.mjs`에 `mode:"approved"` 시작 옵션과 HTTPS 원본 설정, 비루프백 허용(운영 모드에서만).
2. 강사 세션 생성을 Google 로그인 세션 확인으로 교체(`X-Spot-Instructor` 토큰은 로컬 모의 전용으로 남김).
3. QR: 순백 배경, 4모듈 여백, 장식·글자 겹침 없음, 큰 참가 코드와 함께 표시. 프로젝터에도 표시해 늦게 온 교육생이 들어오게 한다.
4. 운영 점검: 5~10명 → 30명 → 100명 파일럿, 교실망 측정, 최후열 QR 인식, 실제 iOS/Android·스크린리더.

## 기본안 연결부 (1월 2일 구현, 배포 없음)
- QR은 새 의존성 없이 `public/spot/spot-qr.mjs`로 그린다. 그래서 표의 "QR 생성기 의존성" 결정은 필요 없어졌다.
- 서버 `mode:"approved"`는 https origin과 `instructorAuth`가 없으면 시작하지 않고, 로컬 토큰을 받지 않으며, 쓰기는 같은 origin만 받는다.
- 시작: `SPOT_APPROVED=1 CULTURE_SPOT_ORIGIN=https://… CULTURE_SPOT_GOOGLE_CLIENT_ID=… CULTURE_SPOT_GOOGLE_CLIENT_SECRET=… CULTURE_SPOT_TEACHER_EMAIL=… node server/spot-server.mjs --mode approved` (승인 콘텐츠 필요, 값은 승인 뒤 비밀 설정으로만).
- 결정(2027-01-02, Robert): 세션 저장은 **서버 메모리(안 A)**. 단일 인스턴스로 돌리고, 수업 중 서버가 다시 켜지면 그 세션은 사라진다(강사가 새 세션을 만들면 된다). Firestore는 쓰지 않는다.
- 보강(2027-01-02, 비용 없음): 선택 환경변수 `SPOT_STORE_FILE`을 주면 세션을 파일에도 적어 같은 기계에서 서버만 다시 켜질 때 이어간다. 파일에는 토큰 해시·단계·참가자 해시별 제출만 있고 토큰 원문·주소·이름은 없다(권한 600). Cloud Run은 새 컨테이너로 다시 켜지면 파일이 사라지므로, 볼륨을 붙이지 않으면 거기서는 도움이 안 된다. 기본값은 지금처럼 메모리만.
- 결정(2027-01-02, Robert): 호스팅은 **AI Studio → Cloud Run 게시 흐름**. 교육생용 공개 주소는 `…run.app`, 짧은 AI Studio 링크도 함께 쓰면 좋음. 절차는 `CLASSROOM_PUBLISH.md`.
- 남은 결정: OAuth 클라이언트와 허용 강사 계정(게시 뒤).

## 지금 상태
- 로컬 모의 서버와 시험으로 익명 세션·중복 방지·재접속·집계 숨김·종료·삭제·보존을 확인했다.
- 새 AI Studio 앱에는 정적 미리보기만 올라가 있어 세션·수집·QR이 없다.
