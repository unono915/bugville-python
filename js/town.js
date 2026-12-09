// 버그빌 마을 픽셀 그림 (논리 해상도 240×176, 코드로 그림)
// 건물의 모습은 그 건물 코드가 실제로 출력한 값(ambient)으로 정해진다: 버그가 있으면 버그대로 보인다.
const P = { ink: "#38243a", grass: "#35614e", grass2: "#4a7a5c", road: "#d48764", road2: "#bd775e", wall: "#f9ce9e", wall2: "#e7a98a",
  roof: "#ae4f43", roof2: "#8b4860", roof3: "#6b3a52", win: "#ffd36e", winOff: "#7a5a6a", water: "#3f5f7a", water2: "#567d96", paper: "#fff3cc", danger: "#9b3546", success: "#35614e",
  petal: "#ff9e7a", dry: "#8a6a4a", apple: "#d8443a", bus: "#e3a25a" };

// x,y,w,h: 영수증 위치와 강조 테두리. hit: 누를 수 있는 영역(없으면 x,y,w,h)
export const BUILDING_SPOTS = {
  lamp: { x: 96, y: 86, w: 16, h: 34, hit: [[52, 90, 14, 30], [98, 90, 14, 30], [150, 90, 14, 30]] },
  bakery: { x: 4, y: 52, w: 54, h: 66 },
  post: { x: 62, y: 60, w: 40, h: 58 },
  store: { x: 108, y: 58, w: 44, h: 60 },
  clock: { x: 206, y: 10, w: 32, h: 68 },
  bridge: { x: 160, y: 100, w: 50, h: 32 },
  sign: { x: 6, y: 134, w: 52, h: 36 },
  flower: { x: 62, y: 134, w: 52, h: 28 },
  bus: { x: 116, y: 134, w: 56, h: 40 },
};
const MARK = { bakery: [28, 58], post: [80, 62], store: [128, 58], lamp: [102, 82], clock: [203, 14], bridge: [186, 94], sign: [27, 126], flower: [86, 128], bus: [142, 126] };

export function hitTest(x, y) {
  for (const [id, s] of Object.entries(BUILDING_SPOTS)) {
    for (const [rx, ry, rw, rh] of s.hit || [[s.x, s.y, s.w, s.h]]) if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return id;
  }
  return null;
}

const SKY = {
  day: ["#e9a77f", "#efb98e", "#f4c99f", "#f8d9b3"],
  dusk: ["#4c2b44", "#6b3a52", "#8b4860", "#c07a6a"],
  night: ["#241828", "#302033", "#3a2540", "#4c2b44"],
};
function skyFor(hour) { if (hour >= 19 || hour < 5) return SKY.night; if (hour >= 17 || hour < 7) return SKY.dusk; return SKY.day; }
function correctLamp(hour) { return hour >= 18 || hour < 6; }
const isLit = (s) => s === "ON" || s === "BRIGHT";
const lines = (s) => (s == null ? [] : String(s).split("\n"));
const countQuoted = (s) => (s.match(/'[^']*'/g) || []).length;

export function drawTown(g, t, st, reduce, extraTop = 0) {
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const hour = st.hour, sky = skyFor(hour), night = sky !== SKY.day;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = sky[0]; g.fillRect(0, 0, 240, extraTop + 1);
  if (sky === SKY.night) for (let i = 0; i < extraTop / 6; i++) { g.fillStyle = i % 3 ? "#cdb7c5" : P.win; g.fillRect((i * 61) % 232 + 4, (i * 23) % Math.max(1, extraTop), 1, 1); }
  g.setTransform(1, 0, 0, 1, 0, extraTop);
  const b = st.buildings || {};
  const tick = reduce ? 0 : t;
  // 실행 중인 주민 시나리오가 있으면 그 결과를, 아니면 마을 평소 실행 결과를 쓴다
  const out = (id) => (st.focus === id ? st.focusOut : b[id] && b[id].ambient ? b[id].ambient[0] : undefined);

  // 하늘·해·별
  R(0, 0, 240, 176, sky[0]); R(0, 14, 240, 14, sky[1]); R(0, 28, 240, 14, sky[2]); R(0, 42, 240, 10, sky[3]);
  if (sky === SKY.night) for (let i = 0; i < 14; i++) R((i * 47) % 230 + 4, (i * 19) % 40 + 3, 1, 1, i % 3 ? "#cdb7c5" : P.win);
  const sunX = 20 + ((hour * 60 + st.minute - 360) / 720) * 190;
  if (hour >= 6 && hour < 19) { R(sunX - 1, 13, 12, 12, P.ink); R(sunX, 14, 10, 10, hour >= 17 ? "#ff9e7a" : P.win); }
  else { R(186, 8, 9, 9, P.ink); R(187, 9, 7, 7, "#e6dccb"); R(190, 9, 4, 4, sky[0]); }

  // 땅·길·강
  R(0, 52, 240, 124, P.grass); for (let i = 0; i < 40; i++) R((i * 53) % 240, 58 + (i * 37) % 110, 2, 1, P.grass2);
  R(0, 118, 240, 14, P.road); for (let i = 0; i < 240; i += 12) R(i + (Math.floor(i / 12) % 2) * 6, 124, 6, 1, P.road2);
  R(0, 117, 240, 1, P.ink); R(0, 132, 240, 1, P.ink);
  R(176, 52, 24, 124, P.water); for (let i = 0; i < 8; i++) R(178 + ((i * 7 + tick / 90) % 20 | 0), 60 + i * 14, 4, 1, P.water2);
  R(176, 117, 24, 16, P.water);
  R(170, 113, 36, 3, P.ink); R(171, 114, 34, 1, P.road2); R(172, 116, 3, 8, P.ink); R(201, 116, 3, 8, P.ink);

  // 시계탑: 종이 울린 횟수만큼 소리 표시
  R(214, 22, 18, 54, P.ink); R(215, 23, 16, 53, P.wall2); R(212, 16, 22, 7, P.roof); R(212, 15, 22, 1, P.ink);
  R(218, 30, 10, 10, P.ink); R(219, 31, 8, 8, P.paper);
  const ang = ((hour % 12) * 60 + st.minute) / 720 * Math.PI * 2; R(222 + Math.round(Math.sin(ang) * 2), 34 - Math.round(Math.cos(ang) * 2), 1, 1, P.ink); R(222, 34, 1, 1, P.ink);
  R(219, 44, 8, 7, P.ink); R(220, 45, 6, 5, P.win);
  if (b.clock) {
    const o = out("clock");
    const n = lines(o).filter((l) => l === "DONG").length;
    const blink = reduce || Math.floor(t / 250) % 2;
    for (let i = 0; i < Math.min(n, 12); i++) { const side = i % 2 ? 233 : 209; R(side, 28 + Math.floor(i / 2) * 5, 3, 1, blink ? P.win : P.paper); }
    if (n > 12) R(209, 60, 27, 2, P.danger);
    if (o === null) { R(218, 52, 10, 3, P.danger); }
  }

  // 집들: 빵집 · 우체국 · 가게
  house(R, 10, 78, 42, 36, P.roof, true, night);
  house(R, 66, 84, 32, 30, P.roof2, false, night);
  R(76, 86, 12, 7, P.ink); R(77, 87, 10, 5, P.paper); R(77, 87, 10, 1, P.danger); R(81, 89, 2, 2, P.danger); // 우체국 편지 간판
  house(R, 112, 80, 38, 34, P.roof3, false, night);
  for (let i = 0; i < 8; i++) R(112 + i * 5, 92, 5, 3, i % 2 ? P.paper : P.danger); // 가게 차양

  // 빵집: 출력 길이만큼 영수증이 흘러나온다
  if (b.bakery) {
    const o = out("bakery");
    if (b.bakery.broken) {
      const long = o == null ? 30 : Math.min(60, Math.max(4, Math.round(String(o).length / 50)));
      const len = reduce ? long : Math.min(long, 8 + Math.floor((t / 40) % (long + 20)));
      R(29, 105, 8, 2, P.ink);
      for (let i = 0; i < len; i++) { const rx = 30 + Math.round(Math.sin(i / 5) * 3), ry = 107 + i; if (ry > 174) break; R(rx - 1, ry, 8, 1, P.ink); R(rx, ry, 6, 1, P.paper); if (i % 3 === 0) R(rx + 1, ry, 4, 1, "#9a7f96"); }
      smoke(R, 44, 60, t, reduce);
    } else { bread(R, 18, 108); bread(R, 40, 108); }
  }

  // 우체국: 결과를 못 내면 편지가 바닥에 흩어진다
  if (b.post) {
    const o = out("post");
    if (b.post.broken || o === null) for (let i = 0; i < 4; i++) { const ox = reduce ? 0 : Math.round(Math.sin(t / 300 + i) * 2); letter(R, 64 + i * 9 + ox, 108 + (i % 2) * 4); }
    else letter(R, 90, 110);
  }

  // 가게: 사과 상자 속 사과 수 = 출력된 재고
  if (b.store) {
    const o = out("store");
    R(114, 108, 26, 8, P.ink); R(115, 109, 24, 6, "#b07a4a");
    const m = o == null ? null : String(o).match(/'사과': (-?\d+)/);
    const n = m ? Number(m[1]) : 0;
    for (let i = 0; i < Math.min(Math.max(n, 0), 6); i++) R(116 + i * 4, 110, 3, 3, P.apple);
    if (n < 0) R(115, 109, 24, 1, P.danger);
  } else { R(114, 108, 26, 8, P.ink); R(115, 109, 24, 6, "#b07a4a"); for (let i = 0; i < 4; i++) R(116 + i * 4, 110, 3, 3, P.apple); }

  // 가로등: 학생 코드가 이 시각에 ON/BRIGHT를 출력하면 켜진다
  let lit = correctLamp(hour);
  if (b.lamp) {
    if (st.focus === "lamp") lit = isLit(st.focusOut);
    else if (b.lamp.ambient) lit = isLit(b.lamp.ambient[hour]);
  }
  for (const x of [58, 104, 156]) lamp(R, g, x, 102, lit, t, reduce);

  // 다리: 건넌다(cross) → 수레가 건넘, 멈춤(stop) → 앞에서 기다림, 결과 없음 → 강에 빠짐
  if (b.bridge) {
    const o = String(out("bridge") ?? "");
    if (o.startsWith("cross")) cart(R, reduce ? 184 : 162 + ((t / 40) % 46), 106, 0);
    else if (o.startsWith("stop")) { cart(R, 158, 106, 0); R(167, 102, 4, 4, P.danger); }
    else { cart(R, 184, 124, 1); cone(R, 184, 106); }
  }

  // 간판: 학생 코드가 출력한 첫 줄이 그대로 걸린다
  R(14, 150, 2, 16, P.ink); R(50, 150, 2, 16, P.ink);
  R(10, 138, 46, 14, P.ink); R(11, 139, 44, 12, P.paper);
  {
    const o = b.sign ? out("sign") : "BUG-VILLE";
    const text = o == null ? "???" : lines(o)[0];
    g.save(); g.beginPath(); g.rect(12, 139, 42, 12); g.clip();
    g.font = "8px Galmuri9, monospace"; g.textBaseline = "top"; g.fillStyle = o == null ? P.danger : P.ink;
    g.fillText(text.replace(/ /g, " "), 13, 141);
    g.restore();
  }

  // 화단: "water k"가 출력된 화단만 꽃이 핀다
  {
    const o = b.flower ? out("flower") : "water 1\nwater 2\nwater 3\nwater 4\nwater 5\nwater 6";
    const wet = new Set(lines(o).filter((l) => l.startsWith("water ")).map((l) => l.slice(6)));
    for (let i = 1; i <= 6; i++) {
      const x = 62 + i * 7;
      R(x - 1, 150, 7, 4, P.ink); R(x, 151, 5, 2, "#6b4a3a");
      if (wet.has(String(i))) { R(x + 2, 145, 1, 5, P.grass2); R(x + 1, 142, 3, 3, P.petal); R(x + 2, 143, 1, 1, P.win); }
      else { R(x + 2, 147, 1, 3, P.dry); R(x + 1, 147, 1, 1, P.dry); }
    }
    if (wet.has("0")) R(67, 154, 5, 1, P.water2); // 화단 0번(없는 화단)에 물을 줌
  }

  // 버스 정류장: 버스에 탄 사람(bus)과 남은 줄(wait)
  R(120, 136, 2, 26, P.ink); R(117, 134, 8, 5, P.ink); R(118, 135, 6, 3, P.water2);
  if (b.bus) {
    const o = out("bus");
    const ls = lines(o);
    const onBus = ls.find((l) => l.startsWith("bus:")), wait = ls.find((l) => l.startsWith("wait:"));
    if (onBus !== undefined) {
      R(132, 140, 38, 16, P.ink); R(133, 141, 36, 13, P.bus); R(133, 150, 36, 1, P.roof);
      const n = countQuoted(onBus);
      for (let i = 0; i < 4; i++) { R(135 + i * 8, 143, 6, 5, P.ink); R(136 + i * 8, 144, 4, 3, i < n ? P.wall : "#cfe3f0"); }
      if (n > 4) R(133, 141, 36, 1, P.danger);
      R(136, 155, 5, 3, P.ink); R(161, 155, 5, 3, P.ink);
    }
    const w = wait ? countQuoted(wait) : 0;
    for (let i = 0; i < Math.min(w, 4); i++) person(R, 124 + (i % 2) * 5, 158 + Math.floor(i / 2) * 2 - 6, [P.roof, P.success, P.roof2, P.water][i], t, false);
  }

  // 오늘 맡은 건물 표시: ❗고장 · 📜의뢰 · 깃발 끝
  for (const [id, s] of Object.entries(b)) {
    const [mx, my] = MARK[id] || [0, 0];
    if (s.broken) alert(R, mx, my, t, reduce);
    else if (s.request) scroll(R, mx, my, t, reduce);
    else flag(R, mx + 2, my + 2);
    if (s.open && BUILDING_SPOTS[id]) outline(R, BUILDING_SPOTS[id], t, reduce);
  }

  // 주민·수리공
  person(R, 30, 120, P.roof, t, !reduce); person(R, 88, 121, P.success, t, false); person(R, 140, 120, P.roof2, t, !reduce);
  const px = 48; R(px, 118, 7, 10, P.ink); R(px + 1, 119, 5, 3, P.wall); R(px + 1, 122, 5, 5, P.water); R(px, 117, 7, 2, P.win); R(px + 6, 121, 3, 1, "#cdb7c5");
  if (night) { g.globalAlpha = .18; R(0, -extraTop, 240, 176 + extraTop, "#1a1020"); g.globalAlpha = 1; for (const x of [58, 104, 156]) if (lit) glow(g, x + 1, 102); }
}

function house(R, x, y, w, h, roof, sign, night) {
  R(x - 1, y - 1, w + 2, h + 2, P.ink); R(x, y, w, h, P.wall); R(x, y + h - 3, w, 3, P.wall2);
  for (let i = 0; i <= w / 2 + 2; i++) R(x - 2 + i, y - 1 - i, w + 4 - 2 * i, 1, i === 0 ? P.ink : roof);
  R(x - 3, y - 1, w + 6, 1, P.ink);
  const wc = night ? P.win : "#f6e3c6";
  R(x + 3, y + 5, 5, 5, P.ink); R(x + 4, y + 6, 3, 3, wc); R(x + w - 8, y + 5, 5, 5, P.ink); R(x + w - 7, y + 6, 3, 3, wc);
  R(x + w / 2 - 3, y + h - 9, 6, 9, P.ink); R(x + w / 2 - 2, y + h - 8, 4, 8, P.roof2);
  if (sign) R(x + w / 2 - 6, y + 1, 12, 3, P.paper);
}
function lamp(R, g, x, y, on, t, reduce) { R(x, y, 2, 16, P.ink); R(x - 2, y - 4, 6, 5, P.ink); R(x - 1, y - 3, 4, 3, on ? P.win : P.winOff); if (on) { g.globalAlpha = .22 + (reduce ? 0 : .06 * Math.sin(t / 200)); g.fillStyle = P.win; g.beginPath(); g.arc(x + 1, y, 9, 0, 7); g.fill(); g.globalAlpha = 1; } }
function glow(g, x, y) { g.globalAlpha = .25; g.fillStyle = P.win; g.beginPath(); g.arc(x, y + 10, 14, 0, 7); g.fill(); g.globalAlpha = 1; }
function person(R, x, y, c, t, bob) { const o = bob ? Math.round(Math.sin(t / 180)) : 0; R(x, y + o, 5, 8, P.ink); R(x + 1, y + 1 + o, 3, 3, P.wall); R(x + 1, y + 4 + o, 3, 3, c); R(x, y + o, 5, 1, c); }
function alert(R, x, y, t, reduce) { const o = reduce ? 0 : Math.round(Math.sin(t / 160)); R(x, y + o, 6, 10, P.ink); R(x + 1, y + 1 + o, 4, 8, P.danger); R(x + 2, y + 2 + o, 2, 4, P.paper); R(x + 2, y + 7 + o, 2, 1, P.paper); }
function scroll(R, x, y, t, reduce) { const o = reduce ? 0 : Math.round(Math.sin(t / 220)); R(x - 1, y + o, 8, 10, P.ink); R(x, y + 1 + o, 6, 8, P.win); R(x + 1, y + 3 + o, 4, 1, P.ink); R(x + 1, y + 5 + o, 4, 1, P.ink); }
function flag(R, x, y) { R(x, y, 1, 10, P.ink); R(x + 1, y, 6, 4, P.ink); R(x + 1, y + 1, 5, 2, P.success); }
function bread(R, x, y) { R(x, y, 9, 6, P.ink); R(x + 1, y + 1, 7, 4, "#e3a25a"); R(x + 2, y + 1, 5, 1, "#f6d08a"); }
function letter(R, x, y) { R(x, y, 7, 5, P.ink); R(x + 1, y + 1, 5, 3, P.paper); R(x + 3, y + 2, 1, 1, P.danger); }
function cone(R, x, y) { R(x, y, 5, 6, P.ink); R(x + 1, y + 1, 3, 4, "#ff9e7a"); R(x + 1, y + 3, 3, 1, P.paper); }
function cart(R, x, y, sunk) { if (sunk) { R(x, y, 10, 5, P.ink); R(x + 1, y + 1, 8, 2, "#b07a4a"); return; } R(x, y, 12, 6, P.ink); R(x + 1, y + 1, 10, 4, "#b07a4a"); R(x + 1, y + 6, 3, 2, P.ink); R(x + 8, y + 6, 3, 2, P.ink); }
function smoke(R, x, y, t, reduce) { for (let i = 0; i < 3; i++) { const sy = y - (reduce ? i * 8 : (t / 30 + i * 12) % 30); R(x + i * 2, sy, 4, 4, "#cdb7c5"); } }
function outline(R, s, t, reduce) { const c = reduce || Math.floor(t / 300) % 2 ? P.win : P.paper; R(s.x, s.y, s.w, 1, c); R(s.x, s.y + s.h, s.w, 1, c); R(s.x, s.y, 1, s.h, c); R(s.x + s.w, s.y, 1, s.h + 1, c); }
