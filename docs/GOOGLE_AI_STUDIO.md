# Google AI Studio Build 배포

NSC-EDU-003 CULTURE SPOT은 Google AI Studio의 **Build 모드 웹앱**으로 가져오고 **Publish**를 통해 Cloud Run에 게시한다. 게임 안에 Gemini 호출이나 계정 기능이 없어 앱 코드에서 API 키와 Firebase 설정을 요구하지 않는다.

## 현재 운영 기준

[공개 운영 주소](https://culture-spot.ai.studio/)와 [기존 CULTURE SPOT 편집기](https://aistudio.google.com/apps/49176fef-c9c6-4700-866e-d646fa0907a7?showAssistant=true&showPreview=true)를 사용한다. v0.5.1 교실 공유 QR과 인쇄 기능을 기존 주소에 공개했다. [배포 안내](RELEASE.md)에 공개 응답과 검증 기록이 있다.

## 기존 앱에 다음 버전 적용

1. 업데이트한 소스에서 `npm test`, `npm run build`, `python3 scripts/package.py`를 실행한다.
2. 기존 편집기의 **Code → Add items to file explorer → Upload Zip file**에서 검토한 파일 묶음을 적용한다. `src/index.html`과 `public/`의 게임 코드·자산, `scripts/build.mjs`를 함께 대조한다. 동시 변경 충돌이 나타나면 대상 버전과 파일 차이를 확인하고 적용을 결정한다.
3. **Preview → Mobile**에서 네 장면, 단서와 판단 연습 각 16개, 가상 히트맵과 기존 기록·새로고침 복구를 확인한다. 교실 공유 주소를 복사해 새 모바일 세션에서 열고, 장면 바로가기와 수동 복사 안내를 확인한다. 투사용 QR과 인쇄본을 각각 해독해 `https://culture-spot.ai.studio/#classroom`이 열리는지 점검한다.
4. 공개 갱신이 필요한 릴리스에서 기존 앱의 **Publish → Republish**를 사용한다. 같은 주소에서 `node scripts/verify-release.mjs https://culture-spot.ai.studio/`로 v0.6.0 후보 HTML과 장면 원본·썸네일·QR 응답을 대조한다. 장면 QR은 미리보기에서도 공개 주소를 열므로 후보 화면은 미리보기의 장면별 링크로 검증한다.

## 처음 가져오는 경우

1. [GitHub main](https://github.com/worldinyj/nsc-edu-003/tree/main) 또는 `python3 scripts/package.py`로 생성한 AI Studio 소스 ZIP을 기준으로 작업한다.
2. Build 시작 화면의 입력창에서 **파일 추가(+) → Import from GitHub**를 선택한다. 해당 저장소를 가져와 앱 이름을 **CULTURE SPOT**으로 설정한다. [Google Build 공식 가이드](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)
3. Preview에서 네 그림과 열여섯 개의 단서를 확인한다. 가상 히트맵, 모바일 레이아웃, 새로고침 후 복구를 점검한다.
4. Preview 확인 후 AI Studio의 **Publish**에서 대상 Google Cloud 프로젝트와 게시 범위를 확인하고 배포한다. 생성된 주소를 대상 참가자의 브라우저에서 열어 3단계 검증을 반복한다.

## Build에서 실행 확인이 필요할 때 쓰는 요청

> 가져온 NSC-EDU-003 CULTURE SPOT 웹앱의 Preview를 실행해 주세요. `npm run dev`로 미리 보고, `npm run build`와 `npm start`로 운영 시작을 확인해 주세요. 게임 동작, 한글 문구, 이미지, 열여섯 단서 좌표, 가상 참가자 40명이 분모인 히트맵을 유지해 주세요. 서버는 환경변수 PORT를 사용합니다. Preview에서 네 장면, 히트맵과 새로고침 후 진행 복구를 확인한 뒤 검증 결과를 알려 주세요.

## 로컬 검증

```sh
npm ci
npm test
npm run build
PORT=8080 npm start
```

브라우저 검증과 공개 파일의 체크섬 확인은 [배포 안내](RELEASE.md)의 명령을 따른다.
