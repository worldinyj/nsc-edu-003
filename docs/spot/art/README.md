# 장면 그림 초안 (2027-01-02)

- 여섯 장면(office, meeting, learning, handover, breakroom, workshop)의 그림은 Google AI Studio의 Nano Banana 3(gemini-nano-banana-3) 이미지 생성으로 만든 **가상 초안**이다. 승인 전이며(T13), 실제 시설·설비·인물·로고는 없다.
- 생성 설정: 가로세로 3:2, 2K, 불투명 배경. 같은 대화에서 세 장을 차례로 만들어 그림체를 맞췄다. 기본 문구는 `prompts.txt`(회의실·학습실은 같은 그림체를 이어 달라는 문구를 앞에 붙임).
- 이미지 모델은 한글을 정확히 쓰지 못해, 그림에는 글자를 넣지 않게 하고 선택 전 단서가 되는 짧은 한글 메모만 `bake-notes.py`와 `*-notes.json`으로 나중에 얹었다(칠판·화이트보드 글귀, 포스트잇).
- 결과 파일: `public/spot/assets/{office,meeting,learning,handover,breakroom,workshop}.webp`(1500×1000). 영역 사각형은 새 그림에 맞춰 `content/scenes.json`에서 다시 잡았다.
- 승인 절차: 검토자가 그림이 선택 전 정답을 암시하지 않는지, 비난·개인 평가로 읽히지 않는지 확인한 뒤 사용자가 승인한다. 승인 그림이 따로 오면 같은 파일 이름으로 바꾸고 영역 사각형만 다시 맞춘다.

## 톤 통일 (1월 2일)

장면 그림은 모두 같은 그림체 문구(prompts.txt의 STYLE)로 만든다. 만든 날이 달라 생기는 밝기·색조 차이는 `tone-unify.py`로 맞춘다.

```
python3 tone-unify.py ../../../public/spot/assets office-noted.png meeting-noted.png ... inspection-noted.png
```

`*-noted.png`는 bake-notes.py가 만든 1800×1200 원본(한글 메모 포함)이다. 새 장면을 넣으면 9장(또는 전체)을 함께 다시 돌린다.

