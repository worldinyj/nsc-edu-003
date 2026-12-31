# CULTURE SPOT v0.5.1 배포와 검증

공개 운영 주소는 [CULTURE SPOT](https://culture-spot.ai.studio/)이다. 기존 Google AI Studio Build 앱을 사용해 같은 주소에서 v0.5.1을 게시했다.

## 콘텐츠

- [교실 공유](https://culture-spot.ai.studio/#classroom)에서 네 장면의 핵심 단서 16개, 가상 히트맵, 토론 질문을 한곳에서 확인한다. **QR 코드**를 열어 화면에 띄우거나 **QR 인쇄**로 접속 주소와 함께 한 장에 출력한다.
- 첫 화면에 ‘그림에서 찾는 원자력안전문화’를 표시한다.
- 작업 전 브리핑, 교대 인수인계, 우려 제기와 답변, 운전경험 학습 회의의 단서 16개에 추가 확인 포인트, 공통언어 연결, 판단 연습과 토론을 제공한다.
- 판단 연습의 선택지 48개에 선택별 피드백을 제공한다. 가상 히트맵의 분모는 장면별 40명이다.
- 수업에 사용할 15분 진행안과 다음 단계는 [콘텐츠 강화 문서](CONTENT_EXPANSION.md)에 있다.

## 검증

- 단위 테스트 7개 통과. 단서의 좌표, 히트맵 비율, 진행 복구, 16개 연습 데이터의 구성을 점검했다.
- 인증 정보 없이 교실 공유 주소에 HTTP 200으로 접속했다. 공개 HTML을 배포 빌드와 대조한다.
- 공개 사이트의 Chrome 데스크톱·모바일에서 그림의 단서 16개, 키보드, 히트맵, 진행 복구와 초기화를 확인했다. 모바일 터치로 16개 판단 연습의 48개 피드백, 토론 문구와 화면 읽기 안내의 줄 구분을 점검했다.
- Chrome의 링크 복사, Pixel 7 Chrome과 iPhone 13 Safari(WebKit) 에뮬레이션의 새 세션 직접 접속, 히트맵 4개, 단서와 토론 질문 16개, 장면 바로가기 새로고침, 수동 복사 안내와 게임 복귀 후 진행 유지가 통과했다.

## 재현과 배포

- [Google AI Studio 배포 절차](GOOGLE_AI_STUDIO.md)
- [정적 배포 ZIP](../release/culture-spot-v0.5.1.zip) · [AI Studio 소스 ZIP](../release/culture-spot-v0.5.1-ai-studio-source.zip) · [SHA-256](../release/SHA256SUMS.txt)

배포 HTML에 CSS, JavaScript와 QR PNG를 내장했다. WebP 네 장은 기존 상대 경로로 제공하며 별도 API 키나 런타임 의존성은 없다. `npm run build`는 편집용 소스에서 `public/index.html`과 `dist/`를 생성한다.

## 📚 주요 용어 정리

- 정적 호스팅은 미리 준비한 HTML과 자산을 웹 서버에서 직접 제공하는 방식이다.
- 체크섬은 배포 전후 파일이 같은지 대조하는 값이다.
