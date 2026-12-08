// 버그빌 수리공 — 그레이박스 (빵집·가로등)
import { STR } from "./strings.js";
import { drawTown, hitTest, BUILDING_SPOTS } from "./town.js";
import { Editor } from "./editor.js";
import { PyRunner } from "./runner.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const LANG = params.get("lang") === "en" ? "en" : "ko";
const T = (k) => STR[LANG][k] ?? STR.ko[k] ?? k;
const EN = LANG === "en";
document.documentElement.lang = LANG;
document.querySelectorAll("[data-t]").forEach((e) => { e.textContent = T(e.dataset.t); });
$("nick").placeholder = T("nickPh");

// ---------- 챕터·난이도 ----------
const CHAPTERS = [
  { n: 1, ko: "변수·자료형", en: "Variables" }, { n: 2, ko: "입출력", en: "Input/Output" },
  { n: 3, ko: "조건문", en: "if / else" }, { n: 4, ko: "for", en: "for" }, { n: 5, ko: "while", en: "while" },
  { n: 6, ko: "리스트", en: "Lists" }, { n: 7, ko: "딕셔너리", en: "Dicts" }, { n: 8, ko: "문자열", en: "Strings" },
  { n: 9, ko: "함수", en: "Functions" },
];
const LEVELS = ["easy", "normal", "hard"];
const DAY_START = 9 * 60, DAY_END = 18 * 60, RUN_COST = 30, HINT_COST = 60;

let CONTENT = null;
const saved = loadSave();
const S = { chapters: new Set(saved.lastChapters || [1, 3]), level: saved.lastLevel || "easy", seed: randSeed(), nick: saved.nick || "" };
let day = null; // 진행 중인 한 판
let current = null; // 열려 있는 건물
const runner = new PyRunner(new URL("./py-worker.js", import.meta.url), EN);
const editor = new Editor($("ta"), $("hl"), $("gutter"), $("linesBg"), $("edWrap"));

function loadSave() { try { return JSON.parse(localStorage.getItem("bugville-save") || "{}"); } catch { return {}; } }
function writeSave(patch) { const s = { ...loadSave(), ...patch }; try { localStorage.setItem("bugville-save", JSON.stringify(s)); } catch {} return s; }
function randSeed() { return String(1000 + Math.floor(Math.random() * 9000)); }
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- 타이틀 ----------
function renderTitle() {
  const avail = new Set(CONTENT ? CONTENT.buildings.map((b) => b.chapter) : [1, 3]);
  $("chapterOpts").innerHTML = "";
  for (const c of CHAPTERS) {
    const b = document.createElement("button");
    b.className = "opt" + (avail.has(c.n) ? "" : " locked");
    b.textContent = c[LANG] + (avail.has(c.n) ? "" : " 🔒");
    b.setAttribute("aria-pressed", String(S.chapters.has(c.n) && avail.has(c.n)));
    b.title = avail.has(c.n) ? "" : T("soon");
    b.onclick = () => {
      if (!avail.has(c.n)) { toast(T("soon"), true); return; }
      if (S.chapters.has(c.n) && S.chapters.size > 1) S.chapters.delete(c.n); else S.chapters.add(c.n);
      renderTitle();
    };
    $("chapterOpts").appendChild(b);
  }
  $("levelOpts").innerHTML = "";
  for (const l of LEVELS) {
    const b = document.createElement("button");
    b.className = "opt"; b.textContent = T("lv_" + l);
    b.setAttribute("aria-pressed", String(S.level === l));
    b.onclick = () => { S.level = l; renderTitle(); };
    $("levelOpts").appendChild(b);
  }
  $("levelDesc").textContent = T("lvd_" + S.level);
  $("seed").value = S.seed; $("nick").value = S.nick;
}
$("diceBtn").onclick = () => { S.seed = randSeed(); $("seed").value = S.seed; };
$("diceBtn").setAttribute("aria-label", T("newSeed"));
$("seed").oninput = () => { $("seed").value = $("seed").value.replace(/\D/g, "").slice(0, 4); S.seed = $("seed").value; };
$("nick").oninput = () => { S.nick = $("nick").value.trim(); };
$("startBtn").onclick = () => { if (!/^\d{4}$/.test(S.seed)) S.seed = randSeed(); startDay(); };

// ---------- 한 판 시작 ----------
function mutate(b, rng, level) {
  // 시드 고정 Fisher–Yates: 어느 브라우저에서도 같은 시드면 같은 버그
  const order = b.bugs.slice();
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const want = level === "hard" ? 2 : 1;
  let code = b.code; const used = [];
  for (const bug of order) {
    if (used.length >= want) break;
    if (code.split(bug.find).length !== 2) continue; // 이미 다른 버그와 겹치면 건너뜀
    code = code.replace(bug.find, bug.replace); used.push(bug);
  }
  return { code, bugs: used };
}
function startDay() {
  writeSave({ lastChapters: [...S.chapters], lastLevel: S.level, nick: S.nick });
  const rng = mulberry32(Number(S.seed) * 97 + LEVELS.indexOf(S.level) * 7 + [...S.chapters].reduce((a, c) => a + (1 << c), 0));
  const list = CONTENT.buildings.filter((b) => S.chapters.has(b.chapter));
  day = {
    seed: S.seed, level: S.level, chapters: [...S.chapters].sort(), time: DAY_START, runs: 0, hints: 0, ended: false,
    buildings: list.map((b) => { const m = mutate(b, rng, S.level); return { def: b, start: m.code, code: m.code, bugs: m.bugs, fixed: false, results: null, ambient: null, hintShown: S.level === "easy" }; }),
  };
  $("titleScreen").classList.remove("on"); $("resultScreen").classList.remove("on");
  closeBuilding();
  say(T("morning"));
  updateHud();
  for (const b of day.buildings) refreshAmbient(b);
  if (!loadSave().tutorialDone) setTimeout(() => tutorial(0), 400);
}

// ---------- 건물 열기 ----------
function openBuilding(b) {
  current = b;
  $("editorEmpty").hidden = true; $("edWrap").hidden = false;
  $("bName").textContent = (b.def.id === "bakery" ? "🍞 " : "💡 ") + b.def.name[LANG] + T("codeSuffix");
  $("bChapter").hidden = false; $("bChapter").textContent = b.def.chapterName[LANG];
  setStateTag();
  editor.set(b.code);
  editor.mark(b.hintShown && !b.fixed ? hintLines(b) : [], []);
  renderRows(b);
  setMsg(b.fixed ? T("alreadyFixed") : "", false);
  say("<b>" + b.def.name[LANG] + "</b> — " + (b.fixed ? T("thanks") : b.bugs[0].symptom[LANG]));
  for (const id of ["resetBtn", "hintBtn"]) $(id).disabled = b.fixed;
  $("hintBtn").disabled = !hintAllowed(b);
  setRunBtn();
}
function closeBuilding() {
  current = null;
  $("editorEmpty").hidden = false; $("edWrap").hidden = true;
  $("bName").textContent = T("pickBuilding"); $("bChapter").hidden = true; $("bState").hidden = true;
  $("rows").innerHTML = ""; $("scenCount").textContent = ""; setMsg("");
  for (const id of ["resetBtn", "hintBtn"]) $(id).disabled = true;
  setRunBtn();
}
function hintLines(b) { return [...new Set(b.bugs.flatMap((x) => x.lines))]; }
function setStateTag() {
  const t = $("bState"); t.hidden = false;
  t.className = "tag " + (current.fixed ? "good" : "bad");
  t.textContent = current.fixed ? T("fixedTag") : T("brokenTag");
}
editor.onChange = (code) => { if (current) current.code = code; };

// ---------- 시나리오 표 ----------
function face(color) {
  const c = document.createElement("canvas"); c.width = 11; c.height = 11; c.className = "face";
  const x = c.getContext("2d");
  x.fillStyle = "#38243a"; x.fillRect(1, 0, 9, 11); x.fillStyle = "#f9ce9e"; x.fillRect(2, 3, 7, 6);
  x.fillStyle = color; x.fillRect(1, 0, 9, 3); x.fillStyle = "#38243a"; x.fillRect(3, 5, 1, 1); x.fillRect(7, 5, 1, 1);
  return c;
}
const FACE_COLORS = ["#ae4f43", "#35614e", "#8b4860", "#3f5f7a", "#d48764"];
function short(s) { if (s === undefined) return "—"; const q = JSON.stringify(s); return s.length > 10 ? q.slice(0, 9) + "…\"" : q; }
function renderRows(b, upto = Infinity, running = -1) {
  const rows = $("rows"); rows.innerHTML = "";
  b.def.scenarios.forEach((s, i) => {
    const r = document.createElement("div"); r.className = "row" + (i === running ? " run" : "");
    r.appendChild(face(FACE_COLORS[i % FACE_COLORS.length]));
    const who = document.createElement("span"); who.textContent = (EN ? s.whoEn : s.who) + ": " + s.label[LANG]; r.appendChild(who);
    const exp = document.createElement("span"); exp.className = "mono"; exp.textContent = T("want") + " " + s.expect; r.appendChild(exp);
    const got = document.createElement("span"); got.className = "mono";
    const res = b.results && i < upto ? b.results[i] : null;
    if (res) { got.classList.add(res.ok ? "ok" : "no"); got.textContent = (res.error ? T("errShort") : short(res.out)) + (res.ok ? " ✓" : " ✗"); got.title = res.error || res.out; }
    else got.textContent = "…";
    r.appendChild(got); rows.appendChild(r);
  });
  const done = b.results ? b.results.filter((r) => r.ok).length : 0;
  $("scenCount").textContent = b.results ? `${done}/${b.def.scenarios.length}` : "";
}

// ---------- 실행 ----------
function setRunBtn() {
  const btn = $("runBtn");
  if (!runner.ready) { btn.textContent = T("loadingPy"); btn.disabled = true; return; }
  btn.textContent = T("run") + ` (${RUN_COST}${T("min")})`;
  btn.disabled = !current || current.fixed || !day || day.ended || busy;
}
let busy = false;
$("runBtn").onclick = async () => {
  if (!current || busy) return;
  const b = current; busy = true; setRunBtn();
  day.runs++; spend(RUN_COST);
  setMsg(T("running"));
  const res = await runner.run(b.code, b.def.scenarios, ambientInputs(b));
  b.results = res.results; b.ambient = res.ambient;
  // 한 명씩 차례로 보여 준다
  const step = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450;
  for (let i = 0; i < b.results.length; i++) {
    renderRows(b, i + 1, i);
    showScenarioInTown(b, i);
    if (step) await wait(step);
  }
  renderRows(b);
  hideReceipt();
  const firstErr = b.results.find((r) => r.error);
  const allOk = b.results.every((r) => r.ok);
  editor.mark(b.hintShown && !allOk ? hintLines(b) : [], firstErr && firstErr.line ? [firstErr.line] : []);
  if (allOk) {
    b.fixed = true; setStateTag(); toast(b.def.name[LANG] + " " + T("fixedToast"));
    setMsg(T("fixedMsg")); say("<b>" + b.def.name[LANG] + "</b> — " + T("thanks"));
    $("resetBtn").disabled = true; $("hintBtn").disabled = true;
    bumpStat(b.def.chapter, true);
  } else {
    bumpStat(b.def.chapter, false);
    if (firstErr) setMsg((firstErr.line ? T("line") + " " + firstErr.line + ": " : "") + firstErr.error, true);
    else { const bad = b.results.findIndex((r) => !r.ok); const s = b.def.scenarios[bad]; setMsg(`${EN ? s.whoEn : s.who}: ${T("expected")} ${s.expect}, ${T("got")} ${short(b.results[bad].out)}`, true); }
  }
  busy = false; setRunBtn(); updateHud();
  checkEnd();
};
function ambientInputs(b) {
  if (b.def.id === "lamp") return Array.from({ length: 24 }, (_, h) => [String(h)]);
  if (b.def.id === "bakery") return [["2"]];
  return [];
}
async function refreshAmbient(b) {
  await runner.whenReady();
  const res = await runner.run(b.code, [], ambientInputs(b));
  b.ambient = res.ambient;
}
function townState() {
  const st = { hour: Math.floor(day ? day.time / 60 : 9), minute: day ? day.time % 60 : 0, buildings: {} };
  if (day) for (const b of day.buildings) {
    st.buildings[b.def.id] = { fixed: b.fixed, broken: !b.fixed, open: current === b, ambient: b.ambient };
  }
  if (scenarioView) Object.assign(st, scenarioView);
  return st;
}
let scenarioView = null;
function showScenarioInTown(b, i) {
  const s = b.def.scenarios[i], r = b.results[i];
  if (b.def.id === "lamp") {
    scenarioView = { hour: Number(s.input[0]), minute: 0, lampOverride: r.error ? null : r.out };
    clearTimeout(showScenarioInTown.t); showScenarioInTown.t = setTimeout(() => { scenarioView = null; }, 700);
    say(`${s.label[LANG]} → ${r.error ? T("errShort") : (r.out || "…")}  ${r.ok ? "✓" : "✗"}`);
  }
  if (b.def.id === "bakery") {
    showReceipt(`${EN ? s.whoEn : s.who} · ${s.label[LANG]}\n------\n${r.error ? "ERROR" : (r.out.length > 120 ? r.out.slice(0, 120) + "…(" + r.out.length + T("chars") + ")" : r.out || "(empty)")}`);
  }
}
function showReceipt(text) {
  const el = $("receipt"); el.textContent = text; el.style.display = "block"; el.style.whiteSpace = "pre-wrap";
  const spot = spotRect("bakery"); el.style.left = spot.x + "px"; el.style.top = Math.max(8, spot.y - 40) + "px";
}
function hideReceipt() { $("receipt").style.display = "none"; }

// ---------- 힌트·초기화 ----------
$("hintBtn").onclick = () => {
  if (!current || current.fixed) return;
  if (!hintAllowed(current)) return;
  const free = day.level === "easy";
  current.hintShown = true; current.hintUsed = true; day.hints++; if (!free) spend(HINT_COST);
  editor.mark(hintLines(current), []);
  say("💡 " + current.bugs.map((x) => x.hint[LANG]).join(" / "));
  $("hintBtn").disabled = !hintAllowed(current); updateHud(); checkEnd();
};
// 쉬움: 힌트(개념 설명)는 무료로 언제든. 보통: 1시간, 한 번. 어려움: 없음.
function hintAllowed(b) {
  if (!b || b.fixed || !day || day.ended || day.level === "hard") return false;
  return day.level === "easy" || !b.hintUsed;
};
$("resetBtn").onclick = () => {
  if (!current) return;
  current.code = current.start; editor.set(current.code);
  editor.mark(current.hintShown ? hintLines(current) : [], []); setMsg(T("resetDone"));
};

// ---------- 시간·HUD·끝 ----------
function spend(min) { day.time = Math.min(DAY_END, day.time + min); }
function fmt(t) { return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); }
function updateHud() {
  const save = loadSave();
  $("coins").textContent = save.coins || 0;
  if (!day) return;
  $("clockText").textContent = fmt(day.time);
  $("clock").classList.toggle("warn", DAY_END - day.time <= 90);
  $("fixedText").textContent = `${day.buildings.filter((b) => b.fixed).length}/${day.buildings.length}`;
}
function checkEnd() {
  if (!day || day.ended) return;
  const all = day.buildings.every((b) => b.fixed);
  if (!all && day.time < DAY_END) return;
  day.ended = true; setRunBtn();
  const fixed = day.buildings.filter((b) => b.fixed).length;
  const left = DAY_END - day.time;
  const coins = fixed * 50 + Math.floor(left / 30) * 5;
  const total = (loadSave().coins || 0) + coins;
  writeSave({ coins: total, days: (loadSave().days || 0) + 1 });
  // 저녁 연출: 해가 지고, 고친 가로등이 켜진다
  day.time = DAY_END; updateHud();
  say(all ? T("eveningGood") : T("eveningBad"));
  setTimeout(() => showResult(fixed, coins), 1800);
}
function showResult(fixed, coins) {
  $("resultTitle").textContent = fixed === day.buildings.length ? T("resultGood") : T("resultPart");
  $("rFixed").textContent = `${fixed}/${day.buildings.length}`;
  $("rRuns").textContent = day.runs;
  $("rCoins").textContent = "+" + coins;
  $("rCode").textContent = completionCode(fixed);
  $("rDetail").textContent = `${T("seedLabel")} ${day.seed} · ${T("lv_" + day.level)} · ${day.chapters.map((n) => CHAPTERS[n - 1][LANG]).join(", ")}${S.nick ? " · " + S.nick : ""}`;
  $("resultScreen").classList.add("on");
}
// 완료 코드: 시드·난이도·챕터·복구·실행 횟수 + 닉네임을 넣은 체크섬 (교사 확인 화면은 슬라이스에서)
function completionCode(fixed) {
  const mask = day.chapters.reduce((a, c) => a | (1 << (c - 1)), 0);
  const body = `${day.seed}${LEVELS.indexOf(day.level)}${mask.toString(36).toUpperCase().padStart(3, "0")}${fixed}${day.buildings.length}${Math.min(day.runs, 35).toString(36).toUpperCase()}`;
  let h = 2166136261; for (const ch of body + "|" + (S.nick || "") + "|bugville") { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return `BV-${body.slice(0, 4)}-${body.slice(4)}-${h.toString(36).toUpperCase().slice(0, 4)}`;
}
$("sameBtn").onclick = () => startDay();
$("againBtn").onclick = () => { S.seed = randSeed(); $("resultScreen").classList.remove("on"); renderTitle(); $("titleScreen").classList.add("on"); };
function bumpStat(ch, ok) { const s = loadSave(); const st = s.stats || {}; const c = st[ch] || { fix: 0, fail: 0 }; ok ? c.fix++ : c.fail++; st[ch] = c; writeSave({ stats: st }); }

// ---------- 말풍선·메시지 ----------
function say(html) { $("bubble").innerHTML = html; }
function setMsg(text, err = false) { const m = $("msg"); m.textContent = text; m.classList.toggle("err", !!err); }
function toast(text, bad = false) { const t = $("toast"); t.textContent = text; t.classList.toggle("bad", bad); t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.display = "none"; }, 1800); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 팔레트 (휴대폰) ----------
for (const [label, text] of [["if", "if "], ["for", "for "], ["in", " in "], ["range()", "range()"], ["int()", "int()"], ["print()", "print()"], [":", ":"], ["==", " == "], ["\"\"", "\"\""], ["[ ]", "[]"], ["⇥", "    "], ["⇤", "DEDENT"], ["⏎", "NEWLINE"]]) {
  const b = document.createElement("button"); b.textContent = label; b.setAttribute("aria-label", label);
  b.onpointerdown = (e) => e.preventDefault(); b.onmousedown = (e) => e.preventDefault();
  b.onclick = () => (text === "NEWLINE" ? editor.newline() : text === "DEDENT" ? editor.dedent() : editor.insert(text));
  $("palette").appendChild(b);
}

// ---------- 마을 캔버스 ----------
const cv = $("town"), g = cv.getContext("2d");
let scale = 1, offX = 0, offY = 0, extraTop = 0;
// 가로 240을 기준으로 배율을 정하고, 남는 높이는 하늘(캔버스 위쪽)로 채운다
function fitCanvas() {
  const box = $("townBox").getBoundingClientRect();
  const w = box.width - 6, h = box.height - 6;
  scale = Math.min(w / 240, h / 176);
  const H = Math.max(176, Math.floor(h / scale));
  extraTop = H - 176;
  if (cv.height !== H) cv.height = H;
  cv.style.width = 240 * scale + "px"; cv.style.height = H * scale + "px";
  const r = cv.getBoundingClientRect(); offX = r.left - box.left; offY = r.top - box.top + extraTop * scale;
}
function spotRect(id) {
  const s = BUILDING_SPOTS[id]; return { x: offX + s.x * scale, y: offY + s.y * scale };
}
addEventListener("resize", fitCanvas);
cv.addEventListener("click", (e) => {
  if (!day || busy) return;
  const r = cv.getBoundingClientRect();
  const id = hitTest((e.clientX - r.left) / scale, (e.clientY - r.top) / scale - extraTop);
  const b = day.buildings.find((x) => x.def.id === id);
  if (b) { openBuilding(b); tutorialEvent("opened"); }
  else if (id) toast(T("notToday"), true);
});
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
function frame(t) { drawTown(g, t, townState(), reduce, extraTop); requestAnimationFrame(frame); }

// ---------- 튜토리얼 ----------
const TUT = ["tut1", "tut2", "tut3", "tut4", "tut5"];
const TUT_TARGET = ["townBox", "editor", "scen", "runBtn", "hintBtn"];
let tutStep = -1, tutEls = null;
function tutorial(i) {
  tutorialClose();
  tutStep = i; if (i >= TUT.length) { writeSave({ tutorialDone: true }); tutStep = -1; return; }
  const target = $(TUT_TARGET[i]).getBoundingClientRect();
  const hole = document.createElement("div"); hole.className = "tut-hole";
  Object.assign(hole.style, { left: target.left - 4 + "px", top: target.top - 4 + "px", width: target.width + 8 + "px", height: target.height + 8 + "px" });
  const box = document.createElement("div"); box.className = "tut-box"; box.setAttribute("role", "dialog");
  box.innerHTML = `<div>${T(TUT[i])}</div><div class="actions"><button class="btn" data-a="skip">${T("tutSkip")}</button><button class="btn run" data-a="next">${i === TUT.length - 1 ? T("tutDone") : T("tutNext")} (${i + 1}/${TUT.length})</button></div>`;
  document.body.append(hole, box);
  const below = target.bottom + 12 + 150 < innerHeight;
  box.style.left = Math.max(12, Math.min(innerWidth - box.offsetWidth - 12, target.left)) + "px";
  box.style.top = (below ? target.bottom + 12 : Math.max(12, target.top - box.offsetHeight - 12)) + "px";
  if (i === 0 && target.height > innerHeight * 0.5) box.style.top = target.top + $("bubble").offsetHeight + 30 + "px";
  box.querySelector('[data-a="next"]').onclick = () => { if (i === 0 && day && !current) { openBuilding(day.buildings[0]); } tutorial(i + 1); };
  box.querySelector('[data-a="skip"]').onclick = () => tutorial(TUT.length);
  tutEls = [hole, box];
}
function tutorialClose() { if (tutEls) tutEls.forEach((e) => e.remove()); tutEls = null; }
function tutorialEvent(ev) { if (ev === "opened" && tutStep === 0) tutorial(1); }
$("helpBtn").onclick = () => { if (day) { if (!current) openBuilding(day.buildings[0]); tutorial(0); } };
$("helpBtn").setAttribute("aria-label", T("help"));

// ---------- 게임 API (검증 도구용) ----------
window.__GA__ = {
  state: () => day && { seed: day.seed, level: day.level, time: day.time, runs: day.runs, ended: day.ended, buildings: day.buildings.map((b) => ({ id: b.def.id, fixed: b.fixed, bugs: b.bugs.map((x) => x.id), code: b.code })) },
  open: (id) => { const b = day && day.buildings.find((x) => x.def.id === id); if (b) openBuilding(b); return !!b; },
  setCode: (code) => { if (current) { current.code = code; editor.set(code); } },
  run: () => $("runBtn").click(),
  ready: () => runner.ready,
  busy: () => busy,
};

// ---------- 시작 ----------
(async function boot() {
  CONTENT = await fetch(new URL("../content/buildings.json", import.meta.url)).then((r) => r.json());
  renderTitle(); fitCanvas(); requestAnimationFrame(frame);
  $("engineNote").textContent = T("engineLoading");
  setRunBtn();
  runner.onReady = () => { $("engineNote").textContent = T("engineReady"); setRunBtn(); };
  runner.onError = (e) => { $("engineNote").textContent = T("engineFail") + " " + e; };
  runner.start();
  updateHud();
})();
