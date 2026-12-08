// 버그빌 마을 픽셀 그림 (논리 해상도 240×176, 코드로 그림)
const P = { ink: "#38243a", grass: "#35614e", grass2: "#4a7a5c", road: "#d48764", road2: "#bd775e", wall: "#f9ce9e", wall2: "#e7a98a",
  roof: "#ae4f43", roof2: "#8b4860", roof3: "#6b3a52", win: "#ffd36e", winOff: "#7a5a6a", water: "#3f5f7a", water2: "#567d96", paper: "#fff3cc", danger: "#9b3546", success: "#35614e" };

export const BUILDING_SPOTS = {
  bakery: { x: 4, y: 52, w: 54, h: 66, cx: 31, cy: 58 },
  lamp: { x: 54, y: 92, w: 112, h: 30, cx: 104, cy: 88 },
  tower: { x: 210, y: 12, w: 26, h: 66, cx: 223, cy: 8 },
  bridge: { x: 168, y: 106, w: 40, h: 20, cx: 188, cy: 100 },
};
export function hitTest(x, y) {
  for (const [id, s] of Object.entries(BUILDING_SPOTS)) if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return id;
  return null;
}

const SKY = {
  day: ["#e9a77f", "#efb98e", "#f4c99f", "#f8d9b3"],
  dusk: ["#4c2b44", "#6b3a52", "#8b4860", "#c07a6a"],
  night: ["#241828", "#302033", "#3a2540", "#4c2b44"],
};
function skyFor(hour) { if (hour >= 19 || hour < 5) return SKY.night; if (hour >= 17 || hour < 7) return SKY.dusk; return SKY.day; }
function correctLamp(hour) { return hour >= 18 || hour < 6; }

export function drawTown(g, t, st, reduce, extraTop = 0) {
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const hour = st.hour, sky = skyFor(hour), night = sky !== SKY.day;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = sky[0]; g.fillRect(0, 0, 240, extraTop + 1);
  if (sky === SKY.night) for (let i = 0; i < extraTop / 6; i++) { g.fillStyle = i % 3 ? "#cdb7c5" : P.win; g.fillRect((i * 61) % 232 + 4, (i * 23) % Math.max(1, extraTop), 1, 1); }
  g.setTransform(1, 0, 0, 1, 0, extraTop);
  const b = st.buildings || {};
  const tick = reduce ? 0 : t;

  // 하늘·해·별
  R(0, 0, 240, 176, sky[0]); R(0, 14, 240, 14, sky[1]); R(0, 28, 240, 14, sky[2]); R(0, 42, 240, 10, sky[3]);
  if (sky === SKY.night) for (let i = 0; i < 14; i++) R((i * 47) % 230 + 4, (i * 19) % 40 + 3, 1, 1, i % 3 ? "#cdb7c5" : P.win);
  const sunX = 20 + ((hour * 60 + st.minute - 360) / 720) * 190;
  if (hour >= 6 && hour < 19) { R(sunX - 1, 13, 12, 12, P.ink); R(sunX, 14, 10, 10, hour >= 17 ? "#ff9e7a" : P.win); }
  else { R(200, 8, 9, 9, P.ink); R(201, 9, 7, 7, "#e6dccb"); R(204, 9, 4, 4, sky[0]); }

  // 땅·길·강
  R(0, 52, 240, 124, P.grass); for (let i = 0; i < 40; i++) R((i * 53) % 240, 58 + (i * 37) % 110, 2, 1, P.grass2);
  R(0, 118, 240, 14, P.road); for (let i = 0; i < 240; i += 12) R(i + (Math.floor(i / 12) % 2) * 6, 124, 6, 1, P.road2);
  R(0, 117, 240, 1, P.ink); R(0, 132, 240, 1, P.ink);
  R(176, 52, 24, 124, P.water); for (let i = 0; i < 8; i++) R(178 + ((i * 7 + tick / 90) % 20 | 0), 60 + i * 14, 4, 1, P.water2);
  // 다리 (공사 중)
  R(170, 113, 36, 3, P.ink); R(171, 114, 34, 1, P.road2); R(172, 116, 3, 6, P.ink); R(201, 116, 3, 6, P.ink);
  cone(R, 184, 106);
  // 시계탑 (공사 중)
  R(214, 22, 18, 54, P.ink); R(215, 23, 16, 53, P.wall2); R(212, 16, 22, 7, P.roof); R(212, 15, 22, 1, P.ink);
  R(218, 30, 10, 10, P.ink); R(219, 31, 8, 8, P.paper);
  const ang = ((hour % 12) * 60 + st.minute) / 720 * Math.PI * 2; R(222 + Math.round(Math.sin(ang) * 2), 34 - Math.round(Math.cos(ang) * 2), 1, 1, P.ink); R(222, 34, 1, 1, P.ink);

  // 집들
  house(R, 10, 78, 42, 36, P.roof, true, night);
  house(R, 66, 84, 32, 30, P.roof2, false, night);
  house(R, 112, 80, 38, 34, P.roof3, true, night);

  // 빵집 상태: 출력 길이만큼 영수증이 흘러나온다
  if (b.bakery) {
    const out = b.bakery.ambient ? b.bakery.ambient[0] : undefined;
    if (b.bakery.broken) {
      const long = out == null ? 30 : Math.min(60, Math.max(4, Math.round(String(out).length / 50)));
      const len = reduce ? long : Math.min(long, 8 + Math.floor((t / 40) % (long + 20)));
      R(29, 105, 8, 2, P.ink);
      for (let i = 0; i < len; i++) { const rx = 30 + Math.round(Math.sin(i / 5) * 3), ry = 107 + i; if (ry > 174) break; R(rx - 1, ry, 8, 1, P.ink); R(rx, ry, 6, 1, P.paper); if (i % 3 === 0) R(rx + 1, ry, 4, 1, "#9a7f96"); }
      smoke(R, 44, 60, t, reduce);
      alert(R, 28, 58, t, reduce);
    } else { bread(R, 18, 108); bread(R, 40, 108); flag(R, 46, 62); }
    if (b.bakery.open) outline(R, BUILDING_SPOTS.bakery, t, reduce);
  }

  // 가로등: 학생 코드가 이 시각에 ON을 출력하면 켜진다
  let lit = correctLamp(hour);
  if (b.lamp) {
    if (st.lampOverride !== undefined) lit = st.lampOverride === "ON";
    else if (b.lamp.ambient) lit = b.lamp.ambient[hour] === "ON";
  }
  for (const x of [58, 104, 156]) lamp(R, g, x, 102, lit, t, reduce);
  if (b.lamp) {
    if (b.lamp.broken) alert(R, 102, 84, t, reduce); else flag(R, 108, 86);
    if (b.lamp.open) outline(R, BUILDING_SPOTS.lamp, t, reduce);
  }

  // 꽃·주민·수리공
  for (let i = 0; i < 6; i++) { R(70 + i * 6, 140, 3, 3, i === 5 ? P.winOff : "#ff9e7a"); R(71 + i * 6, 143, 1, 3, P.grass2); }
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
function flag(R, x, y) { R(x, y, 1, 10, P.ink); R(x + 1, y, 6, 4, P.ink); R(x + 1, y + 1, 5, 2, P.success); }
function bread(R, x, y) { R(x, y, 9, 6, P.ink); R(x + 1, y + 1, 7, 4, "#e3a25a"); R(x + 2, y + 1, 5, 1, "#f6d08a"); }
function cone(R, x, y) { R(x, y, 5, 6, P.ink); R(x + 1, y + 1, 3, 4, "#ff9e7a"); R(x + 1, y + 3, 3, 1, P.paper); }
function smoke(R, x, y, t, reduce) { for (let i = 0; i < 3; i++) { const sy = y - (reduce ? i * 8 : (t / 30 + i * 12) % 30); R(x + i * 2, sy, 4, 4, "#cdb7c5"); } }
function outline(R, s, t, reduce) { const c = reduce || Math.floor(t / 300) % 2 ? P.win : P.paper; R(s.x, s.y, s.w, 1, c); R(s.x, s.y + s.h, s.w, 1, c); R(s.x, s.y, 1, s.h, c); R(s.x + s.w, s.y, 1, s.h + 1, c); }
