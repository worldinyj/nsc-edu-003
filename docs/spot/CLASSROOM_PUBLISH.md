# CULTURE SPOT SP 수업 서버 · AI Studio 게시 흐름 안내

결정(2027-01-02, Robert): 세션은 서버 메모리, 호스팅은 AI Studio → Cloud Run 게시 흐름.
이 묶음은 아직 아무 곳에도 게시하지 않았다. 운영 배포 **NO-GO** (승인 콘텐츠·그림·전문가 검토 전).

## 묶음: `culture-spot-sp-classroom.zip`
- `npm start` 한 명령으로 동작한다.
  - `SPOT_APPROVED`가 없으면: 지금 미리보기와 같은 정적 화면만(세션·수집·QR 없음).
  - `SPOT_APPROVED=1`이면: 운영 수업 서버. 강사는 Google 로그인, 교육생은 익명 참가, 강사·프로젝터 화면에 참가 QR.
- 콘텐츠가 `approved`가 아니면 운영 모드라도 세션을 만들 수 없다(409). 지금 콘텐츠는 모두 draft다.

## 승인 뒤 순서 (각 단계는 Robert의 허락 뒤)
1. AI Studio 앱에 ZIP을 올린다(Code → + → Upload Zip). 이때는 미리보기만 보인다.
2. 게시(Publish)해 Cloud Run 주소(`https://…run.app`)를 받는다. 게시하면 누구나 열 수 있는 주소가 생긴다.
3. Google Cloud에서 OAuth 클라이언트(웹)를 만들고 승인된 리디렉션 URI에 `{주소}/teacher/callback`을 넣는다.
4. 앱의 Secrets에 넣는다(값은 채팅이나 저장소에 쓰지 않는다):
   - `CULTURE_SPOT_ORIGIN` = 2단계 주소(끝에 `/` 없이)
   - `CULTURE_SPOT_GOOGLE_CLIENT_ID`, `CULTURE_SPOT_GOOGLE_CLIENT_SECRET`
   - `CULTURE_SPOT_TEACHER_EMAIL` = 허용할 강사 Google 계정 1개
   - `SPOT_APPROVED` = `1` (승인 콘텐츠를 넣은 뒤에만)
   - (선택) `SPOT_ACCESS_LOG` = `1`이면 요청마다 JSON 한 줄 기록(경로 틀·상태·시간만).
   - (선택) `SPOT_STORE_FILE` = 세션을 적어 둘 파일 경로. 볼륨을 붙인 경우에만 의미가 있다. 없으면 메모리만.
5. 다시 게시한다. Cloud Run 서비스의 최대 인스턴스를 **1**로 둔다(세션이 서버 메모리에 있어서 여러 대로 나뉘면 참가가 끊긴다).
6. 5~10명 → 30명 → 100명 파일럿, 최후열 QR 인식, 실제 iOS/Android·스크린리더 점검.

## 공개 주소 (Robert, Jan 2)
- 교육생에게 주는 주소와 QR은 **`https://…run.app`** 주소다. 강사가 다른 링크로 강사 화면을 열어도 참가 링크·QR은 `CULTURE_SPOT_ORIGIN`(run.app)으로 만든다.
- 짧은 AI Studio 공유 링크(주소에 ai가 들어가는 것)도 함께 쓰고 싶다는 요청이 있다. 그 링크가 run.app으로 넘겨 주는지, 화면을 틀 안에 넣는지는 게시 뒤에 확인한다. 틀 안에 넣는 방식이면 지금 보안 설정(frame-ancestors 'none')이 막으므로, 그때 AI Studio 주소만 허용하도록 고친다. Google 로그인은 run.app 주소에서만 된다.

## 주의
- AI Studio 게시는 `npm run build`를 먼저 돌린다. 이 묶음의 build는 할 일이 없어 안내문만 찍는다(없으면 게시가 "Script not found build"로 실패한다).
- 수업 중 서버가 다시 켜지면 그 세션은 사라진다. 강사가 새 세션을 만들면 된다.
- 강사 로그인 뒤 `/teacher`는 `/#teach`(강사 화면)로 돌아간다. 쓰기 요청은 같은 주소에서 온 것만 받는다.


## 상태 확인

호스트의 상태 확인(health check)은 `/api/spot/health`를 쓴다. Cloud Run은 `/healthz`를 가로챌 수 있어 그 주소는 쓰지 않는다.
