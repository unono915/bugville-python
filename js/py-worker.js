// 학생 코드를 Pyodide(CPython)로 실행하는 모듈 워커.
// 규칙: input()은 시나리오 값을 차례로 돌려주고 프롬프트는 출력하지 않는다.
// print는 진짜 print를 쓰고 표준 출력을 모아 돌려준다. 줄 실행 횟수가 상한을 넘으면 멈춘다.
const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
let py = null;

const RUNTIME = String.raw`
import sys, io, json, traceback
import builtins as _b

FILENAME = "<마을 코드>"
LINE_LIMIT = 100000
_SAFE_NAMES = ["abs","all","any","bool","dict","divmod","enumerate","filter","float","int","isinstance","len","list","map",
  "max","min","pow","print","range","reversed","round","set","sorted","str","sum","tuple","type","zip","chr","ord",
  "Exception","ValueError","TypeError","KeyError","IndexError","ZeroDivisionError","NameError","EOFError","True","False","None"]
_SAFE = {n: getattr(_b, n) for n in _SAFE_NAMES if hasattr(_b, n)}

class _TooLong(BaseException): pass

_SYNTAX = [
  ("expected an indented block", "다음 줄은 안쪽으로 들여 써야 해요 (스페이스 4칸).", "Indent the next line (4 spaces)."),
  ("unexpected indent", "이 줄은 들여 쓸 필요가 없어요. 앞의 빈칸을 지워 보세요.", "This line should not be indented."),
  ("unindent does not match", "들여쓰기 칸 수가 위 줄들과 맞지 않아요.", "Indentation doesn't match the lines above."),
  ("expected ':'", "줄 끝에 콜론(:)이 빠졌어요.", "A colon (:) is missing at the end of the line."),
  ("was never closed", "여는 괄호가 닫히지 않았어요.", "A bracket was never closed."),
  ("unmatched", "닫는 괄호가 하나 더 있어요.", "There is an extra closing bracket."),
  ("unterminated string", "따옴표가 닫히지 않았어요.", "A quote was never closed."),
  ("invalid character", "파이썬에서 쓸 수 없는 글자가 있어요 (한글 따옴표 등).", "There is a character Python can't read."),
  ("Maybe you meant '==' or ':='", "비교할 때는 = 가 아니라 == 를 써요.", "Use == to compare, not =."),
  ("cannot assign to", "= 왼쪽에는 변수 이름만 올 수 있어요. 비교라면 == 를 써요.", "Only a name can go left of =. Use == to compare."),
  ("invalid syntax", "파이썬 문법에 맞지 않아요. 철자·괄호·콜론(:)을 확인해 보세요.", "Invalid syntax. Check spelling, brackets and colons."),
]

def _friendly(e, en):
    m = str(e)
    def t(ko, eng): return eng if en else ko
    if isinstance(e, NameError): return t("아직 만들지 않은 이름을 썼어요: ", "Unknown name: ") + m
    if isinstance(e, ZeroDivisionError): return t("0으로 나눌 수 없어요.", "You can't divide by 0.")
    if isinstance(e, TypeError) and ("concatenate" in m or ("unsupported operand" in m and "str" in m)):
        return t("글자(문자열)와 숫자는 바로 계산할 수 없어요. int()나 str()로 바꿔 보세요.", "Text and numbers can't be combined directly. Convert with int() or str().")
    if isinstance(e, ValueError) and "invalid literal for int()" in m:
        return t("int()는 숫자로 된 글자만 정수로 바꿀 수 있어요.", "int() only converts digit text.")
    if isinstance(e, EOFError): return t("input()을 주민이 준 값보다 많이 불렀어요.", "input() was called more times than values given.")
    if isinstance(e, IndexError): return t("리스트에 그 번호의 칸이 없어요. 번호는 0부터 세요.", "That list index doesn't exist. Indexes start at 0.")
    if isinstance(e, KeyError): return t("딕셔너리에 그 키가 없어요: ", "That key isn't in the dictionary: ") + m
    return type(e).__name__ + ": " + m

def _err_line(e):
    for fr in reversed(traceback.extract_tb(e.__traceback__)):
        if fr.filename == FILENAME:
            return fr.lineno
    return 0

_st = {"n": 0, "line": 0}
def _tracer(frame, event, arg):
    if frame.f_code.co_filename != FILENAME:
        return None
    def local(fr, ev, a):
        if ev == "line":
            _st["n"] += 1
            _st["line"] = fr.f_lineno
            if _st["n"] > LINE_LIMIT:
                raise _TooLong()
        return local
    return local

def run_one(code, inputs_json, en):
    feed = json.loads(inputs_json)
    def _input(prompt=None):
        if not feed:
            raise EOFError("EOF when reading a line")
        return feed.pop(0)
    bi = dict(_SAFE); bi["input"] = _input
    g = {"__builtins__": bi, "__name__": "__main__"}
    try:
        c = compile(code, FILENAME, "exec")
    except SyntaxError as e:
        msg = e.msg or ""
        txt = next(((eng if en else ko) for k, ko, eng in _SYNTAX if k in msg), msg)
        return json.dumps({"out": "", "error": txt, "line": e.lineno or 0, "kind": "syntax"})
    out = io.StringIO(); old = sys.stdout; sys.stdout = out
    _st["n"] = 0
    sys.settrace(_tracer)
    try:
        exec(c, g)
        return json.dumps({"out": out.getvalue()})
    except _TooLong:
        return json.dumps({"out": out.getvalue()[:2000], "error": ("Your code runs forever. Check for a loop that never ends." if en else "코드가 끝나지 않아요. 멈추지 않는 반복이 있는지 확인해 보세요."), "line": _st["line"], "kind": "loop"})
    except Exception as e:
        return json.dumps({"out": out.getvalue()[:2000], "error": _friendly(e, en), "line": _err_line(e), "kind": type(e).__name__})
    finally:
        sys.settrace(None); sys.stdout = old
`;

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "init") {
    try {
      const mod = await import(PYODIDE_URL + "pyodide.mjs");
      py = await mod.loadPyodide({ indexURL: PYODIDE_URL });
      py.runPython(RUNTIME);
      postMessage({ type: "ready", version: py.version });
    } catch (err) {
      postMessage({ type: "initError", error: String(err) });
    }
    return;
  }
  if (m.type === "run") {
    const runOne = py.globals.get("run_one");
    const results = m.scenarios.map((s) => {
      const r = JSON.parse(runOne(m.code, JSON.stringify(s.input), !!m.en));
      const out = (r.out || "").trim();
      return { ...r, out, ok: !r.error && out === s.expect };
    });
    const ambient = (m.ambient || []).map((inp) => {
      const r = JSON.parse(runOne(m.code, JSON.stringify(inp), !!m.en));
      return r.error ? null : (r.out || "").trim();
    });
    runOne.destroy();
    postMessage({ type: "result", id: m.id, results, ambient });
  }
};
