/**
 * M1 확인용 화면: 판정 계산기. core만 사용하며 M3에서 전투 화면으로 교체한다.
 */
import { divisors, divisorsInRange, hitProb, hittingSums, sumRange, Transform } from "../core";
import { CONTENT } from "../data";
import { triggerProb } from "../core/effects";
import type { UnitCardDef } from "../core/types";

const css = `
:root{--paper:#f3ecd9;--ink:#232019;--red:#7c2029;--green:#2f6b3a;--line:#c9bb93}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font-family:system-ui,"Noto Sans KR","Apple SD Gothic Neo",sans-serif;font-size:15px}
#app{max-width:412px;margin:0 auto;padding:12px}
h1{font-family:"Noto Serif KR","Batang",serif;font-size:22px;margin:4px 0 2px;color:var(--red)}
.sub{font-size:13px;opacity:.7;margin-bottom:12px}
.row{display:flex;gap:8px;margin:8px 0}
label{flex:1;font-size:13px}
input,select{width:100%;min-height:40px;font-size:16px;border:1px solid var(--line);background:#fffaf0;border-radius:6px;padding:0 8px}
.prob{font-size:44px;font-weight:700;text-align:center;margin:10px 0 0}
.cap{text-align:center;font-size:13px;opacity:.7}
.chips{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0}
.chip{padding:3px 8px;border-radius:12px;border:1px solid var(--line);font-size:13px}
.chip.in{background:var(--green);color:#fff;border-color:var(--green)}
.chip.tr{background:#c9a227;color:#fff;border-color:#c9a227}
table{width:100%;border-collapse:collapse;font-size:13px;margin-top:6px}
td,th{border-bottom:1px solid var(--line);padding:5px 3px;text-align:left}
h2{font-size:16px;margin:18px 0 4px}
`;
document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

const app = document.getElementById("app")!;
app.innerHTML = `
<h1>算 산가지결투</h1>
<div class="sub">M1 확인용 판정 계산기 · 합이 방어 수의 약수면 명중</div>
<div class="row">
  <label>주사위<input id="dice" value="1d6" inputmode="text"></label>
  <label>방어 수<input id="def" value="12" inputmode="numeric"></label>
</div>
<div class="row"><label>판정 변환<select id="tr">
  <option value="">없음</option>
  <option value="minPrimeMultiple">최소 소인수의 배수</option>
  <option value="notCoprime">서로소가 아니면</option>
</select></label></div>
<div class="prob" id="p">-</div><div class="cap" id="cap"></div>
<div class="chips" id="dv"></div>
<h2>임시 로스터 유닛 → 적 평균 명중률</h2>
<table id="tbl"></table>`;

const $ = (id: string) => document.getElementById(id) as HTMLInputElement;

function update() {
  const dice = $("dice").value.split(/[+\s,]+(?=\d+d)/).map((x) => x.trim()).filter(Boolean);
  const def = Math.floor(+$("def").value);
  const tr = $("tr").value as Transform | "";
  const ts: Transform[] = tr ? [tr] : [];
  try {
    if (!(def >= 1 && def <= 100000)) throw new Error("방어 수는 1 이상");
    const p = hitProb(dice, def, ts);
    const base = hitProb(dice, def);
    const rg = sumRange(dice);
    $("p").textContent = Math.round(p * 100) + "%";
    $("cap").textContent = `합 ${rg.min}~${rg.max}` + (ts.length ? ` · 변환 전 ${Math.round(base * 100)}%` : "");
    const inR = new Set(divisorsInRange(dice, def));
    const hits = hittingSums(dice, def, ts).filter((x) => !inR.has(x));
    $("dv").innerHTML =
      divisors(def).map((d) => `<span class="chip ${inR.has(d) ? "in" : ""}">${d}</span>`).join("") +
      hits.map((d) => `<span class="chip tr">+${d}</span>`).join("");
  } catch (e) {
    $("p").textContent = "-";
    $("cap").textContent = (e as Error).message;
    $("dv").innerHTML = "";
  }
}
for (const id of ["dice", "def", "tr"]) $(id).addEventListener("input", update);
update();

const enemies = Object.values(CONTENT.enemies);
const rows = Object.values(CONTENT.cards)
  .filter((c): c is UnitCardDef => c.type === "unit")
  .map((u) => {
    const atk = enemies.reduce((a, e) => a + hitProb([u.die], e.def), 0) / enemies.length;
    const fx = u.effects.map((id) => `${CONTENT.effects[id].label} ${Math.round((enemies.reduce((a, e) => a + triggerProb(CONTENT.effects[id], [u.die], e.def), 0) / enemies.length) * 100)}%`).join("<br>");
    return `<tr><td>${u.name}</td><td>${u.cost}</td><td>${u.die}</td><td>${u.def}</td><td><b>${Math.round(atk * 100)}%</b></td><td>${fx || "-"}</td></tr>`;
  });
$("tbl").innerHTML = `<tr><th>유닛</th><th>코</th><th>주사위</th><th>방어</th><th>명중</th><th>효과 발동</th></tr>${rows.join("")}`;
