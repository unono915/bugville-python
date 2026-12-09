// 학생 코드를 Pyodide(CPython)로 실행하는 모듈 워커.
// 실행 규칙은 js/bv_runtime.py 한 곳에 있다 (콘텐츠 검사 도구 tools/check_content.py도 같은 파일을 쓴다).
// input()은 시나리오 값을 차례로 돌려주고 프롬프트는 출력하지 않는다. 출력 끝의 공백은 런타임이 지운다.
const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
let py = null;
let runOne = null;

function exec(code, sc, en) {
  return JSON.parse(runOne(code, JSON.stringify(sc.input || []), !!en, JSON.stringify(sc.vars || {})));
}

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "init") {
    try {
      const [mod, src] = await Promise.all([
        import(PYODIDE_URL + "pyodide.mjs"),
        fetch(new URL("./bv_runtime.py", import.meta.url)).then((r) => { if (!r.ok) throw new Error("bv_runtime.py " + r.status); return r.text(); }),
      ]);
      py = await mod.loadPyodide({ indexURL: PYODIDE_URL });
      py.runPython(src);
      runOne = py.globals.get("run_one");
      postMessage({ type: "ready", version: py.version });
    } catch (err) {
      postMessage({ type: "initError", error: String(err) });
    }
    return;
  }
  if (m.type === "run") {
    const results = (m.scenarios || []).map((s) => {
      const r = exec(m.code, s, m.en);
      const out = r.out || "";
      return { ...r, out, ok: !r.error && out === s.expect };
    });
    const ambient = (m.ambient || []).map((a) => {
      const r = exec(m.code, a, m.en);
      return r.error ? null : r.out || "";
    });
    postMessage({ type: "result", id: m.id, results, ambient });
  }
};
