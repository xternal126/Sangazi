/** 판정 계산기 (M1 확인용 화면을 옮김) */
import { divisors, divisorsInRange, hitProb, hittingSums, sumRange, Transform } from "../core";

export function renderCalc(app: HTMLElement, back: () => void) {
  app.innerHTML = `
  <h2>판정 계산기</h2>
  <div class="panel" style="text-align:left">
  <div class="seg"><label style="flex:1">주사위<br><input id="dice" value="1d6"></label>
  <label style="flex:1">방어 수<br><input id="def" value="12" inputmode="numeric"></label></div>
  <label>판정 변환<br><select id="tr"><option value="">없음</option>
  <option value="minPrimeMultiple">최소 소인수의 배수</option><option value="notCoprime">서로소가 아니면</option></select></label>
  <div class="prob" id="p" style="margin-top:10px">-</div><div class="hint" id="cap" style="text-align:center"></div>
  <div class="dv" id="dv"></div></div>
  <button class="big ghost" data-a="back">돌아가기</button>`;
  const $ = (id: string) => app.querySelector<HTMLInputElement>("#" + id)!;
  for (const el of app.querySelectorAll<HTMLElement>("input,select"))
    Object.assign(el.style, { width: "100%", minHeight: "40px", fontSize: "16px" });
  const update = () => {
    const dice = $("dice").value.split(/[+\s,]+(?=\d+d)/).map((x) => x.trim()).filter(Boolean);
    const def = Math.floor(+$("def").value);
    const tr = $("tr").value as Transform | "";
    const ts: Transform[] = tr ? [tr] : [];
    try {
      if (!(def >= 1 && def <= 100000)) throw new Error("방어 수는 1 이상");
      const rg = sumRange(dice);
      $("p").textContent = "명중 " + Math.round(hitProb(dice, def, ts) * 100) + "%";
      $("cap").textContent = `합 ${rg.min}~${rg.max}` + (ts.length ? ` · 변환 전 ${Math.round(hitProb(dice, def) * 100)}%` : "");
      const inR = new Set(divisorsInRange(dice, def));
      const extra = hittingSums(dice, def, ts).filter((x) => def % x !== 0);
      $("dv").innerHTML =
        divisors(def).map((d) => `<span class="${inR.has(d) ? "in" : ""}">${d}</span>`).join("") +
        extra.map((d) => `<span class="tr">${d}</span>`).join("");
    } catch (e) {
      $("p").textContent = "-";
      $("cap").textContent = (e as Error).message;
      $("dv").innerHTML = "";
    }
  };
  for (const id of ["dice", "def", "tr"]) $(id).addEventListener("input", update);
  update();
  app.onclick = (e) => {
    if ((e.target as HTMLElement).closest("[data-a=back]")) back();
  };
}
