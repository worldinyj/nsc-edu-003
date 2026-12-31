# CULTURE SPOT

NSC-EDU-003 · 그림 속 원자력안전문화 행동 찾기와 가상 히트맵을 결합한 NSC Academy 웹게임입니다. 작업 전 브리핑, 교대 인수인계, 우려 제기와 답변, 운전경험 학습 회의의 네 장면에서 각각 네 가지 관찰 단서를 찾습니다.

[공개 게임 열기](https://culture-spot.ai.studio/) · [교실 공유 화면](https://culture-spot.ai.studio/#classroom)

## 실행

```sh
python3 -m http.server 8733 --bind 127.0.0.1 --directory public
```

[로컬 게임 열기](http://127.0.0.1:8733/)

그림을 누르거나 **단서 보기**를 켜서 탐색합니다. **가상 히트맵**은 장면별로 고정된 가상 참가자 40명의 예시 선택을 표시합니다. 관찰 기록은 현재 브라우저에 저장됩니다.

v0.2에서는 각 단서의 **판단 연습**에서 대응을 선택하고 근거와 토론 질문을 확인할 수 있습니다. 연습 선택은 열린 탭에서만 유지됩니다. **교실 공유**에서 네 장면의 핵심 단서 16개, 가상 히트맵, 토론 질문을 볼 수 있습니다. **QR 코드**로 수업 화면에 접속 코드를 띄우고, **QR 인쇄**로 교실용 한 장을 출력합니다.

- [제품 및 기술 설계](docs/DESIGN.md)
- [단계별 콘텐츠 강화 및 15분 수업 진행안](docs/CONTENT_EXPANSION.md)
- [배포 및 운영 안내](docs/RELEASE.md)
- [이미지 제작 기록](docs/ART.md)
- [Google AI Studio Build 배포 절차](docs/GOOGLE_AI_STUDIO.md)
- [Google AI Studio Build용 소스 ZIP](release/culture-spot-v0.5.1-ai-studio-source.zip)
- [정적 웹 ZIP](release/culture-spot-v0.5.1.zip)

## 검증 및 패키징

```sh
node --test tests/engine.test.mjs
npm run build
python3 scripts/package.py
```

Chrome이 설치된 환경에서는 로컬 서버 실행 후 Playwright로 화면 흐름을 검증할 수 있습니다. 테스트에 한해 Playwright 설치가 필요합니다.

```sh
npm install --no-save --no-package-lock playwright
CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/browser.mjs
```
