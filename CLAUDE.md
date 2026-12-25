# 산가지결투 — Claude Code 작업 안내

주사위 합이 적 방어 수의 약수면 명중하는 정수론 덱빌딩 로그라이크. 기획은 `docs/design.md`(산판 개편안은 `docs/sanpan.md`), 작업 순서는 `docs/milestones.md`를 먼저 읽는다. 최근 진행 상황과 다음 할 일은 `docs/handoff.md`.

## 사용자와 작업 환경
- 사용자는 **주로 스마트폰(갤럭시 S26)으로** Claude Code를 쓴다. 긴 코드 블록이나 로그를 대화에 붙이지 말고, 결과는 짧게 요약한다 (한 화면 안).
- 응답은 **한국어**로.
- 사용자가 결과를 확인하는 방법은 폰에서 `dist/sangaji.html`을 받아 여는 것이다. 화면에 영향이 있는 작업을 마치면 **항상 빌드해서 `dist/sangaji.html`을 커밋**하고, 무엇을 확인하면 되는지 한두 줄로 알려준다.
- v4 UI 실험판(`dist/sangaji-ui.html`)은 화면이 바뀔 때마다 claude.ai 아티팩트 링크(slug `b287e0c5-96ea-42d0-ba3b-8de9c6b09a78`, https://claude.ai/artifact/P3esdAr9sAShXXqyZ5whd1)에 `publish_files`로 다시 올리고 링크를 함께 알려준다.
- 사용자는 로컬 개발 서버를 띄워 볼 수 없다. "localhost에서 확인하세요" 같은 안내는 하지 않는다.
- 설계 논의 중 결정이 날 때마다 `docs/design.md`를 매번 고칠 필요는 없다. 사용자가 요청하거나 큰 방향이 바뀔 때만 갱신한다.
- 선택지가 있는 질문은 번호를 붙여 짧게 묻는다 (폰에서 답하기 쉽게).

## 필수 조건
- 최종 결과물은 **외부 요청이 하나도 없는 단일 HTML 파일**이다. 외부 글꼴(구글 폰트 등), CDN, 이미지 파일 참조 금지. 이미지가 필요하면 SVG 코드나 data URI로 내장.
- 오프라인(file://)에서 열려야 한다. 안드로이드 크롬과 삼성 인터넷에서 동작.
- 화면 기준은 세로 412px 폭. 버튼 등 탭 대상은 최소 40px 높이.

## 코드 구조 원칙
- `src/core/`: 게임 규칙(판정, 효과, 전투 진행, 적 AI). **DOM 의존 금지**. 시뮬레이터와 테스트가 같은 코드를 쓴다.
- `src/data/`: 카드·적·효과 데이터. 로스터 변경이 코드 수정 없이 가능하게.
- `src/ui/`: 화면. core의 상태를 그리기만 한다.
- `sim/`: 헤드리스 밸런스 시뮬레이터 (`npm run sim`).
- 저장 형식을 바꾸면 예전 저장이 깨지지 않게 버전 필드와 마이그레이션을 둔다.

## 밸런스 작업 규칙
- 카드·적 수치를 바꾸면 **시뮬레이터로 확인한 뒤** 커밋한다. 결과는 `reports/latest.md`에 짧은 표로 남긴다.
- 새 효과를 만들 때 확인할 것 (기획서 "설계 원칙" 참고):
  1. 명중 가능한 합의 집합을 넓히는가, 좁히는가? 좁히면 손해 카드다.
  2. 실제 발동률은? (대략 20% 미만이면 재검토)
  3. 다른 효과에 이미 포함된 조건이라 추가 가치가 없지는 않은가?
- 유닛은 주사위 1개. 비쌀수록 주사위는 작게, 방어 수는 약수가 적게.

## 명령어
- `npm test` — 단위 테스트 (vitest, `test/`)
- `npm run typecheck` — 타입 검사
- `npm run build` — 타입 검사 후 `dist/sangaji.html` 생성 (단일 파일)
- `npm run sim -- [N=20] [원정=300]` — 밸런스 리포트 → `reports/latest.md` (기본 약 12초)
  - `sim/bot.ts`: 휴리스틱 봇. 주문은 카드별 규칙 없이 상태 평가값(공격 기대값 − 적 위협) 증가로 고른다 → 새 카드도 그대로 평가됨
  - `sim/expedition.ts`: `core/run.ts`의 실제 지도·보상·상점·휴식을 봇이 진행

## core 사용법 요약
- core는 data를 import하지 않는다. 로스터는 `GameContent`(`src/data/index.ts`의 `CONTENT`)로 넘긴다 → 시뮬에서 수치만 바꾼 로스터를 쉽게 돌릴 수 있다.
- 전투: `createBattle(content, {deck, enemies, commander, seed})` → `playCard(c, s, cardUid, target?, {pay?|prefer?})` / `attack` / `retreat` / `endTurn`. EP 없음: 출격 무료, 유닛당 턴 1공격, 주문은 산판의 수로 지불.
- 산판: `src/core/board.ts` (`place`, `payCandidates`, `inClass`, `costLabel`). 상태 `s.board`(앞이 오래된 수). 지불 미리보기 `choosePayment`·`payOptions` (battle.ts). 상태는 JSON 직렬화 가능, 난수 시드가 상태 안에 있어 재현된다. 각 행동은 `BattleEvent[]`를 돌려준다 (UI 연출·시뮬 통계용).
- 원정: `src/core/run.ts` (`newRun` → `enterNode` → `finishBattle` → `takeReward` / 상점·휴식·개조 함수). 수치는 `src/data/run.ts`.
- 저장: `src/core/save.ts` (`RUN_VERSION`, `MIGRATIONS`, 없어진 카드·적 정리, 전투 중 저장 가능). localStorage 키 `sangazi_run`.
- 적 의도: `enemyIntent(state, enemy)`. 효과 발동률: `triggerProb(effect, dice, def)`. 로스터 검사: `validateContent(content)`.

## 참고 자료
- `reference/sangaji-v3.html`: 동작하는 v3 프로토타입. 화면 구성, 약수 문양 SVG(`emblemSVG`), 산가지 표기(`rodSVG`), 저장 처리 참고용. **로스터(카드·적 수치)는 가져오지 않는다.**
- `reference/sim/`: v3 코드를 node에서 돌리는 시뮬레이터와 휴리스틱 봇. `node reference/sim/run.js 30 300`으로 실행. 새 시뮬레이터 설계의 출발점.
