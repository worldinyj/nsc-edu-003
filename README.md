# CULTURE SPOT

NSC-EDU-003 · 그림 속 원자력안전문화 행동 찾기와 가상 히트맵을 결합한 NSC Academy 웹게임입니다. 작업 전 브리핑, 교대 인수인계, 우려 제기와 답변, 운전경험 학습 회의의 네 장면에서 각각 네 가지 관찰 단서를 찾습니다.

[공개 게임 열기](https://culture-spot.ai.studio/) · [학생용 시작 화면](https://culture-spot.ai.studio/#student) · [교실 공유](https://culture-spot.ai.studio/#classroom) · [교사용 수업 모드](https://culture-spot.ai.studio/#teach) · [배포 기준과 검증 기록](docs/RELEASE.md)

운영판 v0.10.1은 v0.10.0의 역할별 링크, 발표 문장 복사와 강사 모둠 집계를 제공한다. **교사용 수업 모드**에서 네 장면 중 하나와 10·15·30분 수업을 고르고 준비, 개별 탐색, 결과 공개, 토론을 진행한다. 학생용 QR은 선택한 장면을 바로 열며, 장면마다 두 역할의 후속 연습이 있다.

## 실행

```sh
PORT=8733 npm start
```

[로컬 게임 열기](http://127.0.0.1:8733/)

그림을 누르거나 **단서 보기**를 켜서 탐색합니다. **가상 히트맵**은 장면별로 고정된 가상 참가자 40명의 예시 선택을 표시합니다. 관찰 기록은 현재 브라우저에 저장됩니다.

네 장면에 단서와 판단 연습이 각각 16개 있고, 선택지별 해설 48개를 제공한다. 발견 기록, 판단 선택과 복습 목록은 같은 브라우저에서 새로고침 후 복구된다. 교사용 단계와 모둠 집계는 같은 탭에서 복구된다.

- [v0.7.0 서비스 품질 개선 및 검증 기록](docs/QUALITY_IMPLEMENTATION.md)
- [강사용 수업 안내](docs/PILOT_GUIDE.md)
- [수업 파일럿 운영안과 로컬 관찰 기록지](docs/PILOT_PROTOCOL.md)
- [15분 모의 수업 검증 및 수업 전 점검표](docs/REHEARSAL_CHECKLIST.md)
- [v0.11.0 마무리 평가와 검수표](docs/ASSESSMENT_REVIEW.md)
- [배포 검증과 장애 복구](docs/DEPLOYMENT_RUNBOOK.md)
- [제품 및 기술 설계](docs/DESIGN.md)
- [단계별 콘텐츠 강화 및 15분 수업 진행안](docs/CONTENT_EXPANSION.md)
- [이미지 제작 기록](docs/ART.md)
- [소리 설정 및 제작 기록](docs/SOUND.md)
- [Google AI Studio Build 배포 절차](docs/GOOGLE_AI_STUDIO.md)

## 검증 및 패키징

```sh
npm ci
npm test
npm run build
python3 scripts/package.py
```

위 명령은 `release/`에 정적 웹 ZIP, AI Studio 소스 ZIP과 체크섬을 생성합니다. 로컬 수업용으로 묶을 때는 `python3 scripts/package.py --local`을 실행합니다. 로컬 수업용 ZIP에는 게임, 캐릭터, 음원, 서버, 파일럿 기록지와 수업 전 점검표가 들어 있습니다. Playwright는 브라우저 검증에만 사용합니다. 로컬 서버가 실행되면 Chrome과 WebKit에서 같은 흐름을 검증할 수 있습니다.

```sh
npm install --no-save --no-package-lock playwright
CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/browser.mjs
npx playwright install webkit
CULTURE_SPOT_ENGINE=webkit node tests/browser.mjs
CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/classroom.mjs
CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/service-quality.mjs
CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ CULTURE_SPOT_ENGINE=webkit node tests/service-quality.mjs
CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/interaction.mjs
node scripts/verify-release.mjs http://127.0.0.1:8733/ dist
```
