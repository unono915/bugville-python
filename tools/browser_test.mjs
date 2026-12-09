// 브라우저 검사: 진짜 Pyodide로 게임을 돌려 본다.
// 실행: node tools/browser_test.mjs   (playwright가 없으면 PLAYWRIGHT=<playwright/index.js 경로>)
// 서버 없이 Playwright가 프로젝트 파일을 http://bugville.test/ 로 대신 내어 준다.
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// PLAYWRIGHT: playwright 모듈 파일 경로(선택). 없으면 설치된 playwright 패키지를 쓴다.
const pw = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");
const chromium = pw.chromium || pw.default.chromium;
const ORIGIN = "http://bugville.test/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".py": "text/plain", ".png": "image/png" };
const SHOTS = join(ROOT, "production", "evidence");
await mkdir(SHOTS, { recursive: true });

let browser;
try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: "msedge" }); }
let failures = 0;
const check = (ok, msg) => { console.log((ok ? "PASS " : "FAIL ") + msg); if (!ok) failures++; };

async function newPage(opts = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.route(ORIGIN + "**", async (route) => {
    let p = new URL(route.request().url()).pathname;
    if (p.endsWith("/")) p += "index.html";
    try { route.fulfill({ body: await readFile(join(ROOT, decodeURIComponent(p))), contentType: TYPES[extname(p)] || "application/octet-stream" }); }
    catch { route.fulfill({ status: 404, body: "not found" }); }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return { page, ctx, errors };
}
const waitReady = (page) => page.waitForFunction(() => window.__GA__ && window.__GA__.ready(), null, { timeout: 120000 });
const waitIdle = (page) => page.waitForFunction(() => !window.__GA__.busy(), null, { timeout: 60000 });

// 1) 판정 일치: 콘텐츠 검사 도구(CPython)와 브라우저(Pyodide)가 같은 판정을 내리는가
{
  const { page, ctx, errors } = await newPage();
  await page.goto(ORIGIN + "index.html");
  await waitReady(page);
  const verdicts = JSON.parse(await readFile(join(ROOT, "tools", "verdicts.json"), "utf8"));
  const mism = await page.evaluate(async (verdicts) => {
    const C = window.__GA__.content();
    const bad = [];
    for (const v of verdicts) {
      const b = C.buildings.find((x) => x.id === v.b);
      const sc = v.req ? b.requests.find((r) => r.id === v.req).scenarios : b.scenarios;
      const res = await window.__GA__.exec(v.code, sc);
      const ok = res.results.map((r) => r.ok);
      if (JSON.stringify(ok) !== JSON.stringify(v.ok)) bad.push(`${v.b}/${v.kind}/${v.id}: py=${JSON.stringify(v.ok)} web=${JSON.stringify(ok)} ${JSON.stringify(res.results.find((r, i) => r.ok !== v.ok[i]))}`);
    }
    return bad;
  }, verdicts);
  check(mism.length === 0, `판정 일치 ${verdicts.length}건` + (mism.length ? "\n  " + mism.slice(0, 8).join("\n  ") : ""));
  check(errors.length === 0, "콘솔 오류 없음 " + errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// 2) 한 판 플레이: 9챕터·보통 — 오답 수정은 실패, 정답은 통과, 의뢰까지 끝내면 결과 화면
async function playDay(level, seed, viewport, shotName) {
  const { page, ctx, errors } = await newPage({ viewport });
  await page.addInitScript(() => localStorage.setItem("bugville-save", JSON.stringify({ tutorialDone: true, lastChapters: [1, 2, 3, 4, 5, 6, 7, 8, 9] })));
  await page.goto(ORIGIN + "index.html");
  await waitReady(page);
  await page.fill("#seed", seed);
  await page.click(`#levelOpts .opt:nth-child(${["easy", "normal", "hard"].indexOf(level) + 1})`);
  await page.click("#startBtn");
  const st = await page.evaluate(() => window.__GA__.state());
  check(st.buildings.length === 3 && st.adaptive === false, `${level}: 건물 3곳, 시드 직접 입력 시 가중치 끔`);
  if (shotName) { await page.waitForTimeout(1500); await page.screenshot({ path: join(SHOTS, shotName + "-town.png") }); }
  const C = await page.evaluate(() => window.__GA__.content());
  for (const sb of st.buildings) {
    const def = C.buildings.find((x) => x.id === sb.id);
    await page.click(`#bList .bitem[data-id="${sb.id}"]`);
    for (let k = 0; k < sb.tasks.length; k++) {
      const t = sb.tasks[k];
      if (t.type === "fix") {
        const bug = def.bugs.find((x) => x.id === t.bugs[0]);
        if (t.bugs.length === 1 && bug.wrongFixes && bug.wrongFixes.length) {
          await page.evaluate((c) => window.__GA__.setCode(c), bug.wrongFixes[0].code);
          await page.click("#runBtn"); await waitIdle(page);
          const s2 = await page.evaluate(() => window.__GA__.state());
          check(!s2.buildings.find((x) => x.id === sb.id).tasks[k].solved, `${level} ${sb.id}/${bug.id}: 오답 수정은 실패`);
        }
        await page.evaluate((c) => window.__GA__.setCode(c), def.code);
      } else {
        const req = def.requests.find((r) => r.id === t.req);
        await page.evaluate((c) => window.__GA__.setCode(c), req.solution);
      }
      await page.click("#runBtn"); await waitIdle(page);
      const s3 = await page.evaluate(() => window.__GA__.state());
      check(s3.buildings.find((x) => x.id === sb.id).tasks[k].solved, `${level} ${sb.id} 일감 ${k + 1}(${t.type}) 해결`);
      if (shotName && k === 0 && sb === st.buildings[0]) await page.screenshot({ path: join(SHOTS, shotName + "-fixed.png") });
      if (k < sb.tasks.length - 1) await page.click("#nextBtn");
    }
  }
  await page.waitForSelector("#resultScreen.on", { timeout: 10000 });
  const notes = await page.locator("#rNotes .note").count();
  const code = await page.textContent("#rCode");
  check(notes > 0 && /^BV-\d{4}-/.test(code), `${level}: 결과 화면 수리 노트 ${notes}장, 완료 코드 ${code}`);
  if (shotName) await page.screenshot({ path: join(SHOTS, shotName + "-result.png") });
  await page.goto(ORIGIN + "teacher.html");
  await page.fill("#inp", ["토리, BV-0000-1000000-XXXX", code].join(String.fromCharCode(10)));
  await page.click("#go");
  const cells = await page.locator("#out td:nth-child(2)").allTextContents();
  check(cells.length === 2 && cells[0].includes("✗") && cells[1].includes("✓"), `${level}: 선생님 화면이 진짜 코드는 ✓, 엉터리는 ✗`);
  check(errors.length === 0, `${level}: 콘솔 오류 없음 ` + errors.slice(0, 3).join(" | "));
  await ctx.close();
  return st;
}
const a = await playDay("normal", "4242", { width: 1280, height: 800 }, "v2-desktop");
const b = await playDay("normal", "4242", { width: 1280, height: 800 });
check(JSON.stringify(a.buildings.map((x) => x.tasks)) === JSON.stringify(b.buildings.map((x) => x.tasks)), "같은 시드 → 같은 일감");
await playDay("hard", "1357", { width: 390, height: 844 }, "v2-phone");
await playDay("easy", "2468", { width: 1280, height: 800 });

// 3) 숨은 주민: 실행 전에는 ??? 로 가려진다
{
  const { page, ctx } = await newPage();
  await page.addInitScript(() => localStorage.setItem("bugville-save", JSON.stringify({ tutorialDone: true, lastChapters: [3] })));
  await page.goto(ORIGIN + "index.html"); await waitReady(page);
  await page.click("#startBtn");
  await page.click("#bList .bitem");
  const hidden = await page.locator(".row.hidden-v .want").allTextContents();
  check(hidden.length > 0 && hidden.every((x) => x === "???"), "숨은 주민의 기대 결과가 실행 전에는 가려짐");
  await page.screenshot({ path: join(SHOTS, "v2-lamp-open.png") });
  await ctx.close();
}

await browser.close();
console.log(failures ? `\n${failures}건 실패` : "\n모두 통과");
process.exit(failures ? 1 : 0);
