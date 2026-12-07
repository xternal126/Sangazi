/**
 * 효과음: 파일 없이 Web Audio로 합성한다 (오프라인 단일 HTML 유지).
 * 모바일 브라우저는 사용자 탭 뒤에만 소리를 낼 수 있어서, 첫 탭에서 AudioContext를 깨운다.
 */
export type Sfx =
  | "tap" | "deploy" | "roll" | "hit" | "miss" | "kill" | "hurt" | "place" | "push"
  | "burn" | "spell" | "skill" | "turn" | "win" | "lose" | "deny";

const KEY = "sangazi_sound";
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}
export function setSound(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* 저장 불가 환경 */
  }
}

function ac(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

let unlocked = false;
/**
 * 사용자 입력에서 호출: 오디오 잠금 해제.
 * 터치 화면은 pointerdown이 '사용자 활성화'로 치지 않아서 pointerup·touchend·click에서도 부른다.
 * 소리 없는 아주 짧은 버퍼를 한 번 재생해 오래된 브라우저도 깨운다.
 */
export function unlockAudio() {
  const c = ac();
  if (!c) return;
  if (c.state !== "running") void c.resume().catch(() => {});
  if (!unlocked) {
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, 22050);
    s.connect(c.destination);
    s.start(0);
    unlocked = true;
  }
}

/** 음 하나: 주파수(끝 주파수로 미끄러짐), 길이, 파형, 음량 */
function tone(t0: number, f: number, dur: number, type: OscillatorType = "sine", vol = 0.3, f2?: number) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master!);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

/** 잡음: 대역 필터를 거친 짧은 소리 (나무 소리·바람·불꽃) */
function noise(t0: number, dur: number, freq: number, q = 1, vol = 0.3, freq2?: number, type: BiquadFilterType = "bandpass") {
  const c = ctx!;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (freq2) f.frequency.exponentialRampToValueAtTime(freq2, t0 + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(master!);
  s.start(t0, Math.random() * 0.5);
  s.stop(t0 + dur + 0.02);
}

/** 우리 음계 느낌의 5음 (황·태·중·임·남 근사) */
const PENTA = [262, 294, 349, 392, 440, 523, 587, 698, 784];

export function sfx(name: Sfx) {
  if (!soundOn()) return;
  const c = ac();
  if (!c) return;
  if (c.state !== "running") {
    // 아직 깨는 중이면 깨운 뒤 재생
    void c.resume().then(() => c.state === "running" && play(name)).catch(() => {});
    return;
  }
  play(name);
}

function play(name: Sfx) {
  const c = ctx!;
  const t = c.currentTime + 0.01;
  switch (name) {
    case "tap":
      tone(t, 1400, 0.04, "triangle", 0.08);
      break;
    case "deny":
      tone(t, 220, 0.12, "square", 0.06, 180);
      break;
    case "deploy": // 산가지를 판에 놓는 나무 소리
      noise(t, 0.06, 1800, 6, 0.35);
      tone(t, 320, 0.09, "triangle", 0.18, 240);
      break;
    case "roll": // 주사위 구르는 소리
      for (let i = 0; i < 4; i++) noise(t + i * 0.055 + Math.random() * 0.02, 0.035, 2200 + Math.random() * 1500, 8, 0.25);
      break;
    case "hit": // 목탁 같은 명중음
      tone(t, 880, 0.12, "triangle", 0.3, 660);
      tone(t, 170, 0.18, "sine", 0.4, 90);
      break;
    case "miss":
      noise(t, 0.22, 1200, 1.5, 0.15, 400);
      break;
    case "kill":
      tone(t, 140, 0.45, "sine", 0.45, 50);
      noise(t, 0.3, 600, 1, 0.2, 150, "lowpass");
      tone(t + 0.05, PENTA[4], 0.3, "triangle", 0.12);
      break;
    case "hurt": // 지휘관 피격
      tone(t, 130, 0.35, "sawtooth", 0.18, 65);
      noise(t, 0.2, 300, 1, 0.25, 120, "lowpass");
      break;
    case "place": // 산판에 수가 놓임 (주판알)
      tone(t, 1900, 0.03, "triangle", 0.07);
      break;
    case "push": // 밀려남
      tone(t, 600, 0.08, "sine", 0.06, 300);
      break;
    case "burn": // 연소: 불꽃 튀는 소리 + 낮게 꺼짐
      noise(t, 0.55, 3000, 0.7, 0.18, 800, "highpass");
      for (let i = 0; i < 6; i++) noise(t + Math.random() * 0.45, 0.02, 4000, 10, 0.2);
      tone(t + 0.35, 200, 0.35, "sine", 0.12, 90);
      break;
    case "spell":
      tone(t, PENTA[5], 0.25, "sine", 0.18);
      tone(t + 0.07, PENTA[7], 0.3, "sine", 0.14);
      break;
    case "skill": // 기술: 오르는 두 음
      tone(t, PENTA[3], 0.18, "triangle", 0.18);
      tone(t + 0.09, PENTA[6], 0.28, "triangle", 0.18);
      break;
    case "turn": // 작은 징
      tone(t, 196, 0.9, "sine", 0.18, 188);
      tone(t, 294, 0.6, "sine", 0.07, 290);
      break;
    case "win":
      [0, 2, 4, 5, 7].forEach((k, i) => tone(t + i * 0.12, PENTA[k], 0.4, "triangle", 0.2));
      break;
    case "lose":
      [4, 3, 1, 0].forEach((k, i) => tone(t + i * 0.18, PENTA[k] / 2, 0.5, "sine", 0.22));
      break;
  }
}
