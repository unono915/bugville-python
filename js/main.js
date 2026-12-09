// 버그빌 수리공 — 건물마다 '고치기 → 덧붙이기(의뢰)' 일감을 차례로 해결하는 하루
import { STR } from "./strings.js";
import { drawTown, hitTest, BUILDING_SPOTS } from "./town.js";
import { Editor } from "./editor.js";
import { PyRunner } from "./runner.js";
import { makeCode } from "./code.js";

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
// 퇴근 시각은 오늘 일감 수와 난이도로 정한다 (일감 하나에 쉬움 120분 · 보통 100분 · 어려움 100분, 늦어도 18시)
const TASK_MINUTES = { easy: 120, normal: 100, hard: 100 };
const DAY_START = 9 * 60, DAY_LATEST = 18 * 60, RUN_COST = 20, HINT_COST = 30, MAX_BUILDINGS = 3;

let CONTENT = null, MC = {};
const saved = loadSave();
const S = { chapters: new Set(saved.lastChapters || [1, 3]), level: saved.lastLevel || "easy", seed: randSeed(), seedTyped: false, nick: saved.nick || "" };
let day = null; // 진행 중인 하루
let current = null; // 열려 있는 건물
const runner = new PyRunner(new URL("./py-worker.js", import.meta.url), EN);
const editor = new Editor($("ta"), $("hl"), $("gutter"), $("linesBg"), $("edWrap"));

function loadSave() { try { return JSON.parse(localStorage.getItem("bugville-save") || "{}"); } catch { return {}; } }
function writeSave(patch) { const s = { ...loadSave(), ...patch }; try { localStorage.setItem("bugville-save", JSON.stringify(s)); } catch {} return s; }
function randSeed() { return String(1000 + Math.floor(Math.random() * 9000)); }
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const L = (o) => (o ? o[LANG] ?? o.ko : "");
const who = (s) => (EN ? s.whoEn : s.who);

// ---------- 타이틀 ----------
function renderTitle() {
  const avail = new Set(CONTENT ? CONTENT.buildings.map((b) => b.chapter) : []);
  $("chapterOpts").innerHTML = "";
  for (const c of CHAPTERS) {
    const b = document.createElement("button");
    b.className = "opt" + (avail.has(c.n) ? "" : " locked");
    b.textContent = c.n + ". " + c[LANG] + (avail.has(c.n) ? "" : " 🔒");
    b.setAttribute("aria-pressed", String(S.chapters.has(c.n) && avail.has(c.n)));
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
$("diceBtn").onclick = () => { S.seed = randSeed(); S.seedTyped = false; $("seed").value = S.seed; };
$("seed").oninput = () => { $("seed").value = $("seed").value.replace(/\D/g, "").slice(0, 4); S.seed = $("seed").value; S.seedTyped = true; };
$("nick").oninput = () => { S.nick = $("nick").value.trim(); };
$("startBtn").onclick = () => { if (!/^\d{4}$/.test(S.seed)) { S.seed = randSeed(); S.seedTyped = false; } startDay(); };

// ---------- 약한 개념 기록 (이 기기에만 저장) ----------
// mcStats[mc] = { ok: 해결 수, bad: 힘들었던 횟수 }. 약할수록 다음 판에 더 자주 나온다.
function weakness(mc) { const s = (loadSave().mcStats || {})[mc]; return s ? (s.bad + 1) / (s.ok + s.bad + 2) : 0.5; }
function bumpMc(mcs, ok, struggled) {
  const all = loadSave().mcStats || {};
  for (const mc of mcs) { const s = all[mc] || { ok: 0, bad: 0 }; if (ok) s.ok++; if (struggled) s.bad++; all[mc] = s; }
  writeSave({ mcStats: all });
}
function pickWeighted(rng, items, weightOf) {
  const w = items.map(weightOf), sum = w.reduce((a, b) => a + b, 0);
  let r = rng() * sum;
  for (let i = 0; i < items.length; i++) { r -= w[i]; if (r < 0) return i; }
  return items.length - 1;
}
function shuffle(rng, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- 하루 만들기 ----------
function fixTask(def, bug) {
  return { type: "fix", mcs: [bug.mc], bugs: [bug], start: def.code.split(bug.find).join(bug.replace), scenarios: def.scenarios,
    hints: bug.hints, lines: bug.lines, title: L(bug.symptom) };
}
// 어려움: 콘텐츠 검사(G6)를 통과한 조합 목록(def.pairs)에서만 고른다
function pairTask(def, pair) {
  const a = def.bugs.find((x) => x.id === pair.a), b = def.bugs.find((x) => x.id === pair.b);
  return { type: "fix", mcs: [a.mc, b.mc], bugs: [a, b], start: pair.code, scenarios: def.scenarios,
    hints: [0, 1].map((k) => ({ ko: a.hints[k].ko + " / " + b.hints[k].ko, en: a.hints[k].en + " / " + b.hints[k].en })), lines: pair.lines, title: L(a.symptom) + " " + L(b.symptom) };
}
function requestTask(def, req) {
  return { type: "request", mcs: [req.mc], req, start: req.starter, scenarios: req.scenarios, hints: req.hints, lines: req.lines, title: L(req.brief) };
}
// 선생님이 시드를 직접 적으면(반 전체가 같은 마을) 약점 가중치를 끄고 시드만으로 정한다
function buildTasks(def, rng, level, nTasks, adaptive) {
  const wt = (mc) => (adaptive ? 0.4 + 2 * weakness(mc) : 1);
  const tasks = [], used = new Set();
  const pickBug = () => {
    const pool = def.bugs.filter((x) => !used.has(x.id));
    const i = pickWeighted(rng, pool, (x) => wt(x.mc)); used.add(pool[i].id); return pool[i];
  };
  const mcOf = (id) => def.bugs.find((x) => x.id === id).mc;
  if (level === "hard" && def.pairs.length) {
    const p = def.pairs[pickWeighted(rng, def.pairs, (q) => wt(mcOf(q.a)) + wt(mcOf(q.b)))];
    used.add(p.a); used.add(p.b); tasks.push(pairTask(def, p));
  } else tasks.push(fixTask(def, pickBug()));
  while (tasks.length < nTasks - 1) tasks.push(fixTask(def, pickBug()));
  if (def.requests.length) tasks.push(requestTask(def, def.requests[Math.floor(rng() * def.requests.length)]));
  return tasks;
}
function avgWeak(def) { return def.bugs.reduce((a, x) => a + weakness(x.mc), 0) / def.bugs.length; }
function startDay() {
  writeSave({ lastChapters: [...S.chapters], lastLevel: S.level, nick: S.nick });
  const adaptive = !S.seedTyped;
  const rng = mulberry32(Number(S.seed) * 97 + LEVELS.indexOf(S.level) * 7 + [...S.chapters].reduce((a, c) => a + (1 << c), 0));
  let pool = shuffle(rng, CONTENT.buildings.filter((b) => S.chapters.has(b.chapter)));
  const chosen = [];
  while (chosen.length < MAX_BUILDINGS && pool.length) {
    const i = pickWeighted(rng, pool, (b) => (adaptive ? 0.4 + 2 * avgWeak(b) : 1));
    chosen.push(pool.splice(i, 1)[0]);
  }
  chosen.sort((a, b) => a.chapter - b.chapter);
  // 건물이 하나면 고치기 2번 + 의뢰, 여럿이면 건물마다 고치기 1번 + 의뢰
  const per = chosen.length === 1 ? 3 : 2;
  day = {
    seed: S.seed, level: S.level, adaptive, chapters: [...S.chapters].sort((a, b) => a - b), time: DAY_START, runs: 0, hints: 0, ended: false,
    buildings: chosen.map((def) => { const b = { def, tasks: buildTasks(def, rng, S.level, per, adaptive), ti: 0, ambient: null }; loadTask(b, 0); return b; }),
  };
  const nTasks = day.buildings.reduce((k, b) => k + b.tasks.length, 0);
  day.end = Math.min(DAY_LATEST, DAY_START + nTasks * (TASK_MINUTES[S.level] || 90));
  $("titleScreen").classList.remove("on"); $("resultScreen").classList.remove("on");
  closeBuilding(); renderBList();
  say(T("morning").replace("{end}", fmt(day.end)));
  updateHud();
  for (const b of day.buildings) refreshAmbient(b);
  if (!loadSave().tutorialDone) setTimeout(() => tutorial(0), 400);
}
function loadTask(b, i) {
  b.ti = i;
  const t = b.tasks[i];
  if (t) { t.code = t.code ?? t.start; t.hintTier = t.hintTier || 0; t.runs = t.runs || 0; }
}
const task = (b) => (b ? b.tasks[b.ti] : undefined);
const isDone = (b) => b.ti >= b.tasks.length;

// ---------- 건물 목록 (휴대폰·키보드용) ----------
function statusIcon(b) { if (isDone(b)) return "✅"; const t = task(b); if (t.solved) return "✨"; return t.type === "fix" ? "❗" : "📜"; }
function renderBList() {
  const el = $("bList"); el.innerHTML = "";
  if (!day) return;
  for (const b of day.buildings) {
    const btn = document.createElement("button");
    btn.className = "bitem"; btn.dataset.id = b.def.id;
    btn.setAttribute("aria-pressed", String(current === b));
    const n = b.tasks.filter((t) => t.solved).length;
    btn.textContent = `${statusIcon(b)} ${b.def.icon} ${L(b.def.name)} ${n}/${b.tasks.length}`;
    btn.onclick = () => { if (!busy) { openBuilding(b); tutorialEvent("opened"); } };
    el.appendChild(btn);
  }
}

// ---------- 건물 열기 ----------
function openBuilding(b) {
  current = b;
  const done = isDone(b);
  $("editorEmpty").hidden = !done; $("edWrap").hidden = done;
  $("bName").textContent = b.def.icon + " " + L(b.def.name) + T("codeSuffix");
  $("bChapter").hidden = false; $("bChapter").textContent = b.def.chapter + ". " + L(b.def.chapterName);
  setStateTag(); renderBList();
  const t = task(b);
  $("nextBtn").hidden = !(t && t.solved);
  if (done) {
    $("editorEmpty").textContent = T("allDoneHere");
    $("rows").innerHTML = ""; $("scenCount").textContent = "";
    setMsg(T("alreadyFixed"));
    say("<b>" + esc(L(b.def.name)) + "</b> — " + T("thanks"));
  } else {
    editor.set(t.code);
    markEditor(b);
    renderRows(b);
    setMsg(t.solved ? (t.type === "fix" ? T("fixedMsg") : T("requestDone")) : t.type === "request" ? T("requestMsg") : "", false);
    say(taskBubble(b));
  }
  updateButtons();
}
// 말풍선: 증상(또는 의뢰)은 항상 맨 위에 두고, 본 힌트는 그 아래에 붙인다. 해결하면 개념 카드.
function taskBubble(b) {
  const t = task(b);
  if (t.solved) return learnedHtml(b, t);
  const head = t.type === "fix" ? "❗ <b>" + esc(L(b.def.name)) + "</b> — " : "📜 <b>" + T("requestLabel") + " · " + esc(L(t.req.title)) + "</b><br>";
  const hints = [];
  for (let k = 0; k < t.hintTier; k++) hints.push(`<div class="hint-line">💡${k + 1} ` + esc(L(t.hints[k])) + "</div>");
  return head + esc(t.title) + hints.join("");
}
// 고친 직후 보여 주는 개념 카드: 무엇을 바로잡았는지(또는 새로 익혔는지) 바로 짚는다
function learnedHtml(b, t) {
  const head = t.type === "fix" ? T("learnedFix") : T("learnedReq");
  const cards = t.mcs.map((mc) => MC[mc]).filter(Boolean)
    .map((m) => `<div class="card-line"><b>${esc(L(m.name))}</b><br>${esc(L(m.card))}</div>`).join("");
  return `✨ <b>${esc(L(b.def.name))}</b> — ${head}${cards}`;
}
function closeBuilding() {
  current = null;
  $("editorEmpty").hidden = false; $("edWrap").hidden = true; $("editorEmpty").textContent = T("editorEmpty");
  $("bName").textContent = T("pickBuilding"); $("bChapter").hidden = true; $("bState").hidden = true;
  $("rows").innerHTML = ""; $("scenCount").textContent = ""; setMsg(""); $("nextBtn").hidden = true;
  updateButtons();
}
function setStateTag() {
  const el = $("bState"); el.hidden = false;
  const t = task(current);
  const k = !t || t.solved ? "good" : t.type === "fix" ? "bad" : "req";
  el.className = "tag " + k;
  el.textContent = !t || t.solved ? T("fixedTag") : t.type === "fix" ? T("brokenTag") : T("requestLabel");
}
// 줄 표시: 쉬움은 처음부터, 보통은 힌트 2단계를 본 뒤, 어려움은 없음
function showLines(b) { const t = task(b); return !!t && !t.solved && (day.level === "easy" || (day.level === "normal" && t.hintTier >= 2)); }
// 학생이 줄을 넣거나 지우면 편집기가 옮겨 둔 힌트 줄(markLines)을 쓴다
function markEditor(b, errLine) { const t = task(b); editor.mark(showLines(b) ? t.markLines || t.lines : [], errLine ? [errLine] : []); }
editor.onChange = (code) => { const t = task(current); if (t && !t.solved) { t.code = code; if (showLines(current)) t.markLines = editor.hintLines.slice(); } };

// ---------- 시나리오 표 ----------
function face(color) {
  const c = document.createElement("canvas"); c.width = 11; c.height = 11; c.className = "face";
  const x = c.getContext("2d");
  x.fillStyle = "#38243a"; x.fillRect(1, 0, 9, 11); x.fillStyle = "#f9ce9e"; x.fillRect(2, 3, 7, 6);
  x.fillStyle = color; x.fillRect(1, 0, 9, 3); x.fillStyle = "#38243a"; x.fillRect(3, 5, 1, 1); x.fillRect(7, 5, 1, 1);
  return c;
}
const FACE_COLORS = ["#ae4f43", "#35614e", "#8b4860", "#3f5f7a", "#d48764", "#6b3a52"];
const show = (s) => (s === "" ? T("emptyOut") : s);
function clip(s, n = 60) { s = String(s); return s.length > n ? s.slice(0, n) + "…(" + s.length + T("chars") + ")" : s; }
function pyRepr(v) {
  if (typeof v === "string") return "'" + v + "'";
  if (Array.isArray(v)) return "[" + v.map(pyRepr).join(", ") + "]";
  if (v && typeof v === "object") return "{" + Object.entries(v).map(([k, x]) => pyRepr(k) + ": " + pyRepr(x)).join(", ") + "}";
  return String(v);
}
function inputText(s) {
  const parts = (s.input || []).map((v) => JSON.stringify(v));
  const vars = Object.entries(s.vars || {}).map(([k, v]) => k + " = " + pyRepr(v));
  return [parts.length ? "input: " + parts.join(", ") : "", ...vars].filter(Boolean).join(" · ");
}
// 숨은 주민은 실행 전에는 ??? 로 보이고, 실패했을 때만 사정을 드러낸다 (외워서 맞히기 방지)
function renderRows(b, upto = Infinity, running = -1) {
  const t = task(b), rows = $("rows"); rows.innerHTML = "";
  t.scenarios.forEach((s, i) => {
    const res = t.results && i < upto ? t.results[i] : null;
    const reveal = !s.hidden || (res && !res.ok) || t.solved; // 해결한 뒤에는 숨은 주민도 보여 준다
    const r = document.createElement("div"); r.className = "row" + (i === running ? " run" : "") + (s.hidden ? " hidden-v" : "");
    r.appendChild(face(s.hidden ? "#9a7f96" : FACE_COLORS[i % FACE_COLORS.length]));
    const w = document.createElement("div"); w.className = "who";
    const name = document.createElement("span");
    const tag = L(s.label).startsWith(who(s)) ? L(s.label) : who(s) + ": " + L(s.label);
    name.textContent = s.hidden ? T("hiddenWho") + (reveal ? " " + tag : "") : tag;
    w.appendChild(name);
    if (reveal) { const inp = document.createElement("small"); inp.className = "inp"; inp.textContent = inputText(s); w.appendChild(inp); }
    r.appendChild(w);
    const exp = document.createElement("pre"); exp.className = "mono want"; exp.textContent = reveal ? s.expect : "???";
    exp.setAttribute("aria-label", T("want") + " " + (reveal ? s.expect : "???"));
    r.appendChild(exp);
    const got = document.createElement("pre"); got.className = "mono got";
    if (res) { got.classList.add(res.ok ? "ok" : "no"); got.textContent = res.ok ? "✓" : "✗ " + (res.error ? T("errShort") : clip(show(res.out))); got.title = res.error || res.out; }
    else got.textContent = "…";
    r.appendChild(got); rows.appendChild(r);
  });
  const done = t.results ? t.results.filter((r) => r.ok).length : 0;
  $("scenCount").textContent = `${done}/${t.scenarios.length}`;
}

// ---------- 실행 ----------
let busy = false;
function updateButtons() {
  const btn = $("runBtn");
  const t = task(current);
  btn.hidden = !$("nextBtn").hidden; // 다 고치면 실행 버튼 자리에 '다음 일' 버튼
  const open = !!(t && day && !day.ended && !t.solved);
  if (!runner.ready) { btn.textContent = T("loadingPy"); btn.disabled = true; }
  else { btn.textContent = T("run") + ` (${RUN_COST}${T("min")})`; btn.disabled = !open || busy; }
  $("resetBtn").disabled = !open || busy;
  const h = $("hintBtn");
  h.disabled = !hintAllowed(current) || busy;
  const tier = open ? t.hintTier : 0;
  h.textContent = T("hint") + (open && day.level !== "hard" ? ` ${Math.min(tier + 1, 2)}/2` : "") + (open && day.level === "normal" && tier < 2 ? ` (${HINT_COST}${T("min")})` : "");
}
$("runBtn").onclick = async () => {
  const b = current, t = task(b);
  if (!t || t.solved || busy || day.ended) return;
  busy = true; updateButtons();
  day.runs++; t.runs++; spend(RUN_COST);
  setMsg(T("running"));
  const amb = t.type === "fix" ? b.def.ambient : [];
  const res = await runner.run(t.code, t.scenarios, amb);
  t.results = res.results; if (amb.length) b.ambient = res.ambient;
  const step = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 380;
  for (let i = 0; i < t.results.length; i++) {
    renderRows(b, i + 1, i);
    showScenarioInTown(b, t, i);
    if (step) await wait(step);
  }
  renderRows(b); hideReceipt();
  const firstErr = t.results.find((r) => r.error);
  if (t.results.every((r) => r.ok)) solved(b, t);
  else {
    markEditor(b, firstErr && firstErr.line);
    if (firstErr) setMsg((firstErr.line ? T("line") + " " + firstErr.line + ": " : "") + firstErr.error, true);
    else {
      const bad = t.results.findIndex((r) => !r.ok), s = t.scenarios[bad];
      showDiff(s, t.results[bad].out);
    }
  }
  busy = false; updateButtons(); updateHud();
  checkEnd();
};
function solved(b, t) {
  t.solved = true;
  renderRows(b); // 해결했으니 숨은 주민도 공개
  bumpMc(t.mcs, true, t.runs > 2 || t.hintTier > 0);
  markEditor(b);
  toast(b.def.icon + " " + L(b.def.name) + " " + (t.type === "fix" ? T("fixedToast") : T("requestToast")));
  setMsg(t.type === "fix" ? T("fixedMsg") : T("requestDone"));
  say(learnedHtml(b, t));
  const next = b.tasks[b.ti + 1];
  if (next) {
    $("nextBtn").hidden = false;
    $("nextBtn").textContent = next.type === "request" ? T("nextRequest") : T("nextFix");
    updateButtons();
  } else b.ti = b.tasks.length;
  refreshAmbient(b); setStateTag(); renderBList();
}
$("nextBtn").onclick = () => {
  const b = current; if (!b || busy || isDone(b)) return;
  loadTask(b, b.ti + 1);
  openBuilding(b);
  refreshAmbient(b);
};
// 마을 연출: 고치는 중에는 학생 코드로, 의뢰 중이거나 다 고친 뒤에는 기준 코드로 돌린다
function ambientCode(b) { const t = task(b); return t && t.type === "fix" && !t.solved ? t.code : b.def.code; }
async function refreshAmbient(b) {
  await runner.whenReady();
  const res = await runner.run(ambientCode(b), [], b.def.ambient);
  b.ambient = res.ambient;
}
function townState() {
  const st = { hour: Math.floor(day ? day.time / 60 : 9), minute: day ? day.time % 60 : 0, buildings: {} };
  if (day) for (const b of day.buildings) {
    const t = task(b);
    st.buildings[b.def.id] = { broken: !!t && t.type === "fix" && !t.solved, request: !!t && t.type === "request" && !t.solved, done: !t || t.solved, open: current === b, ambient: b.ambient };
  }
  if (scenarioView) Object.assign(st, scenarioView);
  return st;
}
let scenarioView = null;
function showScenarioInTown(b, t, i) {
  const s = t.scenarios[i], r = t.results[i];
  scenarioView = { focus: b.def.id, focusOut: r.error ? null : r.out };
  if (b.def.id === "lamp") { scenarioView.hour = Number(s.input[0]); scenarioView.minute = 0; }
  clearTimeout(showScenarioInTown.t); showScenarioInTown.t = setTimeout(() => { scenarioView = null; }, 600);
  const head = s.hidden && r.ok ? T("hiddenWho") : who(s) + " · " + L(s.label);
  showReceipt(b.def.id, `${head}\n------\n${r.error ? "⚠ " + r.error : clip(show(r.out), 120)}  ${r.ok ? "✓" : "✗"}`);
}
function showReceipt(id, text) {
  const el = $("receipt"); el.textContent = text; el.style.display = "block";
  const spot = spotRect(id), box = $("townBox").getBoundingClientRect();
  el.style.left = Math.max(6, Math.min(box.width - el.offsetWidth - 6, spot.x)) + "px";
  el.style.top = Math.max(8, Math.min(box.height - el.offsetHeight - 6, spot.y - el.offsetHeight - 4)) + "px";
}
function hideReceipt() { $("receipt").style.display = "none"; }

// ---------- 힌트·초기화 ----------
// 쉬움: 힌트 2단계 무료 + 줄 표시. 보통: 단계마다 30분, 2단계 뒤 줄 표시. 어려움: 힌트 없음.
function hintAllowed(b) {
  const t = task(b);
  if (!t || t.solved || !day || day.ended || day.level === "hard") return false;
  return day.level === "easy" || t.hintTier < 2;
}
$("hintBtn").onclick = () => {
  const b = current; if (!hintAllowed(b) || busy) return;
  const t = task(b);
  if (t.hintTier < 2) { t.hintTier++; day.hints++; if (day.level === "normal") spend(HINT_COST); }
  say(taskBubble(b));
  markEditor(b); updateButtons(); updateHud(); checkEnd();
};
$("resetBtn").onclick = () => {
  const t = task(current); if (!t || t.solved) return;
  t.code = t.start; t.markLines = null; editor.set(t.code); markEditor(current); setMsg(T("resetDone"));
};

// ---------- 시간·HUD·끝 ----------
function spend(min) { day.time = Math.min(day.end, day.time + min); }
function fmt(t) { return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); }
function countTasks() { const all = day.buildings.flatMap((b) => b.tasks); return [all.filter((t) => t.solved).length, all.length]; }
function updateHud() {
  $("coins").textContent = loadSave().coins || 0;
  if (!day) return;
  $("clockText").textContent = fmt(day.time) + " / " + fmt(day.end);
  $("clock").title = T("closeAt") + " " + fmt(day.end);
  $("clock").classList.toggle("warn", day.end - day.time <= 90);
  const [d, n] = countTasks();
  $("fixedText").textContent = `${d}/${n}`;
}
function checkEnd() {
  if (!day || day.ended) return;
  const all = day.buildings.every(isDone);
  if (!all && day.time < day.end) return;
  day.ended = true; updateButtons();
  // 못 끝낸 일감(손을 댔거나 열려 있던 것)은 '힘들었던 개념'으로 기록
  for (const b of day.buildings) for (const t of b.tasks) if (!t.solved && (t.runs || t === task(b))) bumpMc(t.mcs, false, true);
  const [d] = countTasks();
  const coins = d * 40 + Math.floor((day.end - day.time) / 30) * 5;
  writeSave({ coins: (loadSave().coins || 0) + coins, days: (loadSave().days || 0) + 1 });
  day.time = day.end; updateHud();
  say(all ? T("eveningGood") : T("eveningBad"));
  setTimeout(() => showResult(coins), 1600);
}
function showResult(coins) {
  const [d, n] = countTasks();
  $("resultTitle").textContent = d === n ? T("resultGood") : T("resultPart");
  $("rFixed").textContent = `${d}/${n}`;
  $("rRuns").textContent = day.runs;
  $("rCoins").textContent = "+" + coins;
  $("rCode").textContent = completionCode(d, n);
  $("rDetail").textContent = `${T("seedLabel")} ${day.seed} · ${T("lv_" + day.level)} · ${day.chapters.map((c) => CHAPTERS[c - 1][LANG]).join(", ")}${S.nick ? " · " + S.nick : ""}`;
  renderNotes();
  $("resultScreen").classList.add("on");
}
// 수리 노트: 오늘 만난 오개념(또는 새 기능)을 개념 카드로 정리
function renderNotes() {
  const el = $("rNotes"); el.innerHTML = "";
  const seen = new Map();
  for (const b of day.buildings) for (const t of b.tasks) {
    if (!t.solved && !t.runs && t !== task(b)) continue;
    // 힌트를 봤거나 세 번 넘게 실행해서 풀었으면 '다시 보기'
    const state = !t.solved ? "no" : t.hintTier > 0 || t.runs > 3 ? "review" : "ok";
    for (const mc of t.mcs) {
      const prev = seen.get(mc), rank = { no: 0, review: 1, ok: 2 };
      if (!prev || rank[state] < rank[prev.state]) seen.set(mc, { state, b });
    }
  }
  const order = { no: 0, review: 1, ok: 2 };
  for (const [mc, v] of [...seen].sort((a, b) => order[a[1].state] - order[b[1].state])) {
    const m = MC[mc]; if (!m) continue;
    const d = document.createElement("div"); d.className = "note " + v.state;
    const h = document.createElement("b");
    const mark = v.state === "ok" ? "✓ " : v.state === "review" ? "↺ " : "… ";
    const tag = v.state === "ok" ? "" : " · " + T(v.state === "review" ? "noteReview" : "noteOpen");
    h.textContent = mark + v.b.def.icon + " " + L(m.name) + tag;
    const p = document.createElement("p"); p.textContent = L(m.card);
    d.append(h, p); el.appendChild(d);
  }
  $("rNotesLabel").hidden = !seen.size;
}
function completionCode(d, n) {
  return makeCode({ seed: day.seed, level: day.level, chapters: day.chapters, solved: d, total: n, runs: day.runs, nick: S.nick });
}
$("sameBtn").onclick = () => startDay();
$("againBtn").onclick = () => { S.seed = randSeed(); S.seedTyped = false; $("resultScreen").classList.remove("on"); renderTitle(); $("titleScreen").classList.add("on"); };

// ---------- 말풍선·메시지 ----------
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
function say(html) { $("bubble").innerHTML = html; }
function setMsg(text, err = false) { const m = $("msg"); m.textContent = text; m.classList.toggle("err", !!err); }
// 기대한 결과와 실제 결과를 나란히 두고, 서로 다른 줄에 색을 칠한다
function showDiff(s, out) {
  const exp = s.expect.split("\n"), got = String(out).split("\n");
  const n = Math.max(exp.length, got.length);
  const col = (lines, other, cls) => {
    const d = document.createElement("div"); d.className = "dcol";
    for (let i = 0; i < Math.min(n, 12); i++) {
      const p = document.createElement("div");
      const v = lines[i];
      p.className = "dl" + (v !== other[i] ? " " + cls : "");
      p.textContent = v === undefined ? T("noLine") : v === "" ? " " : clip(v, 80);
      d.appendChild(p);
    }
    if (n > 12) { const p = document.createElement("div"); p.className = "dl"; p.textContent = "…"; d.appendChild(p); }
    return d;
  };
  const m = $("msg"); m.textContent = ""; m.classList.add("err");
  const head = document.createElement("div");
  head.textContent = (s.hidden ? T("hiddenFail") + "\n" : "") + `${who(s)} (${inputText(s)})`;
  const grid = document.createElement("div"); grid.className = "diff";
  const h1 = document.createElement("b"); h1.textContent = T("expected");
  const h2 = document.createElement("b"); h2.textContent = T("got");
  grid.append(h1, h2, col(exp, got, "dexp"), col(out === "" ? [] : got, exp, "dgot"));
  m.append(head, grid);
}
function toast(text, bad = false) { const t = $("toast"); t.textContent = text; t.classList.toggle("bad", bad); t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.display = "none"; }, 1800); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 팔레트 (휴대폰) ----------
for (const [label, text] of [["if", "if "], ["elif", "elif "], ["else", "else:"], ["for", "for "], ["in", " in "], ["while", "while "], ["range()", "range()"], ["def", "def "], ["return", "return "], ["int()", "int()"], ["print()", "print()"], ["len()", "len()"], [":", ":"], ["==", " == "], ["\"\"", "\"\""], ["[ ]", "[]"], ["( )", "()"], ["⇥", "    "], ["⇤", "DEDENT"], ["⏎", "NEWLINE"]]) {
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
function spotRect(id) { const s = BUILDING_SPOTS[id]; return { x: offX + s.x * scale, y: offY + s.y * scale }; }
addEventListener("resize", fitCanvas);
cv.addEventListener("click", (e) => {
  if (!day || busy) return;
  const r = cv.getBoundingClientRect();
  const id = hitTest((e.clientX - r.left) / scale, (e.clientY - r.top) / scale - extraTop);
  const b = day.buildings.find((x) => x.def.id === id);
  if (b) { openBuilding(b); tutorialEvent("opened"); }
  else if (id) toast(T("notToday"));
});
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
function frame(t) { drawTown(g, t, townState(), reduce, extraTop); requestAnimationFrame(frame); }

// ---------- 튜토리얼 ----------
const TUT = ["tut1", "tut2", "tut3", "tut4", "tut5", "tut6"];
const TUT_TARGET = ["townBox", "editor", "scen", "runBtn", "hintBtn", "bList"];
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
  box.querySelector('[data-a="next"]').onclick = () => { if (i === 0 && day && !current) openBuilding(day.buildings[0]); tutorial(i + 1); };
  box.querySelector('[data-a="skip"]').onclick = () => tutorial(TUT.length);
  tutEls = [hole, box];
}
function tutorialClose() { if (tutEls) tutEls.forEach((e) => e.remove()); tutEls = null; }
function tutorialEvent(ev) { if (ev === "opened" && tutStep === 0) tutorial(1); }
$("helpBtn").onclick = () => { if (day) { if (!current) openBuilding(day.buildings[0]); tutorial(0); } };
$("helpBtn").setAttribute("aria-label", T("help"));

// ---------- 게임 API (검증 도구용) ----------
window.__GA__ = {
  state: () => day && { seed: day.seed, level: day.level, adaptive: day.adaptive, time: day.time, end: day.end, runs: day.runs, ended: day.ended,
    buildings: day.buildings.map((b) => ({ id: b.def.id, ti: b.ti, done: isDone(b), code: task(b) ? task(b).code : null,
      tasks: b.tasks.map((t) => ({ type: t.type, mcs: t.mcs, bugs: (t.bugs || []).map((x) => x.id), req: t.req ? t.req.id : null, solved: !!t.solved })) })) },
  open: (id) => { const b = day && day.buildings.find((x) => x.def.id === id); if (b) openBuilding(b); return !!b; },
  setCode: (code) => { const t = task(current); if (t && !t.solved) { t.code = code; editor.set(code); } },
  run: () => $("runBtn").click(),
  next: () => $("nextBtn").click(),
  ready: () => runner.ready,
  busy: () => busy,
  content: () => CONTENT,
  ambient: (id) => { const b = day && day.buildings.find((x) => x.def.id === id); return b ? b.ambient : null; },
  // 브라우저 판정 비교용: 콘텐츠 검사 도구와 같은 입력으로 실행만 한다
  exec: (code, scenarios) => runner.run(code, scenarios, []),
};

// ---------- 시작 ----------
(async function boot() {
  [CONTENT, MC] = await Promise.all([
    fetch(new URL("../content/buildings.json", import.meta.url)).then((r) => r.json()),
    fetch(new URL("../content/misconceptions.json", import.meta.url)).then((r) => r.json()),
  ]);
  renderTitle(); fitCanvas(); requestAnimationFrame(frame);
  $("engineNote").textContent = T("engineLoading");
  updateButtons();
  runner.onReady = () => { $("engineNote").textContent = T("engineReady"); updateButtons(); };
  runner.onError = (e) => { $("engineNote").textContent = T("engineFail") + " " + e; };
  runner.start();
  updateHud();
})();
