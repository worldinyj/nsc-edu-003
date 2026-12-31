# CULTURE SPOT

NSC-EDU-003 · 그림 속 원자력안전문화 행동 찾기와 가상 히트맵을 결합한 NSC Academy 웹게임입니다. 작업 전 브리핑과 교대 인수인계에서 각각 네 가지 관찰 단서를 찾습니다.

## 실행

```sh
python3 -m http.server 8733 --bind 127.0.0.1 --directory public
```

[로컬 게임 열기](http://127.0.0.1:8733/)

그림을 누르거나 **단서 보기**를 켜서 탐색합니다. **가상 히트맵**은 장면별로 고정된 가상 참가자 40명의 예시 선택을 표시합니다. 관찰 기록은 현재 브라우저에 저장됩니다.

- [제품 및 기술 설계](docs/DESIGN.md)
- [배포 및 운영 안내](docs/RELEASE.md)
- [이미지 제작 기록](docs/ART.md)
- [Google AI Studio Build 배포 절차](docs/GOOGLE_AI_STUDIO.md)
- [Google AI Studio Build용 소스 ZIP](release/culture-spot-v0.1.0-ai-studio-source.zip)
- [정적 웹 ZIP](release/culture-spot-v0.1.0.zip)

## 검증 및 패키징

```sh
node --test tests/engine.test.mjs
python3 scripts/package.py
```

Chrome이 설치된 환경에서는 로컬 서버 실행 후 Playwright로 화면 흐름을 검증할 수 있습니다. 테스트에 한해 Playwright 설치가 필요합니다.

```sh
npm install --no-save --no-package-lock playwright
CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/browser.mjs
```
