"""레벨업 글꼴을 게임에 내장할 크기로 줄여 src/lab4/fonts.css 로 만든다.
원본 TTF는 저장소에 넣지 않는다 (fonts/, .gitignore). 원본을 fonts/ 에 두고:
  pip install fonttools brotli && python3 tools/subset-fonts.py
글자: 자주 쓰는 한글 2350자(KS X 1001) + 영숫자 + 게임 코드에 나오는 모든 글자.
글꼴: 레벨업 (Hada Type Foundry), SIL Open Font License 1.1.
"""
import base64, glob, os, subprocess, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEIGHTS = [("Regular", 400), ("SemiBold", 600), ("Bold", 700)]

chars = set()
for b1 in range(0xB0, 0xC9):
    for b2 in range(0xA1, 0xFF):
        try: chars.add(bytes([b1, b2]).decode("euc-kr"))
        except UnicodeDecodeError: pass
for pat in ["src/**/*.ts", "*.html"]:
    for p in glob.glob(os.path.join(ROOT, pat), recursive=True):
        chars |= {c for c in open(p, encoding="utf-8").read() if ord(c) > 127}

css = ["/* 레벨업 (Hada Type Foundry) · SIL Open Font License 1.1 · tools/subset-fonts.py로 생성 — 직접 고치지 말 것 */"]
with tempfile.TemporaryDirectory() as d:
    tf = os.path.join(d, "t.txt")
    open(tf, "w", encoding="utf-8").write("".join(sorted(chars)))
    for name, w in WEIGHTS:
        out = os.path.join(d, name + ".woff2")
        subprocess.run(["pyftsubset", os.path.join(ROOT, "fonts", f"LevelUp-{name}.ttf"), f"--text-file={tf}",
                        "--unicodes=U+0020-007E,U+00A0-00FF", "--flavor=woff2", "--layout-features=*", f"--output-file={out}"], check=True)
        b = base64.b64encode(open(out, "rb").read()).decode()
        css.append(f'@font-face{{font-family:"LevelUp";font-weight:{w};font-display:block;src:url(data:font/woff2;base64,{b}) format("woff2")}}')
        print(name, len(b) // 1024, "KB")
open(os.path.join(ROOT, "src/lab4/fonts.css"), "w").write("\n".join(css) + "\n")
