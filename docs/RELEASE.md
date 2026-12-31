# CULTURE SPOT 릴리스 기록

## 현재 공개판 v0.10.1

2027-01-01 KST에 운영 주소를 조회했다. v0.10.0의 역할 공유, 발표 문장 복사, 모둠 집계와 학교망 복구를 포함한 v0.10.1 운영 빌드가 제공되고 있다. GitHub와 로컬 `main`의 소스 동기화는 이 공개 빌드를 기준으로 했다. [공개 게임](https://culture-spot.ai.studio/)

| 대조 항목 | 검증 결과 |
| --- | --- |
| 공개 빌드 기준 | `a549956`의 소스에서 재현한 v0.10.1 |
| 공개 HTML SHA-256 | `02d06dae34b2a5f642eb474353cd08643f6d92d38b8a6da54c79460ae0b7ce33` |
| 서비스 워커 SHA-256 | `a338f2161437891a5690cbad20c9a13cddf7e1fab92eb18bb7ffd5aef97620a9` |
| 응답 대조 | 필수 응답 29개 모두 HTTP 200과 로컬 빌드 체크섬 일치 |
| 브라우저 검증 | 단위 테스트 11개, 게임·판단 연습·교실 공유·교사용 토론, 모바일 장면 네 개, 화면 QR 여섯 개 판독 및 A4 PDF 세 개 확인 |
| 수업 흐름·복구 | Pixel 7 Chrome·iPhone 13 WebKit 에뮬레이션에서 역할 링크, 발표 문장 복사·전환, 모둠 집계 복구와 이미지 오류·연결 재개 흐름 검증 |

기존 공개 빌드의 파일과 브라우저 동작을 확인하는 점검은 아래 명령으로 재현한다. 강사용 수업 안내와 새 릴리스의 배포 절차는 각각 별도 문서에 있다. [강사용 수업 안내](PILOT_GUIDE.md) · [배포와 장애 복구 안내](DEPLOYMENT_RUNBOOK.md)

```sh
npm ci
npm test
npm run build
CULTURE_SPOT_CHROME_CHANNEL=chrome npm run release:check -- https://culture-spot.ai.studio/ dist 90
```

## v0.10.0 모바일 역할 공유와 모둠 발표

2027-01-01 KST에 [기존 공개 주소](https://culture-spot.ai.studio/)로 재게시했다. 기존 v0.10.0 역할 활동에 공개 v0.9.1의 모바일 저용량 그림과 텍스트 활동지, 오프라인 복구를 합친 배포 기준은 `5b39110`이다. 공개 HTML SHA-256은 `58e5c25f6ab0b8763301292f498f8ffd4caec8c247e3dac11bb1c847f674dd1d`이며, 필수 응답 18개가 HTTP 200과 후보 체크섬에 일치했다.

- Google AI Studio의 375px 모바일 미리보기에서 인계자·인수자 링크를 각각 복사해 주소 조각을 확인했다. 교육생 역할 화면에서 역할 간 초안을 분리해 유지하고, 발표 문장을 브라우저 클립보드에서 대조했다.
- 강사용 토론에서 발표 6모둠과 기준별 4·5·3모둠을 입력했다. 새로고침 뒤 토론 단계와 집계가 돌아왔다. 복습 목록에서 운전경험 학습 회의 단서를 열고 전체 16개와 장면별 4개 발견 기록을 확인했다. 모바일 WebP 네 장과 장면 QR 네 개도 확인했다.
- 공개 iPhone 13 WebKit·Pixel 7 Chrome 에뮬레이션에서 역할 링크, 초안 복사·전환, 모둠 집계 제한과 복구, 기존 단서·복습, 강사용 네 단계 및 저속망 복구를 다시 검증했다. 최초 공개 QR 자동 검사에서 이미지 해독 오류가 한 차례 있었으며 재실행에서 학생용 시작과 네 장면을 포함한 렌더링된 QR 여섯 개의 해독과 접속이 통과했다.

통합 소스 ZIP의 SHA-256은 `af61dfe51247b953a3f62bb67d6e648291119042e90485bd3638fcbad393a847`이다. 모둠 수는 강사가 화면에 입력하며 같은 탭에서 새로고침 후 복구된다. 역할 링크는 역할과 장면을 지정하고, 교육생 초안은 열린 페이지에 유지된다.

## v0.9.1 학교망 성능·수업 복구

2027-01-01 · [기존 Google AI Studio 공개 주소](https://culture-spot.ai.studio/)에 게시했다. 공개 HTML과 자산·복구 스크립트 18개 응답이 `3da1cb5`의 배포 빌드와 일치한다. 공개 HTML SHA-256은 `4925265a7ae6e30ea3338291f4f09a6ec22621e72c617ac061bf35c1f503c5d1`이다. 앞서 공개된 v0.9.0의 역할별 연습을 포함한다.

- 모바일에서는 선택한 장면의 576px WebP를 우선 받는다. 큰 화면은 기존 고해상도 그림을 사용한다. 서버가 HTML과 텍스트 자원을 gzip으로 제공한다.
- 그림을 불러오는 동안 목록에서 단서를 선택할 수 있다. 오류 또는 6.5초 이상 지연 시 목록을 펼치고 그림을 다시 불러올 수 있다. 단서 활동지는 연결이 끊긴 상태에서도 텍스트로 인쇄할 수 있고, 교사는 단서·숫자 응답·토론 질문으로 결과 검토를 이어갈 수 있다.
- 발견 기록, 복습 목록, 마지막 장면과 판단 선택을 같은 브라우저의 로컬 저장소에 둔다. 판단 피드백은 새로고침 후 해당 단서를 다시 선택하면 보인다. 교사용 단계는 같은 탭에서 복구한다. 처음 온라인으로 열린 뒤 서비스 워커가 앱을 저장하면 연결이 끊겨도 같은 주소에서 텍스트 활동을 다시 열 수 있다. 아직 저장되지 않은 그림은 다시 연결한 뒤 불러올 수 있다.

## 공개판 복구 검증

- Pixel 7 Chrome·iPhone 13 Safari WebKit 에뮬레이션에서 첫 이미지에 HTTP 503을 주입했다. 그림 없이 단서 선택, 판단 피드백, 복습과 네 단서의 인쇄용 화면을 확인했다. 오류를 해제하고 그림을 다시 불러오면 발견 기록이 유지됐다.
- 두 환경 모두 연결이 끊긴 상태에서 다음 단서를 선택했다. Pixel 7 Chrome은 끊긴 상태에서 직접 새로고침해 앱과 기록, 교사용 토론 단계가 돌아왔다. WebKit은 오프라인 에뮬레이션 중 메인 프레임 새로고침 자체를 차단해 연결을 복원한 뒤 새로고침으로 같은 기록을 확인했다. 실제 학교망과 iPhone 실기의 오프라인 새로고침은 이 검증에 포함하지 않았다.

## 공개판 성능 측정

Pixel 7 Chrome 에뮬레이션에서 다운로드 400 kbps, 업로드 200 kbps, 지연 150 ms를 설정했다. 각 회차는 새 브라우저 컨텍스트에서 캐시를 끄고 공개 기본 주소를 열었다. 탐색 시작부터 첫 브리핑 그림 디코딩과 두 프레임 후까지의 시간이다.

| 공개 버전 | 측정 5회(초) | 중앙값 |
| --- | --- | --- |
| v0.9.0 | 8.313, 8.337, 8.187, 8.375, 8.331 | 8.331초 |
| v0.9.1 | 1.792, 1.766, 1.907, 1.884, 1.866 | 1.866초 |

첫 그림 전송량은 231,856B에서 31,700B로, HTML 전송량은 129,700B에서 41,211B로 줄었다. 측정은 학교망을 가정한 제한 환경에서 수행했다.

`CULTURE_SPOT_TEST_URL=https://culture-spot.ai.studio/ CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/network-speed.mjs`로 시간을 재고, 같은 환경 변수로 `node tests/network-recovery.mjs`를 실행해 장애와 기록 복구를 확인할 수 있다.

## 이전 v0.8.0 모바일·접근성

2027-01-01 · [기존 Google AI Studio 공개 주소](https://culture-spot.ai.studio/)에 재게시했다. 공개 HTML은 배포 커밋 `bc174fb`의 빌드와 바이트 단위로 일치한다. SHA-256은 `08e1aa0452c2cf2fd541d3733e54047ac66d5fb67d243004d0d4b3ab84016a81`이다. 먼저 게시된 v0.7.1의 학생용 이어하기와 복습, 교실 수업 구성도 포함한다.

- **단서 목록**에서 그림 속 위치를 텍스트로 읽고 단서를 선택한다. 발견 여부와 현재 선택 상태를 표시하고 관찰 노트로 곧바로 이동할 수 있다. 관찰 결과와 판단 피드백은 화면 읽기 도구가 읽을 수 있는 상태 영역에도 전달한다.
- 작은 화면에서 줄바꿈과 초점 표시를 정비했고 주요 조작 대상의 높이를 44 CSS px 이상으로 확인했다. 가상 히트맵은 텍스트 목록에도 비율을 표시한다. QR 대화상자에서 주소를 직접 열 수 있고 닫으면 호출한 버튼으로 초점이 돌아온다.
- 실제 iPhone Safari에서 학생 시작 → 장면 선택 → 첫 단서 → 관찰 노트 → 판단 피드백을 확인했다. 교사용 준비 → 개별 탐색 → 학생 QR 표시·닫기 → 결과 공개도 확인했다.
- 공개판의 iPhone 13 Safari WebKit·Pixel 7 Chrome 브라우저 에뮬레이션에서 320 CSS px 폭과 200% 글자 확대를 동시에 적용했다. 가로 넘침, 조작 대상 크기, 키보드 단서 선택, 피드백 상태 텍스트, 교사용 네 단계, 교실 화면 전환과 QR 주소·닫기·초점 복귀를 검증했다.
- 단위 9개와 공개판 회귀 검증을 통과했다. 기존 학생 시작과 네 장면 직행, QR 6개 판독과 인쇄 흐름, 16개 단서·48개 피드백·저장 기록 복구, 교실 공유와 기존 이어하기·복습을 확인했다. Android 실기기와 VoiceOver·TalkBack 음성 낭독 검증은 남아 있다.

`CULTURE_SPOT_TEST_URL=https://culture-spot.ai.studio/ CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/accessibility.mjs`로 작은 화면과 큰 글씨, 터치·키보드, QR 및 초점 검사를 재현한다.

## 이전 v0.7.0 교사용 수업 모드

[교사용 수업 모드](https://culture-spot.ai.studio/#teach)에서 한 장면과 10·15·30분 진행안을 고를 수 있다. 준비, 개별 탐색, 결과 공개, 토론을 순서대로 진행하며 단계별 권장 시간을 보여준다. 결과 공개 단계에서 단서·가상 히트맵을, 토론 단계에서 네 질문을 제시한다. 큰 글씨, 장면별 학생 링크·QR, 같은 탭의 진행 복구를 제공한다.

기존 공개 주소에 게시했다. HTTP 200으로 응답한 공개 HTML은 배포 기준 커밋 `8d0df4f`의 빌드와 바이트 단위로 일치한다. 공개 링크에서 Chrome 데스크톱의 키보드 조작 및 iPhone 13 Safari 에뮬레이션의 터치로 네 단계를 진행했다. 10·15·30분 시간표, 결과 공개 시점, 가상 히트맵, 토론 질문, 학생 QR과 링크, 새로고침 및 교실 화면 복귀를 확인했다. 강사 2명으로 진행하는 실제 15분 수업 검수는 파일럿에서 측정한다.

테스트 주소를 `CULTURE_SPOT_TEST_URL`로 설정하고 `node tests/teacher.mjs`를 실행하면 키보드·모바일 터치 전환과 링크·QR, 화면 공개 범위, 새로고침과 복귀를 확인할 수 있다.

## v0.9.0 콘텐츠 후보

공개판의 학생용 시작 화면, 장면 QR, 교사용 단계 진행, 단서 목록과 관찰 노트 이동을 함께 유지한다. 네 장면이 이어지는 가상의 교육 사례에 두 역할씩, 총 8개 과제와 사례별 예시 및 확인 기준을 추가했다. 학생용 장면과 교사용 토론 단계에서 같은 연습을 사용할 수 있다. 발견 단서와 복습 기록의 저장 형식에는 변경이 없다.

이 후보의 소스와 수업 활용 방법은 [콘텐츠 강화 문서](CONTENT_EXPANSION.md)에 정리했다.

2027-01-01 KST에 기존 AI Studio 앱으로 재게시했다. 375px 모바일 미리보기에서 학생·교사용 역할 과제 8개가 일치하고, 네 장면과 장면별 QR이 표시되는지 확인했다. 새로고침 뒤 발견 기록 16개와 운전경험 학습 회의의 복습 단서가 복원됐다. 공개 주소에서 학생과 교사용 흐름을 다시 실행했고, HTML과 필수 응답 13개가 모두 HTTP 200 및 후보 체크섬과 일치했다. 공개 HTML SHA-256은 `c4ad3b2dc438bc9f03169737b7a6a0dbafba584be5cdd29452e385458e0dc3f5`이다.


## v0.7.1 교사용 단계 진행과 학생 복습 통합

공개 v0.7.0의 교사용 준비·개별 탐색·결과 공개·토론과 학생용 장면 링크·QR을 유지한다. 학생용 마지막 장면 이어하기, 복습 목록과 교실 공유의 10·15·30분 수업 구성도 사용할 수 있다. 교사용 수업 단계는 세션 저장소, 발견·복습 기록은 브라우저 로컬 저장소를 사용한다.

`npm run dev`와 `npm start`는 시작 시 소스에서 HTML을 생성한다. AI Studio가 이전에 생성한 HTML을 유지하는 경우에도 미리보기와 운영이 같은 버전으로 시작하도록 했다.

2027-01-01 KST에 기존 앱에서 재게시했고 AI Studio의 게시 상태가 Ready임을 확인했다. [공개 운영 주소](https://culture-spot.ai.studio/)의 HTML SHA-256은 `ad849822113733b6873f0dfd4a1168f2fbdf90046e377db439e50aca65269b85`로 통합 빌드와 일치했다. HTML, 원본 그림 및 썸네일과 교실용 장면 QR을 포함한 13개 응답이 모두 HTTP 200으로 기준 체크섬과 일치했다.

AI Studio의 375px 모바일 미리보기에서 학생 시작 화면의 네 장면, 장면 QR 네 개의 그림과 주소, 강사용 수업 구성 10·15·30분, 교사용 네 단계와 가상 히트맵을 확인했다. 새로고침 뒤 발견 16개, 운전경험 학습 회의의 마지막 장면과 복습 항목, 교사용 토론 단계가 복구됐다. 공개 화면에서 교사용 네 단계와 학생용 네 장면을 다시 열었다.


## 이전 v0.6.0 학생용 시작과 장면 공유

[학생용 시작 화면](https://culture-spot.ai.studio/#student)에는 학습 목적과 장면당 예상 소요시간, 네 장면 선택이 표시된다. [교실 공유](https://culture-spot.ai.studio/#classroom)의 **공유할 화면**에서 기존 교실 화면, 학생용 시작 화면 또는 장면을 골라 링크를 복사하거나 QR을 표시·인쇄할 수 있다. 장면 QR은 선택한 그림을 바로 연다.

| 장면 | 학생용 바로가기 |
| --- | --- |
| 작업 전 브리핑 | [열기](https://culture-spot.ai.studio/#play-briefing) |
| 교대 인수인계 | [열기](https://culture-spot.ai.studio/#play-handover) |
| 우려 제기와 답변 | [열기](https://culture-spot.ai.studio/#play-raising-concerns) |
| 운전경험 학습 회의 | [열기](https://culture-spot.ai.studio/#play-operating-experience) |

## v0.6.0 공개 확인

- 기존 Google AI Studio 주소에 게시했다. 공개 응답은 HTTP 200이고 HTML은 배포 커밋 `1ef3fd9` 빌드와 바이트 단위로 일치한다.
- 렌더링된 QR 여섯 개와 복사한 주소가 각각 올바른 화면을 가리키는지 확인했다. iPhone 13 Safari(WebKit)와 Pixel 7 Chrome 에뮬레이션의 새 세션에서 학생 시작 화면과 네 장면 직행 QR을 실제 공개 주소로 열어 첫 단서 터치와 새로고침 후 기록을 확인했다.
- 운전경험 학습 회의 QR을 A4 한 페이지로 렌더링하고 인쇄 미리보기의 코드를 판독했다. 기존 교실 공유, 게임 단서 16개, 판단 연습과 선택지별 피드백 48개도 검증했다.
- 실기기 카메라 스캔과 학생 대상 30초 목표 측정은 수업 파일럿 항목이다.

## v0.6.0 검증 재현

`npm run build`로 QR 여섯 개를 HTML에 내장한다. `CULTURE_SPOT_TEST_URL`을 테스트할 게임 주소로 지정하고 `node tests/student.mjs`를 실행한다. macOS Vision이 렌더링된 QR을 판독하며, Playwright의 iPhone 13 Safari 및 Pixel 7 Chrome 에뮬레이션에서 처음 접속해 첫 단서를 터치하고 새로고침 후 기록을 확인한다.

## 이전 v0.5.1 QR 공유 공개 배포

기존 Google AI Studio 앱을 사용해 [공개 교실 공유 주소](https://culture-spot.ai.studio/#classroom)에 QR 공유와 인쇄를 추가한 v0.5.1을 재게시했다.

## 콘텐츠와 호환성

- v0.5.1의 **QR 코드** 버튼은 투사용 QR을 열고 **QR 인쇄**는 주소가 적힌 인쇄 화면을 연다. PNG는 빌드 HTML에 내장된다. QR에는 공개 교실 공유 주소 `https://culture-spot.ai.studio/#classroom`만 담긴다. v0.5.1이 로컬이나 AI Studio 미리보기에서 열려 있어도 스캔 결과는 공개 주소다.

- [교실 공유](https://culture-spot.ai.studio/#classroom)는 네 장면의 단서, 가상 히트맵과 토론 질문을 한 페이지에서 제공한다. 링크는 같은 사이트 경로와 `#classroom`으로 구성되고 브라우저 진행 기록과 URL 쿼리를 포함하지 않는다.

- 작업 전 브리핑, 교대 인수인계, 우려 제기와 답변, 운전경험 학습 회의에 단서와 판단 연습 각 16개가 있다. 선택지별 피드백은 총 48개다.
- 가상 히트맵의 분모는 장면별 가상 참가자 40명이다. 교육용 진행안은 [콘텐츠 강화 문서](CONTENT_EXPANSION.md)에 있다.
- v0.2와 v0.3의 탐색 기록은 동일한 브라우저 저장 키로 복구한다. 네 장면을 모두 탐색한 뒤 새로고침하면 16개 발견 기록이 복구된다.

## 공개판 대조 기록

2027-01-01 KST에 인증 없이 공개 URL에서 받은 HTML과 WebP 네 장을 대조했다. 아래 표는 점검 시작 시의 v0.5.0 응답이다. v0.5.1의 네 장면 이미지와 단서·연습 데이터는 v0.5.0과 일치한다.

| 공개 경로 | SHA-256 |
| --- | --- |
| `/` | `811bdaa278e672ca55119916af894ecd0e175b3559bd8b5753d01c5e783843f1` |
| `/assets/briefing.webp` | `1d80c7d1bd4e7b975260f19117cea8c03b8bdb05b8e274363600cb5605fb890e` |
| `/assets/handover.webp` | `0a4edcb898f19994eefb7e761b865d25bb9bdac2b95108cff466b1a45c07fabb` |
| `/assets/raising-concerns.webp` | `0ae28288392b0e366914f099dd3b8dd701d4a79f6a72f92f4778c4cb3ef418bb` |
| `/assets/operating-experience.webp` | `e8420fb4cd0eef986eca455079476cb41cd2af1c3d2323d793996f64a78b0e67` |

v0.5.1 HTML의 SHA-256은 `bc7696aced71e37c166edb8f1abdd033a4b4d12b7af3e3409ef8019e743021ad`이다. 내장한 QR PNG의 SHA-256은 `dc2d4875c98d5fd0fbd2f62a83acb50e4ed8522b1854a80d4b7152a2a54e2737`이다.

처음 재게시했을 때는 QR 스타일만 공개됐다. 템플릿과 스크립트의 저장을 확인하고 같은 주소에 다시 게시했다. 최종 공개 주소는 HTTP 200을 반환했고, HTML은 위 v0.5.1 빌드와 바이트 단위로 일치했다. 공개 화면 캡처와 A4 인쇄 미리보기에서 각각 QR을 해독한 뒤 Pixel 7 Chrome과 iPhone 13 Safari 에뮬레이션의 새 세션으로 주소를 열었다.

## 회귀 검증

| 환경 | 확인 항목 |
| --- | --- |
| Node 단위 테스트 7개 | 단서 좌표와 자산, 가상 집계, 손상된 저장 데이터, v0.2의 두 장면과 v0.3의 세 장면 기록 복구, 판단 연습 데이터 |
| Chrome 데스크톱 및 Pixel 7 모바일 에뮬레이션 | 좌표 터치, 키보드, 초기화, 네 장면과 단서 16개, 판단 연습 피드백 48개, 히트맵 수치 16개, 기존 기록 복구 및 새로고침 후 16개 복구 |
| WebKit 데스크톱 및 iPhone 13 모바일 에뮬레이션 | 같은 게임 검증 흐름 |
| 교실 공유 브라우저 테스트 | Chrome 데스크톱과 Pixel 7의 링크 복사, 새 모바일 세션에서 네 장면 직접 열기, 쿼리 제외, iPhone 13의 수동 복사와 장면 바로가기 새로고침, 공유 화면을 거쳐 게임으로 돌아왔을 때 기록 복구, 320px 너비 가로 넘침 확인 |
| 배포 빌드 하위 경로 | 로컬의 `/lessons/culture-spot/`에서 공유 주소 복사, 네 장면 이미지, 단서·연습과 기록 복구를 검증했다. |
| QR 검증 | macOS Vision으로 QR 원본과 320px 모바일 화면 캡처, A4 1페이지 PDF의 QR을 해독했다. 해독한 공개 주소를 새 Pixel 7·iPhone 13 에뮬레이션 세션에서 열어 교실 공유 화면이 표시되는지 확인했다. 실기기 카메라와 실제 인쇄물은 검증 범위에 포함하지 않았다. |

## v0.7.0 릴리스 후보

로컬 후보의 변경 사항과 13개 응답 대조, 교육 검토와 파일럿 점검은 [품질 개선 기록](QUALITY_IMPLEMENTATION.md)에 있다. 공개 URL의 v0.6.0 HTML 체크섬 `37f13a89c45b87361a865f88556c7b5abb8c790a13c014a7119120b18b187d37`은 `release/student-start`의 `4a36558`과 일치했다.

## 재현

```sh
npm ci
npm test
npm run build
python3 scripts/package.py
```

정적 웹 ZIP, AI Studio 소스 ZIP과 `SHA256SUMS.txt`는 `release/`에 생성된다. 게임용 CSS, 자바스크립트와 QR PNG는 배포 HTML에 포함되며 WebP 네 장은 상대 경로로 제공한다.

```sh
npm install --no-save --no-package-lock playwright
CULTURE_SPOT_CHROME_CHANNEL=chrome CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ node tests/browser.mjs
npx playwright install webkit
CULTURE_SPOT_ENGINE=webkit CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ node tests/browser.mjs
CULTURE_SPOT_CHROME_CHANNEL=chrome CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ node tests/classroom.mjs
```

로컬 검증에는 `PORT=8733 npm start`로 연 서버를 사용하고, 브라우저 검증 명령의 URL을 `http://127.0.0.1:8733/`으로 설정한다. 편집기와 향후 재게시 절차는 [Google AI Studio 배포 안내](GOOGLE_AI_STUDIO.md)를 참고한다.

macOS에서 모바일 미리보기 QR을 해독해 공개 주소를 여는 흐름까지 검증하려면 아래 명령을 실행한다. 함께 저장되는 PDF는 QR 인쇄 레이아웃 검토에 쓸 수 있다.

```sh
mkdir -p test-results/qr
CULTURE_SPOT_CHROME_CHANNEL=chrome CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ \
  CULTURE_SPOT_QR_SCREENSHOT=test-results/qr/mobile.png \
  CULTURE_SPOT_QR_PRINT=test-results/qr/print.pdf CULTURE_SPOT_QR_VERIFY_SCAN=yes node tests/classroom.mjs
```

## 📚 주요 용어 정리

- 정적 호스팅은 미리 준비한 HTML과 자산을 웹 서버에서 직접 제공하는 방식이다.
- 체크섬은 두 파일의 내용이 같은지 대조하는 값이다.
- 회귀 검증은 변경 후 기존 기능과 기록 호환성이 계속 작동하는지 확인하는 테스트다.
