"""콘텐츠 검사: 기준 코드는 모든 시나리오를 통과하고, 버그 코드는 하나 이상 실패해야 한다.
판정 방식은 게임 워커(js/py-worker.js)와 같다: input()은 시나리오 값을 차례로 돌려주고(프롬프트는 출력하지 않음),
표준 출력의 앞뒤 공백을 지운 값을 expect와 비교한다."""
import io, json, sys, contextlib, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

def run(code, inputs):
    feed = list(inputs)
    def _input(prompt=None):
        if not feed:
            raise EOFError("EOF when reading a line")
        return feed.pop(0)
    out = io.StringIO()
    g = {"__name__": "__main__", "input": _input}
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(code, "<code>", "exec"), g)
        return out.getvalue().strip(), None
    except Exception as e:
        return out.getvalue().strip(), type(e).__name__

def passes(code, scen):
    got, err = run(code, scen["input"])
    return err is None and got == scen["expect"]

def main():
    sys.stdout.reconfigure(encoding="utf-8")
    data = json.loads((ROOT / "content" / "buildings.json").read_text(encoding="utf-8"))
    bad = 0
    for b in data["buildings"]:
        for s in b["scenarios"]:
            if not passes(b["code"], s):
                print(f"FAIL {b['id']}: 기준 코드가 시나리오 {s['label']['ko']}를 통과하지 못함"); bad += 1
        lines = b["code"].split("\n")
        for bug in b["bugs"]:
            if b["code"].count(bug["find"]) != 1:
                print(f"FAIL {b['id']}/{bug['id']}: find 문자열이 정확히 한 번 나와야 함"); bad += 1; continue
            mutated = b["code"].replace(bug["find"], bug["replace"])
            for ln in bug["lines"]:
                if not (1 <= ln <= len(lines)) or lines[ln-1] == mutated.split("\n")[ln-1] and len(bug["lines"]) == 1:
                    print(f"FAIL {b['id']}/{bug['id']}: 힌트 줄 {ln}이 바뀐 줄이 아님"); bad += 1
            fails = [s["label"]["ko"] for s in b["scenarios"] if not passes(mutated, s)]
            if not fails:
                print(f"FAIL {b['id']}/{bug['id']}: 버그 코드가 모든 시나리오를 통과함"); bad += 1
            else:
                print(f"ok   {b['id']}/{bug['id']}: 실패 시나리오 {fails}")
    print("결과:", "통과" if bad == 0 else f"{bad}건 실패")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
