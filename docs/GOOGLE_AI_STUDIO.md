# Google AI Studio Build 배포

NSC-EDU-003 CULTURE SPOT은 Google AI Studio의 **Build 모드 웹앱**으로 가져오고 **Publish**를 통해 Cloud Run에 게시한다. 게임 안에 Gemini 호출이나 계정 기능이 없어 앱 코드에서 API 키와 Firebase 설정을 요구하지 않는다.

## 검증한 AI Studio 편집기

[GitHub 저장소](https://github.com/worldinyj/nsc-edu-003)에서 가져온 [CULTURE SPOT 편집기](https://aistudio.google.com/apps/49176fef-c9c6-4700-866e-d646fa0907a7?showAssistant=true&showPreview=true)가 준비되어 있다. 동일 계정으로 기존 편집기를 열어 게시를 이어갈 수 있다.

## 기존 앱에 콘텐츠 강화본 적용

[v0.2 소스 ZIP](../release/culture-spot-v0.2.0-ai-studio-source.zip)의 파일을 기존 편집기의 코드와 대조해 적용한다. 게임 원본은 `src/index.html`, `public/app.mjs`, `public/scenes.mjs`, `public/style.css`에 있으며 `npm run build`로 인라인 배포 HTML을 다시 생성한다. 기존 편집기의 빌드가 이 경로를 지원하도록 ZIP의 `scripts/build.mjs`도 함께 확인한다. 기존 앱에서 두 장면과 판단 연습이 표시되는지 확인한 뒤 같은 게시 주소를 갱신할 수 있다.

## 처음 가져오는 경우

1. [Build용 소스 ZIP](../release/culture-spot-v0.2.0-ai-studio-source.zip)을 풀고, 루트에 들어 있는 파일을 003 전용 GitHub 저장소에 올린다.
2. Build 시작 화면의 입력창에서 **파일 추가(+) → Import from GitHub**를 선택한다. 해당 저장소를 가져와 앱 이름을 **CULTURE SPOT**으로 설정한다. [Google Build 공식 가이드](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)
3. Preview에서 두 그림과 여덟 개의 단서를 확인한다. 가상 히트맵, 모바일 레이아웃, 새로고침 후 복구를 점검한다.
4. Preview 확인 후 AI Studio의 **Publish**에서 대상 Google Cloud 프로젝트와 게시 범위를 확인하고 배포한다. 생성된 주소를 대상 참가자의 브라우저에서 열어 3단계 검증을 반복한다.

## Build에서 실행 확인이 필요할 때 쓰는 요청

> 가져온 NSC-EDU-003 CULTURE SPOT 웹앱의 Preview를 실행해 주세요. `npm run dev`로 미리 보고, `npm run build`와 `npm start`로 운영 시작을 확인해 주세요. 게임 동작, 한글 문구, 이미지, 여덟 단서 좌표, 가상 참가자 40명이 분모인 히트맵을 유지해 주세요. 서버는 환경변수 PORT를 사용합니다. Preview에서 두 장면, 히트맵과 새로고침 후 진행 복구를 확인한 뒤 검증 결과를 알려 주세요.

## 로컬 검증

```sh
npm ci
npm test
npm run build
PORT=8080 npm start
```

Build용 소스 ZIP을 별도 폴더에 풀어 의존성 설치, 단위 테스트, 프로덕션 빌드 및 서버의 Chrome 플레이를 확인했다.

AI Studio 편집기에서 그림 탐색 화면이 렌더링되는 것을 확인했다. 편집기 프레임에는 Launch 오버레이가 남아 있어 실제 조작 검증은 같은 AI Studio 개발 미리보기를 별도 Chrome 탭에서 열어 진행했다. 두 장면 이미지, 단서 8개, 가상 응답 36/40명(90%)과 34/40명(85%), 새로고침 후 8/8 복구와 초기화 모두 통과했다. 공개 게시를 실행하지 않았다.
