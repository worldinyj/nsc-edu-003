# CULTURE SPOT SP 수용 시험 매트릭스

결과는 2027-01-02 클라우드 작업 공간의 로컬·합성 검증이다. 운영 승인 아님.

| 기준 | 시험 | 결과 |
| --- | --- | --- |
| JSON 10원칙/40속성, 역할 4 | tests/spot/engine.test.mjs | 통과 |
| 3×4 영역, 고유 ID, 좌표 경계, 참조, 판본·검토 필드 | engine.test.mjs, `npm run lint` | 통과 |
| 미승인 콘텐츠 발행 거부 | engine(requireApproved), server(approved 모드 409) | 통과 |
| 선택 전 정답 비노출(화면) | dom.test.mjs | 통과 |
| 선택 전 정답 비노출(데이터) | server.test.mjs(공개 판본 scenes.json, reveal 단계 전 403) | 통과(수업 서버). 정적 미리보기는 전체 JSON 포함 |
| 강사·교육생·프로젝터 화면과 실제 서버 연동 | tests/spot/ui-server-integration.mjs | 통과 19/19 |
| 12영역 선택·분류·해설·진행·재방문·초기화 | dom.test.mjs | 통과 |
| 좌표/텍스트 목록 동등 | dom.test.mjs | 통과 |
| 합성 히트맵 소수·희소·보완 숨김, 원시 선택 비노출 | aggregate.test.mjs, dom.test.mjs | 통과 |
| 역할·만료·중복·재접속·종료·타인 접근 금지 | server.test.mjs | 통과(모의) |
| 이전 응답 자동 재송신 0건 | server.test.mjs, 통합 스크립트 | 통과(0건) |
| 실제 QR 프리뷰 차단 | server(qrAllowed false), dom(#teach 자리 표시) | 통과 |
| 참가 코드 프로젝터 표시·코드 링크 참가·영역별 제출 인원(선택 비노출) | server(진행 상태 시험), e2e(Chromium·WebKit) | 통과 |
| 운영 모드: QR 해독, 강사 로그인 필수·로컬 토큰 거부, 같은 출처 쓰기 | qr(구조·jsQR 해독), server(운영 모드 시험), dom(로그인 링크·QR) | 통과(배포 전) |
| 화면 QR 실제 해독(강사·프로젝터, 먼 자리 흉내), 해독 주소로 휴대폰 참가 | e2e 운영 리허설(Chromium·WebKit) | 통과(실물 스캔 전) |
| 10원칙·40속성 공식 원문 대조 | 수동 대조 스크립트(1월 2일) | 통과 |
| 종료 후 익명 수업 정리·CSV(숨김 규칙 유지) | dom, e2e(Chromium CSV) | 통과 |
| 선택 파일 저장소로 재시작 복구(토큰 원문 없음) | server.test 2건 | 통과 |
| 연결 끊김 안내와 복구(실제 브라우저 오프라인) | dom, e2e 운영 리허설(두 엔진) | 통과 |
| 상태 확인·HSTS·연결 시간 제한 | server.test | 통과 |
| 합성 300명 부하(한꺼번에·3초 리듬) | load.test | 통과(실물 파일럿 전) |
| 정적 ETag·gzip, 요청 번호·접속 기록(개인 정보 없음), API 퍼즈 1,500건 500 없음 | server.test | 통과 |
| 같은 Wi-Fi 교실 100명 참가(주소당 정상 참가 무제한, 틀린 코드만 분당 60회) | server.test.mjs, load.test.mjs | 통과 |
| 합성 부하 10→30→100명 | load.test.mjs | 통과(로컬 p95 60·96·252ms, 중복 409, 재송신 0, 30분 유지·120분 삭제) |
| 기존 v0.11 회귀 | tests/engine.test.mjs | 통과 12/12 |
| 실제 브라우저 E2E(Chromium) | tests/spot/e2e.mjs, GitHub Actions spot-e2e(개발 브랜치 전용) | 통과 69/69: 320·390·가로·200% 확대 상당·데스크톱, 44px, 가로 넘침 없음, 키보드, 감소 모션, 강사·교육생 6명·프로젝터, 콘솔·CSP 오류 0 |
| 실제 브라우저 E2E(WebKit) | tests/spot/e2e.mjs(SPOT_E2E_ENGINE=webkit), GitHub Actions | 통과 69/69 |
| 자동 접근성 점검(axe-core, WCAG 2.1 A/AA) | e2e.mjs 안 5개 화면, Chromium·WebKit | 심각·치명 위반 0 (번호 핫스폿 이름 불일치를 찾아 고침) |
| iOS/Android·스크린리더·최후열 QR·5~10→30→100명 | – | 승인 후 별도 |
