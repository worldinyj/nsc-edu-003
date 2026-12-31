# CULTURE SPOT v0.4.0 배포와 검증

공개 운영 주소는 [CULTURE SPOT](https://culture-spot.ai.studio/)이다. [기존 Google AI Studio Build 앱](https://aistudio.google.com/apps/49176fef-c9c6-4700-866e-d646fa0907a7?showAssistant=true&showPreview=true)에서 같은 주소로 게시된 버전은 v0.4.0이다. [배포 기준 커밋 `0d7638b`](https://github.com/worldinyj/nsc-edu-003/commit/0d7638b5f1ab7809a2e7cb31e48f45d0f0a90c0b)의 런타임 소스와 빌드 결과를 GitHub `main`의 기준으로 사용한다.

## 콘텐츠와 호환성

- 작업 전 브리핑, 교대 인수인계, 우려 제기와 답변, 운전경험 학습 회의에 단서와 판단 연습 각 16개가 있다. 선택지별 피드백은 총 48개다.
- 가상 히트맵의 분모는 장면별 가상 참가자 40명이다. 교육용 진행안은 [콘텐츠 강화 문서](CONTENT_EXPANSION.md)에 있다.
- v0.2와 v0.3의 탐색 기록은 동일한 브라우저 저장 키로 복구한다. 네 장면을 모두 탐색한 뒤 새로고침하면 16개 발견 기록이 복구된다.

## 공개판 대조 기록

2027-01-01 KST에 인증 정보 없이 공개 URL의 HTML과 WebP 네 장을 요청했다. 응답은 모두 HTTP 200이었고, 로컬 빌드와 공개 배포의 파일 내용이 일치했다.

| 공개 경로 | SHA-256 |
| --- | --- |
| `/` | `a38e7a87bd78e753a602ee8ab1fc2b9303d15268304d90fc10b78882a6d911bf` |
| `/assets/briefing.webp` | `1d80c7d1bd4e7b975260f19117cea8c03b8bdb05b8e274363600cb5605fb890e` |
| `/assets/handover.webp` | `0a4edcb898f19994eefb7e761b865d25bb9bdac2b95108cff466b1a45c07fabb` |
| `/assets/raising-concerns.webp` | `0ae28288392b0e366914f099dd3b8dd701d4a79f6a72f92f4778c4cb3ef418bb` |
| `/assets/operating-experience.webp` | `e8420fb4cd0eef986eca455079476cb41cd2af1c3d2323d793996f64a78b0e67` |

## 회귀 검증

| 환경 | 확인 항목 |
| --- | --- |
| Node 단위 테스트 7개 | 단서 좌표와 자산, 가상 집계, 손상된 저장 데이터, v0.2의 두 장면과 v0.3의 세 장면 기록 복구, 판단 연습 데이터 |
| Chrome 데스크톱 및 Pixel 7 모바일 에뮬레이션 | 좌표 터치, 키보드, 초기화, 네 장면과 단서 16개, 판단 연습 피드백 48개, 히트맵 수치 16개, 기존 기록 복구 및 새로고침 후 16개 복구 |
| WebKit 데스크톱 및 iPhone 13 모바일 에뮬레이션 | 같은 브라우저 검증 흐름 |

## 재현

```sh
npm ci
npm test
npm run build
python3 scripts/package.py
```

정적 웹 ZIP, AI Studio 소스 ZIP과 `SHA256SUMS.txt`는 `release/`에 생성된다. 게임용 CSS와 자바스크립트는 배포 HTML에 포함되며 WebP 네 장은 상대 경로로 제공한다.

```sh
npm install --no-save --no-package-lock playwright
CULTURE_SPOT_CHROME_CHANNEL=chrome CULTURE_SPOT_TEST_URL=https://culture-spot.ai.studio/ node tests/browser.mjs
npx playwright install webkit
CULTURE_SPOT_ENGINE=webkit CULTURE_SPOT_TEST_URL=https://culture-spot.ai.studio/ node tests/browser.mjs
```

로컬 검증에는 `PORT=8733 npm start`로 연 서버를 사용하고, 브라우저 검증 명령의 URL을 `http://127.0.0.1:8733/`으로 설정한다. 편집기와 향후 재게시 절차는 [Google AI Studio 배포 안내](GOOGLE_AI_STUDIO.md)를 참고한다.

## 📚 주요 용어 정리

- 정적 호스팅은 미리 준비한 HTML과 자산을 웹 서버에서 직접 제공하는 방식이다.
- 체크섬은 두 파일의 내용이 같은지 대조하는 값이다.
- 회귀 검증은 변경 후 기존 기능과 기록 호환성이 계속 작동하는지 확인하는 테스트다.
