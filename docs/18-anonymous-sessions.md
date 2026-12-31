# 익명 수업 세션 운영

## 강사와 학생

교사용 수업 모드에서 **익명 수업 개설과 반별 집계**를 열고 발급 키, 장면, 참여 시간을 선택합니다. 반마다 코드를 발급한 뒤 학생 참여 링크를 공유합니다. 학생은 링크를 열거나 학생용 시작 화면에서 8자리 코드를 입력합니다. 한 수업에 익명 브라우저 기록 60개까지 참여할 수 있습니다.

학생은 단서를 탐색하거나 판단 선택을 한 뒤 **현재 응답 제출**을 누릅니다. 다시 제출하면 같은 브라우저의 같은 수업 기록을 갱신합니다. 개인 탐색과 수업별 기록은 이 브라우저에서 각각 저장합니다. 학생 이름, 연락처, 자유 서술형 답변은 수집하지 않습니다.

강사는 발급한 브라우저에서 코드를 선택하고 **집계 새로고침**을 누릅니다. 참여 수와 제출 수, 단서 발견 수, 판단 선택별 인원수를 볼 수 있습니다. 수업 참여를 조기 종료하거나 수업 기록을 삭제할 수 있습니다. 강사 발급 키는 발급 권한을 공유하는 비밀이며, 반별 집계 권한은 발급한 브라우저에 따로 저장됩니다.

## 호스팅

- Cloud Run에서 `npm start`로 서버를 실행합니다. 정적 파일만 담은 ZIP으로는 익명 수업 API를 실행할 수 없습니다.
- 프로젝트의 Firestore Native 데이터베이스를 `CULTURE_SESSION_PROJECT`, `CULTURE_SESSION_DATABASE`로 지정합니다. 실행 서비스 계정에 해당 데이터베이스 사용 권한을 부여합니다.
- 32자 이상의 무작위 강사 발급 키를 Secret Manager에서 관리하고 `CULTURE_SESSION_HOST_KEY` 환경 변수로 주입합니다. 승인된 강사에게만 전달합니다.
- `cultureSpotSessions` 컬렉션 그룹에 `purgeAt` TTL을 설정합니다. 수업 코드가 만료되면 신규 참여와 제출이 차단됩니다. 집계는 만료 후 24시간 동안 조회할 수 있습니다. 이후 서버 조회가 차단되고 Firestore TTL이 저장 문서를 비동기로 제거합니다. 강사가 직접 삭제하면 즉시 접근할 수 없습니다.
- 메모리 저장 모드는 로컬 검증 전용입니다. 클라우드 런타임에서는 Firestore를 사용합니다.

[Cloud Run 서비스 계정](https://docs.cloud.google.com/run/docs/securing/service-identity) · [Firestore 트랜잭션](https://firebase.google.com/docs/firestore/manage-data/transactions) · [Firestore TTL](https://docs.cloud.google.com/firestore/native/docs/ttl)

## 검증

`npm test`로 반별 집계 분리, 다른 반에 대한 접근 차단, 만료, 삭제를 확인합니다. `tests/session-mobile.mjs`는 iPhone 13 WebKit 및 Pixel 7 Chrome 환경에서 두 코드를 개설해 참여, 새로고침, 반 이동, 제출, 집계, 종료와 삭제를 확인합니다. 테스트에는 가상 응답만 사용합니다.

## 📚 주요 용어 정리

- **TTL**은 정해진 시각 이후 데이터가 자동 삭제되도록 지정하는 보관 정책입니다.

## Google 강사 로그인 (v0.15.0)

교사용 수업 모드의 **익명 수업 개설과 반별 집계**에서 Google로 로그인합니다. 수업의 개설, 목록, 집계 조회, 종료, 삭제는 지정된 강사 계정으로만 승인합니다. 이전에 만들어 둔 수업도 보관 기간 내에 다른 브라우저에서 같은 계정으로 관리할 수 있습니다. 학생 참여 링크와 익명 응답 기록은 기존 코드와 호환됩니다.

Cloud Run의 `CULTURE_SPOT_GOOGLE_CLIENT_ID`와 `CULTURE_SPOT_ORIGIN`을 설정하고 `CULTURE_SPOT_GOOGLE_CLIENT_SECRET`은 Secret Manager에서 주입합니다. Google 웹 클라이언트의 콜백은 공개 origin의 `/teacher/callback`입니다. 기존 발급 키 서비스 변수는 배포에서 제거합니다. `cultureSpotTeacherAuth` 컬렉션의 `purgeAt` TTL을 활성화합니다. 로그인은 최대 4시간 유지되며 로그아웃하면 서버 세션을 삭제합니다. [Google 서버 측 ID 토큰 검증](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
