# 장면 이미지 제작 기록

서비스에 사용하는 삽화는 내장 ImageGen으로 제작했다. 해설에 등장하는 몸짓과 사물을 직접 검토한 뒤, 장면별 단서 좌표를 지정했다. 서비스용 WebP 자산은 `public/assets/`에 있다.

## 작업 전 브리핑

자산 `public/assets/briefing.webp`

> Create a 3:2 wide editorial digital painting for a Korean safety culture observation game, scene 1 fictional clean industrial training facility, before-work briefing. Highly polished grounded painterly realism, contemporary Korean workers wearing navy and safety-yellow clothes, warm daylight with muted teal industrial interior. Four clearly separated visual vignettes in one coherent wide camera shot, with space between them: LEFT foreground two workers face each other, one speaks and the other actively listens, both with visible gestures; CENTER LEFT a woman with white safety helmet comparing a paper checklist against a clipboard held by a colleague; CENTER RIGHT a worker in mustard yellow vest with a raised open hand and visible face, pausing and asking a question; RIGHT near edge foreground a supervisor in orange equipment vest intentionally looks at a smartphone while the others are engaged. Show full enough figures and hands so the behavior is readable, several distinct props, balanced depth. Fictional training workshop, non-operational, no plant layout, no actual company. Large visual details across the whole frame suitable as interactive hotspot targets. No text, no watermark, no game UI, no labels, no icon overlays, no collage dividers. Natural landscape composition.

## 교대 인수인계

자산 `public/assets/handover.webp`

> Create a 3:2 wide polished editorial digital painting for a Korean safety culture observation game, scene 2 fictional shift handover in clean contemporary Korean industrial staff meeting room. Painterly realism, muted teal and slate-blue, warm natural light, same feeling as a training handbook editorial. Single wide eye-level shot with four visually separate human activities from LEFT to RIGHT: far left older Korean man in blue workwear listens attentively to a younger colleague pointing at a paper log on their shared table; center-left a Korean woman in dark blue workwear writes a note in a clearly visible open notebook; center-right a Korean woman in a pale safety vest shows a yellow sticky note mounted among other blank notes on a planning board and a colleague follows her gesture; far right a man with orange vest stands by closed door with arms crossed turning his gaze away from the discussion, with unobstructed silhouette. Paper blank or abstract fine marks only, no legible lettering, no image interface overlays, no logos and no watermark. Emphasize gestures, distinct figures and visible hands. Fictional educational setting, no identifiable actual site. Fill wide framed view with purposeful scene details.


## 우려 제기와 답변

자산 `public/assets/raising-concerns.webp`

> Create one fresh landscape 3:2 environment illustration for CULTURE SPOT, a Korean nuclear safety culture training game. Polished semi-realistic editorial digital painting close to photographic realism, clean details, understated cool teal gray office, warm wooden countertop, natural daylight, East Asian Korean adults in navy industrial work jackets with pale reflective strips, fictional administrative training room. Design a single coherent image with FOUR physically separated, unmistakable clue clusters, optimized for a 390px mobile screen, use prominent gestures and props. (1) Far left/top at around x 20%, y 32%, a standing Korean woman with orange safety vest raises an open palm while speaking, with a seated teammate turned towards her; their arrangement reads as someone given a chance to voice concern. (2) Center-left near x 43%, y 69%, two participants sit at a table, one visibly points to a pair of different printed sheets on the table while the other follows the pointing finger; make this tabletop cluster large and distinct. (3) Center-right near x 69%, y 30%, a standing team lead is visibly clipping a green blank note onto a wall follow-up board with a simple graphic calendar grid and a nearby colleague looking at it; no readable writing. (4) Far right/bottom near x 87%, y 72%, a large teal wall- or sideboard-mounted confidential submissions box with a clear horizontal mail slot, next to a standing person visibly holding a plain sealed envelope close to the slot. Place those objects against a separate right side section of the room. Make all clusters visible and leave comfortable margins around image edge for hotspot targeting. No headings, text, signage glyphs, numbers, logos, watermarks, borders, UI, arrows, callouts, speech balloons, nuclear facility equipment, or sensitive details. Do not create panels or split screen. Wide eye-level composition of one administrative workplace scene.

## 운전경험 학습 회의

자산 `public/assets/operating-experience.webp`

> Scientific-educational illustration, 3:2 landscape, polished editorial painterly photorealism, clean fictional Korean nuclear safety culture classroom used for operating experience learning. Natural daylight, navy workwear with restrained teal accents. Four distinct activities in a single coherent wide angle scene: LEFT (x 21%) a small printed picture of an ordinary meeting room and paper notes are laid on a desk, a Korean instructor pointing to the print while two colleagues look; CENTER-LEFT (x 41%) a female worker points to one of two visibly separate groups of very plain nontext yellow and blue sticky notes on a matte planning wall; CENTER-RIGHT (x 66%) a Korean man at the table writes an action card with a pen, a separately visible second colleague watches; RIGHT (x 86%) two Korean staff beside a simple calendar-like grid and three big blank status cards, one person moving a turquoise card on the board and the other discussing it. Subjects and objects spatially separable for interactive hotspots, no collage dividers. Show authentic hand gestures, natural gloves-free office environment, no legible text, no logos, no watermark, no software controls, no operational systems or actual facility floor plan.

## 로컬 모의 수업의 점토 수달 캐릭터와 소품

- 사용자 제공 캐릭터 이미지의 입체 점토 질감과 둥근 형태를 참고해 새 수달 안내 캐릭터 일러스트를 제작했다. 노란 안전모, 청록 반사 조끼와 옅은 볼 색을 공통으로 사용했다.
- 학생용 시작 화면에는 색 블록과 함께 손을 흔드는 포즈, 장면 평가에는 확대경, 짝 발표에는 확성기, 응답 점검에는 별을 곁들인 완료 동작, 교사용 화면에는 헤드셋과 체크보드 포즈를 배치했다. 교실 공유에는 안전콘·블록·새싹 소품을 쓴다.
- 학생 시작 배너는 민트 창문과 작은 점토 책상, 연필과 클립보드로 꾸몄다. 캐릭터와 소품은 장식으로 표시하고 관찰 대상인 네 원본 장면에는 배치하지 않았다.
- 프로젝트 파일은 `public/assets/guide/dori-poses.webp`와 `public/assets/guide/classroom-desk.webp`이다. 사용자 이미지는 스타일과 형태의 참조로 쓰고 내장 ImageGen으로 새로 생성한 뒤 WebP로 변환했다.

### 생성 프롬프트

- 캐릭터 · 첨부 이미지의 입체 점토 수달을 참조한다. 노란 안전모, 청록 조끼, 크림색 볼과 부드러운 조명. 투명 배경 3열·2행, 셀별로 블록과 인사, 확대경 관찰, 확성기 발표, 별과 완료, 헤드셋과 체크보드, 안전콘·블록·새싹. 셀 사이에 여백을 두고 글자·로고·광륜 없이 제작한다.
- 배경 · 첨부 이미지의 점토 질감에 맞춘 가로 교실. 왼쪽은 글을 위한 크림색 여백, 오른쪽에 민트색 아치 창문과 작은 책상, 블록·클립보드·연필·새싹을 둔다. 캐릭터와 글자를 넣지 않는다.
