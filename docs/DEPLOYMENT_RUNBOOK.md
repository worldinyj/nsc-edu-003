# CULTURE SPOT 배포와 장애 복구

- 운영 주소 [CULTURE SPOT](https://culture-spot.ai.studio/)
- 게시·복구 담당 NSC Academy 운영자 Kevin 또는 해당 AI Studio 앱의 게시 권한을 위임받은 운영자. [기존 앱 편집기](https://aistudio.google.com/apps/49176fef-c9c6-4700-866e-d646fa0907a7?showAssistant=true&showCode=true)
- 문제 접수는 운영 담당자에게 수업 시간과 증상을 전달한다. 공개 재현이 가능한 결함은 학생 정보 없이 화면 주소, 발생 시각, 기기·브라우저, 증상을 남긴다. [저장소 Issues](https://github.com/worldinyj/nsc-edu-003/issues)

## v0.13.0 이후 Cloud Run 배포

1. Google Cloud의 `st-rpa-try` 프로젝트에서 `asia-southeast1`의 `culture-spot` 서비스와 현재 트래픽 리비전을 확인한다.
2. 검증한 소스 커밋을 Cloud Run 소스 배포로 올린다. `--no-traffic`과 임시 태그를 사용한다. 익명 수업 데이터베이스와 Secret Manager 참조, 기존 실행 계정은 이어서 사용한다.
3. 태그 주소에서 `npm run release:check -- <주소> dist`와 파일럿 기록·익명 수업을 확인한다. 이후 `gcloud run services update-traffic culture-spot --to-revisions=<검증된 리비전>=100 --region=asia-southeast1 --project=st-rpa-try`로 기존 공개 주소를 전환한다.
4. 공개 주소에서 검증을 반복한다. 장애가 발생하면 같은 명령에서 직전 정상 리비전을 지정한다. 수업 검증에 사용한 가상 세션은 삭제하고 임시 태그를 제거한다.

아래 AI Studio 절차는 초기 정적 운영판의 기록이다.

## 배포 전에

1. 현재 공개 HTML과 빌드 해시가 일치하는 커밋 또는 태그를 찾는다. 해당 커밋에서 만든 이전 소스 ZIP과 체크섬, AI Studio 버전 기록의 스냅샷 시각을 보존한다. 출시 후보와 이전 버전의 `dist/`를 서로 다른 작업 폴더에 둔다.
2. 후보에서 `npm test`, `npm run build`, `python3 scripts/package.py`를 실행한다. `release/SHA256SUMS.txt`를 비교해 같은 커밋에서 같은 ZIP이 생성되는지 확인한다.
3. 후보 서버를 `PORT=8754 npm start`로 띄운다. Node 22+, Playwright, Chrome, macOS Swift·Vision, Poppler의 `pdfinfo`·`pdftoppm`이 설치된 운영 검증 환경에서 아래 명령을 실행한다.

```sh
CULTURE_SPOT_CHROME_CHANNEL=chrome npm run release:check -- http://127.0.0.1:8754/ dist
```

자동 점검은 공개용 HTML과 모든 빌드 응답의 SHA-256을 대조한다. 브라우저에서 단서·판단 연습, 교실의 네 장면과 16개 질문, 교사용 토론, 네 모바일 장면 주소, 실제 렌더링된 QR 6개를 확인한다. A4로 출력한 교실·장면 QR 두 개를 이미지로 변환해 다시 판독하고, 텍스트 단서 활동지도 PDF로 출력한다. 어느 검사든 실패하면 명령은 0이 아닌 상태를 반환한다.

## 기존 주소에 게시한 뒤

1. AI Studio의 기존 앱에서 **Code → Add items to file explorer → Upload Zip file**로 후보 소스 ZIP을 적용하고 저장한다. 동시 변경이 표시되면 최신 공개 응답과 편집기 차이를 먼저 확인한다.
2. Preview에서 후보 화면을 열고 **Publish → Republish → Continue with free URL → Publish your app**으로 기존 도메인에 게시한다.
3. 아래 명령으로 HTTP 응답과 브라우저 점검을 다시 실행한다. 마지막 인수는 전파 대기와 브라우저 점검을 포함한 제한 시간(초)이다. 미지정 시 현재 응답을 한 번 검증한다.

```sh
CULTURE_SPOT_CHROME_CHANNEL=chrome npm run release:check -- https://culture-spot.ai.studio/ dist 180
```

4. 릴리스 기록에 버전, 게시 담당, UTC 또는 KST 게시 시각, 커밋, HTML 해시, 공개 점검 결과와 이전 버전 기준을 남긴다.

## 장애 시 30분 복구

- **0–5분**. 위 공개 점검을 실행한다. HTML 불일치, 필수 자산 HTTP 오류, 게임·공유·QR·인쇄 실패 여부를 기록하고, 이전 검증 빌드와 체크섬을 확인한다. 장애 대응 중에는 앱 ID와 공개 도메인을 유지한다.
- **5–20분**. AI Studio **Versions**에서 검증 기록과 일치하는 스냅샷을 복원하거나 보존된 이전 소스 ZIP을 기존 편집기에 적용한다. Preview로 확인한 뒤 같은 주소에 재게시한다. 소스 복원만으로는 공개판이 변경되지 않는다.
- **20–30분**. 공개 점검의 두 번째 인수에 이전 빌드의 `dist/`를 넣는다. 공개 응답과 이전 해시가 일치하고 브라우저 점검이 모두 통과한 시각을 복구 완료로 기록한다. 새 세션에서 확인하고, 이미 열린 탭은 새로고침해 온라인 공개판을 받는다. 브라우저에 저장된 학습 기록의 경로와 키를 건드리지 않는다.

훈련에서는 로컬 검증 서버에서 필수 자산 오류를 주입해 자동 점검 실패를 확인한다. 공개 주소에는 검증된 이전판만 다시 게시한 뒤 최종판을 재게시하고 두 상태를 각각 확인한다. 실제 장애로 전환하지 않는다.

## 📚 주요 용어 정리

- **SHA-256**. 파일 내용이 일치하는지 확인하는 체크섬.
- **스냅샷**. AI Studio가 보관하는 편집 시점의 파일 묶음.
- **복구 완료 시간**. 이전 버전 적용을 시작한 시각부터 공개 응답과 브라우저 점검이 모두 통과한 시각까지 걸린 시간.
