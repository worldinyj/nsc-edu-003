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

## 안내 수달과 소품 · 콘텐츠 판본 0.12.0

사용자가 첨부한 3×2 클레이 캐릭터 이미지를 시각 레퍼런스로 사용해 내장 ImageGen에서 여섯 칸의 새 스프라이트 시트를 만들었다. 참조의 질감, 노란 안전모, 청록 조끼와 블록 색을 이어받았다. 새 시트는 배포 화면에 필요한 칸만 분리하고 투명도를 유지해 WebP로 저장했다. 캐릭터가 들어가는 위치는 그림 단서와 분리했다. 인쇄물의 본문은 교육 문항과 판본을 담고 안내 캐릭터는 화면에서 쓰인다.

| 자산 | 배치 |
| --- | --- |
| `public/assets/guide/welcome.webp` | 학생용 시작 화면 · 손을 흔드는 환영 동작 |
| `public/assets/guide/observe.webp` | 관찰 노트 · 돋보기로 살피는 동작 |
| `public/assets/guide/share.webp` | 교실 공유 · 메가폰으로 토론을 권하는 동작 |
| `public/assets/guide/review.webp` | 응답 피드백 · 작은 별로 활동 완료를 알리는 동작 |
| `public/assets/guide/teach.webp` | 교사용 모드 · 헤드셋과 클립보드를 든 안내 동작 |
| `public/assets/guide/field-notes.webp` | 교실 공유 안내 카드 · 콘·블록·잎 소품 |

최종 생성 프롬프트

> Use the supplied image as the mascot identity and visual style reference. Create a fresh transparent 3-column × 2-row landscape sprite atlas for CULTURE SPOT, a Korean safety culture observation classroom web game. Match the supplied art closely: cute cream round river otter with brown paws and tail, pea eyes, chocolate nose, tiny whiskers, coral cheek blush, polished soft handcrafted clay, bright warm golden construction helmet with plain cream shield, teal safety vest with white reflector straps, cheerful tactile coral-yellow-teal plastic block props. Six totally separate, centered sticker vignettes; each fully inside its equal-size cell with generous empty transparent gutters and margins; no overlaps between cells. Top left: otter waving hello next to a 3-block tower. Top middle: seated otter carefully examining an abstract clue card with a teal magnifier and little block. Top right: otter by two stacked blocks speaking into a tiny friendly coral megaphone to invite class discussion. Bottom left: delighted otter celebrating completion with two small clay stars and a coral block. Bottom middle: calm teacher-guide otter wearing a simple dark headset and holding a blank clipboard and pencil, one paw raised. Bottom right: a compact separate vignette of pastel coral and golden cones, teal block, and a tiny sprout, without character. Render crisp solid silhouettes at 60–160px usage, consistent proportions and clothing across poses, restrained little decorative accents, no text, no typography, no symbols resembling real organizations, no border, no panels, no shadows extending into gutters. Actual alpha transparency on everything between and around the 6 stickers.
