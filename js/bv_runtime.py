# 버그빌 공용 파이썬 실행 규칙 — 게임(Pyodide 워커)과 콘텐츠 검사기(CPython)가 같은 파일을 쓴다.
# 규칙
#  - builtins는 아래 허용 목록만 쓴다 (import, open 등은 없음).
#  - input()은 시나리오 값을 차례로 돌려준다. 실제 파이썬과 달리 프롬프트 글자는 출력하지 않는다.
#  - 시나리오의 vars(리스트·딕셔너리 등)는 코드 실행 전에 같은 이름의 변수로 넣어 준다.
#  - 학생 코드 줄 실행이 LINE_LIMIT을 넘으면 "끝나지 않는 반복"으로 멈춘다.
#  - 표준 출력의 끝 공백·줄바꿈만 지우고 비교한다.
import sys, io, json, copy, traceback
import builtins as _b

FILENAME = "<마을 코드>"
LINE_LIMIT = 50000
_SAFE_NAMES = ["abs", "all", "any", "bool", "dict", "divmod", "enumerate", "filter", "float", "int", "isinstance", "len",
               "list", "map", "max", "min", "pow", "print", "range", "reversed", "round", "set", "sorted", "str", "sum",
               "tuple", "type", "zip", "chr", "ord", "Exception", "ValueError", "TypeError", "KeyError", "IndexError",
               "ZeroDivisionError", "NameError", "EOFError", "True", "False", "None"]
_SAFE = {n: getattr(_b, n) for n in _SAFE_NAMES if hasattr(_b, n)}


class _TooLong(BaseException):
    pass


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

    def t(ko, eng):
        return eng if en else ko

    if isinstance(e, UnboundLocalError):
        return t("함수 안에서 값을 정하기 전에 그 변수를 먼저 썼어요. 함수 안의 변수는 함수 밖의 변수와 따로예요: ",
                 "A variable was used inside a function before it got a value there: ") + m
    if isinstance(e, NameError):
        return t("아직 만들지 않은 이름을 썼어요 (함수 안에서만 쓰는 변수일 수도 있어요): ",
                 "Unknown name (maybe it only exists inside a function): ") + m
    if isinstance(e, ZeroDivisionError):
        return t("0으로 나눌 수 없어요.", "You can't divide by 0.")
    if isinstance(e, RecursionError):
        return t("함수가 자기 자신을 끝없이 부르고 있어요.", "A function keeps calling itself forever.")
    if isinstance(e, (TypeError, AttributeError)) and "NoneType" in m:
        return t("값이 None이에요. return이 빠진 함수의 결과이거나, append처럼 None을 돌려주는 메서드의 결과를 저장했을 수 있어요. (",
                 "The value is None — maybe a function without return, or the result of a method like append that returns None. (") + m + ")"
    if isinstance(e, TypeError) and ("concatenate" in m or ("unsupported operand" in m and "str" in m)):
        return t("글자(문자열)와 숫자는 바로 이어 붙이거나 계산할 수 없어요. int()나 str()로 바꿔 보세요. (",
                 "Text and numbers can't be combined directly. Convert with int() or str(). (") + m + ")"
    if isinstance(e, TypeError) and "'<'" in m or isinstance(e, TypeError) and "'>" in m:
        return t("서로 비교할 수 없는 값끼리 비교했어요 (예: 글자와 숫자). (", "These values can't be compared (e.g. text and a number). (") + m + ")"
    if isinstance(e, ValueError) and "invalid literal for int()" in m:
        return t("int()는 정수 모양의 글자만 정수로 바꿀 수 있어요. 소수점이 있으면 float()를 써요. (",
                 "int() only converts whole-number text. Use float() for decimals. (") + m + ")"
    if isinstance(e, ValueError) and "could not convert string to float" in m:
        return t("float()는 숫자 모양의 글자만 바꿀 수 있어요. input()으로 읽는 순서를 확인해 보세요. (",
                 "float() only converts number text. Check the order you read input(). (") + m + ")"
    if isinstance(e, EOFError):
        return t("input()을 주민이 준 값보다 많이 불렀어요.", "input() was called more times than values given.")
    if isinstance(e, IndexError):
        return t("리스트에 그 번호의 칸이 없어요. 번호는 0부터 세요.", "That list index doesn't exist. Indexes start at 0.")
    if isinstance(e, KeyError):
        return t("딕셔너리에 그 키가 없어요. get()이나 in으로 먼저 확인해 보세요: ", "That key isn't in the dictionary. Check with get() or in: ") + m
    if isinstance(e, AttributeError):
        return t("그 값에는 그런 기능(메서드)이 없어요: ", "That value has no such method: ") + m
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


def run_one(code, inputs_json, en=False, vars_json="{}"):
    feed = list(json.loads(inputs_json))

    def _input(prompt=None):
        if not feed:
            raise EOFError("EOF when reading a line")
        return feed.pop(0)

    bi = dict(_SAFE)
    bi["input"] = _input
    g = {"__builtins__": bi, "__name__": "__main__"}
    g.update(copy.deepcopy(json.loads(vars_json or "{}")))
    try:
        c = compile(code, FILENAME, "exec")
    except SyntaxError as e:
        msg = e.msg or ""
        txt = next(((eng if en else ko) for k, ko, eng in _SYNTAX if k in msg), msg)
        return json.dumps({"out": "", "error": txt, "line": e.lineno or 0, "kind": "syntax"}, ensure_ascii=False)
    out = io.StringIO()
    old = sys.stdout
    sys.stdout = out
    _st["n"] = 0
    old_trace = sys.gettrace()
    sys.settrace(_tracer)
    try:
        exec(c, g)
        res = {"out": out.getvalue()}
    except _TooLong:
        res = {"out": out.getvalue()[:2000], "line": _st["line"], "kind": "loop",
               "error": "Your code runs forever. Check for a loop that never ends." if en else "코드가 끝나지 않아요. 멈추지 않는 반복이 있는지 확인해 보세요."}
    except Exception as e:
        res = {"out": out.getvalue()[:2000], "error": _friendly(e, en), "line": _err_line(e), "kind": type(e).__name__}
    finally:
        sys.settrace(old_trace)
        sys.stdout = old
    res["out"] = res["out"].rstrip()
    if len(res["out"]) > 20000:
        res["out"] = res["out"][:20000]
    return json.dumps(res, ensure_ascii=False)
