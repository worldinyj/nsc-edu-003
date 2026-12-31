# CULTURE SPOT

NSC-EDU-003 · 그림 속 원자력안전문화 행동 찾기와 가상 히트맵을 결합한 NSC Academy 웹게임입니다. 작업 전 브리핑, 교대 인수인계, 우려 제기와 답변, 운전경험 학습 회의의 네 장면에서 각각 네 가지 관찰 단서를 찾습니다.

[공개 게임 열기](https://culture-spot.ai.studio/) · [학생용 시작 화면](https://culture-spot.ai.studio/#student) · [교실 공유](https://culture-spot.ai.studio/#classroom) · [교사용 수업 모드](https://culture-spot.ai.studio/#teach) · [배포 기준과 검증 기록](docs/RELEASE.md)

v0.6.0에는 학생용 시작 화면과 장면별 링크·QR이 있습니다. 교실 공유에서 **공유할 화면**을 고르고 **공유 링크 복사** 또는 **QR 코드**를 누릅니다. 장면 링크는 해당 그림을 바로 엽니다.

v0.7.0의 교사용 수업 모드는 네 장면 중 하나와 10·15·30분 수업을 선택하고 준비, 개별 탐색, 결과 공개, 토론을 순서대로 진행합니다. 학생용 QR은 선택한 장면을 엽니다.

v0.9.0의 **후속 역할 연습**에는 네 장면을 잇는 가상 사례, 역할별 과제 8개와 응답 예시·확인 기준이 있다. 학생은 장면에서, 강사는 수업 모드의 **토론** 단계에서 연습을 연다.

v0.10.0 후보는 역할별 링크를 모바일에 나눠주고, 짝의 발표 문장을 준비한 뒤, 강사가 토론에서 기준별 모둠 수를 기록하는 흐름을 추가한다.

## 실행

```sh
python3 -m http.server 8733 --bind 127.0.0.1 --directory public
```

[로컬 게임 열기](http://127.0.0.1:8733/)

그림을 누르거나 **단서 보기**를 켜서 탐색합니다. **가상 히트맵**은 장면별로 고정된 가상 참가자 40명의 예시 선택을 표시합니다. 관찰 기록은 현재 브라우저에 저장됩니다.

네 장면에 단서와 **판단 연습**이 각각 16개 있습니다. 선택지 48개에 응답별 해설을 제공합니다. 발견 기록은 새로고침 후에도 복구되며, 판단 연습 선택은 열린 탭에서만 유지됩니다. v0.5.0의 **교실 공유** 화면에서 네 장면의 단서, 가상 히트맵과 토론 질문을 함께 볼 수 있고, 진행 기록 없이 링크를 공유할 수 있습니다.

- [v0.7.0 서비스 품질 개선 및 검증 기록](docs/QUALITY_IMPLEMENTATION.md)
- [강사용 파일럿 안내](docs/PILOT_GUIDE.md)
- [제품 및 기술 설계](docs/DESIGN.md)
- [단계별 콘텐츠 강화 및 15분 수업 진행안](docs/CONTENT_EXPANSION.md)
- [이미지 제작 기록](docs/ART.md)
- [Google AI Studio Build 배포 절차](docs/GOOGLE_AI_STUDIO.md)

## 검증 및 패키징

```sh
npm ci
npm test
npm run build
python3 scripts/package.py
```

위 명령은 `release/`에 정적 웹 ZIP, AI Studio 소스 ZIP과 체크섬을 생성합니다. Playwright는 브라우저 검증에만 사용합니다. 로컬 서버가 실행되면 Chrome과 WebKit에서 같은 흐름을 검증할 수 있습니다.

```sh
npm install --no-save --no-package-lock playwright
CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/browser.mjs
npx playwright install webkit
CULTURE_SPOT_ENGINE=webkit node tests/browser.mjs
CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/classroom.mjs
CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ CULTURE_SPOT_CHROME_CHANNEL=chrome node tests/service-quality.mjs
CULTURE_SPOT_TEST_URL=http://127.0.0.1:8733/ CULTURE_SPOT_ENGINE=webkit node tests/service-quality.mjs
node scripts/verify-release.mjs http://127.0.0.1:8733/
```
