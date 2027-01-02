# CULTURE SPOT SP → Google AI Studio Build 인계

주의: 기존 CULTURE SPOT 편집기는 **공개 운영판**과 연결되어 있다. SP 트랙은 그 편집기에 올리거나 Publish하지 않는다. 새 비공개 앱으로만 가져온다.

1. `culture-spot-sp-static-preview.zip`(정적 미리보기)을 새 Build 앱에 Upload Zip으로 가져온다. GitHub 가져오기는 main만 불러오므로 개발 브랜치는 ZIP을 쓴다.
2. 기존 엔진·스택(바닐라 ES 모듈) 유지. 외부 분석·광고·AI API·비밀값·Firebase를 추가하지 않는다. Gemini가 파일을 자동 수정하면 적용하지 말고 GitHub 소스와 SHA256으로 비교한다.
3. Preview → Mobile에서 확인: 3장면×4영역, 핫스폿과 텍스트 목록, 선택 확정 전 해설 없음, 확정 후 속성·설명, "처음부터 다시", 검토 전 초안 안내, `#projector`의 "합성 데모 보기"(합성 데이터 표시, 숨김 영역 문구).
4. 정적 미리보기에는 서버가 없어 `#join`·`#teach`는 "로컬 서버에서만" 안내가 정상이다. 수업 흐름은 로컬에서 `npm run spot:serve`(127.0.0.1:8740, 모의)로 확인한다.
5. 미리보기 안에서 해시(`#projector=…`)가 사라지면 프로젝터 키 입력칸을 쓴다.
6. Publish, 공개 범위, Cloud Run, 실제 QR은 운영 승인 전 하지 않는다(NO-GO).

## 2027-01-02 실제 적용 기록

- Robert의 Google 계정에 새 앱 **CULTURE SPOT SP 미리보기**(앱 ID 45d44ba6-3d7c-4ecb-a978-c5439b61b52f)를 만들었다. 기존 공개 운영판 앱은 건드리지 않았다. Publish·공유 설정 변경 없음.
- 빈 자리표시 프롬프트로 앱을 만든 뒤 Code → + → Upload Zip file로 `culture-spot-sp-aistudio.zip`(npm start = 정적 미리보기 서버, 포트 3000, 의존성 없음)을 올리고 저장했다. Gemini 자동 수정 요청은 없었다.
- Preview에서 확인: `/spot/#play` 3장면, 1번 영역 선택 → 실천 선택 → 확정 후 "주된 해석" 안내와 해설, `/spot/#projector` 합성 데모 히트맵과 "합성 데이터" 표시, 서버 로그 오류 없음.
- 앱에는 자리표시로 생성된 Vite 파일(src/, index.html, vite.config.ts 등)이 남아 있지만 `npm start`가 server.mjs만 실행하므로 쓰이지 않는다.
