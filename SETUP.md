# 폰에서 시작하기

Claude Code를 폰(Claude 앱의 Code 탭 또는 claude.ai/code)에서 쓰려면 이 폴더가 GitHub 저장소에 올라가 있어야 한다.

## 가장 쉬운 방법 (Claude가 올려 줌)
1. GitHub 앱이나 github.com에서 빈 저장소를 만든다. 이름 예: `sangaji-duel` (비공개 가능, README 추가 체크는 끈다)
2. claude.ai 설정 → 커넥터에서 GitHub를 연결한다
3. 이 파일을 만든 채팅으로 돌아가 "sangaji-duel에 올려줘"라고 말한다

## 직접 올리는 방법 (PC가 있을 때)
```
git remote add origin https://github.com/<아이디>/sangaji-duel.git
git push -u origin main
```
(zip 안에 이미 커밋이 되어 있다)

## 그다음
1. Claude Code에서 `sangaji-duel` 저장소로 새 세션을 연다
2. 첫 메시지 예: "CLAUDE.md와 docs를 읽고 M1부터 시작해줘"
3. 게임 확인: GitHub 앱에서 `dist/sangaji.html`을 열어 다운로드 → 내 파일 → 다운로드에서 탭
   - M3 전까지는 `reference/sangaji-v3.html`로 이전 프로토타입을 볼 수 있다
