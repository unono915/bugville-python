"""콘텐츠 품질 검사 — 게임과 같은 실행 규칙(js/bv_runtime.py)으로 돌린다.

관문(gate)
 G1 기준 코드는 모든 주민 시나리오(숨은 주민 포함)를 통과한다.
 G2 건물마다 숨은 주민이 1명 이상, 보이는 주민의 기대 결과는 2가지 이상 서로 다르다.
 G3 버그 코드는 '보이는' 주민 시나리오 중 하나 이상에서 실패한다 (학생이 증상을 볼 수 있어야 함).
 G4 버그의 오개념(mc)이 오개념 지도에 있다. 지도의 모든 오개념은 어딘가에서 쓰인다.
 G5 오답 수정(wrongFixes)은 모두 시나리오 하나 이상에서 실패한다.
 G6 어려움 모드에서 함께 걸릴 수 있는 버그 두 개는 합쳐도 실패하고, 하나만 고친 상태도 실패한다.
 G7 의뢰: 시작 코드는 보이는 시나리오에서 실패, 모범 답안은 모두 통과, 흔한 미완성 답(partials)은 모두 실패.
 G8 마을 연출용 ambient 입력은 기준 코드에서 오류 없이 돈다.
 G9 꼼수 막기: 첫 주민의 기대 결과만 그대로 출력하는 코드는 실패한다.
"""
import json, pathlib, sys, importlib.util

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("bv_runtime", ROOT / "js" / "bv_runtime.py")
rt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rt)


VERDICTS = []  # 브라우저(Pyodide) 판정과 비교하기 위한 기록: tools/verdicts.json


def run(code, sc):
    r = json.loads(rt.run_one(code, json.dumps(sc.get("input", [])), False, json.dumps(sc.get("vars", {}), ensure_ascii=False)))
    return (not r.get("error")) and r["out"] == sc["expect"], r


def record(bid, kind, cid, code, scenarios):
    VERDICTS.append({"b": bid, "kind": kind, "id": cid, "code": code, "ok": [run(code, s)[0] for s in scenarios]})


def fails(code, scenarios, visible_only=False):
    return [s for s in scenarios if (not visible_only or not s.get("hidden")) and not run(code, s)[0]]


def pairs(code, bugs):
    """build_content.py와 같은 규칙: 첫 버그를 적용한 뒤 두 번째 버그의 find가 정확히 한 번 남아 있어야 함께 출제된다."""
    for a in bugs:
        ca = code.replace(a["find"], a["replace"])
        for b in bugs:
            if a is b or ca.count(b["find"]) != 1:
                continue
            yield a, b, ca.replace(b["find"], b["replace"])


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    data = json.loads((ROOT / "content" / "buildings.json").read_text(encoding="utf-8"))
    mcs = json.loads((ROOT / "content" / "misconceptions.json").read_text(encoding="utf-8"))
    bad = []
    used = set()
    stats = {"bugs": 0, "wrong": 0, "pairs": 0, "requests": 0, "partials": 0}

    def fail(msg):
        bad.append(msg); print("FAIL", msg)

    for b in data["buildings"]:
        bid, code, sc = b["id"], b["code"], b["scenarios"]
        for s in sc:
            ok, r = run(code, s)
            if not ok:
                fail(f"G1 {bid}: 기준 코드가 '{s['label']['ko']}' 실패 → {r}")
        if not any(s.get("hidden") for s in sc):
            fail(f"G2 {bid}: 숨은 주민이 없음")
        if len({s["expect"] for s in sc if not s.get("hidden")}) < 2:
            fail(f"G2 {bid}: 보이는 주민의 기대 결과가 모두 같음")
        for a in b.get("ambient", []):
            r = json.loads(rt.run_one(code, json.dumps(a.get("input", [])), False, json.dumps(a.get("vars", {}), ensure_ascii=False)))
            if r.get("error"):
                fail(f"G8 {bid}: ambient {a} 오류 {r['error']}")
        first = sc[0]["expect"]
        if not fails("print(" + json.dumps(first, ensure_ascii=False) + ")", sc):
            fail(f"G9 {bid}: 첫 주민 결과만 출력하는 꼼수가 통과함")
        for bug in b["bugs"]:
            stats["bugs"] += 1
            used.add(bug["mc"])
            if bug["mc"] not in mcs:
                fail(f"G4 {bid}/{bug['id']}: 오개념 '{bug['mc']}'이 지도에 없음")
            if code.count(bug["find"]) != 1:
                fail(f"G3 {bid}/{bug['id']}: find가 정확히 한 번이 아님"); continue
            mutated = code.replace(bug["find"], bug["replace"])
            vf = fails(mutated, sc, visible_only=True)
            if not vf:
                fail(f"G3 {bid}/{bug['id']}: 보이는 주민이 모두 통과 (증상이 안 보임)")
            for wf in bug.get("wrongFixes", []):
                stats["wrong"] += 1
                if not fails(wf["code"], sc):
                    fail(f"G5 {bid}/{bug['id']}: 오답 수정 '{wf['note']}'이 모든 시나리오를 통과함")
            if not bug.get("hints") or len(bug["hints"]) < 2:
                fail(f"{bid}/{bug['id']}: 힌트 2단계가 필요함")
            print(f"ok   {bid}/{bug['id']:<14} [{bug['mc']}] 보이는 실패 {len(vf)}명, 오답 수정 {len(bug.get('wrongFixes', []))}개 차단, 힌트 줄 {bug['lines']}")
        listed = {(p["a"], p["b"]): p["code"] for p in b.get("pairs", [])}
        derived = {(a["id"], c["id"]): both for a, c, both in pairs(code, b["bugs"])}
        if listed != derived:
            fail(f"G6 {bid}: buildings.json의 pairs 목록이 검사 규칙과 다름 (build_content.py를 다시 실행)")
        record(bid, "ref", "-", code, sc)
        for bug in b["bugs"]:
            record(bid, "bug", bug["id"], code.replace(bug["find"], bug["replace"]), sc)
            for k, wf in enumerate(bug.get("wrongFixes", [])):
                record(bid, "wrong", f"{bug['id']}#{k}", wf["code"], sc)
        for (ia, ic), both in derived.items():
            record(bid, "pair", f"{ia}+{ic}", both, sc)
        for a, c, both in pairs(code, b["bugs"]):
            stats["pairs"] += 1
            if not fails(both, sc, visible_only=True):
                fail(f"G6 {bid}: {a['id']}+{c['id']} 합친 버그가 보이는 주민을 모두 통과")
        for r in b.get("requests", []):
            stats["requests"] += 1
            used.add(r["mc"])
            if r["mc"] not in mcs:
                fail(f"G4 {bid}/{r['id']}: '{r['mc']}'이 지도에 없음")
            if not fails(r["starter"], r["scenarios"], visible_only=True):
                fail(f"G7 {bid}/{r['id']}: 시작 코드가 이미 통과함")
            sf = fails(r["solution"], r["scenarios"])
            if sf:
                fail(f"G7 {bid}/{r['id']}: 모범 답안이 {[s['label']['ko'] for s in sf]} 실패 → {run(r['solution'], sf[0])[1]}")
            if not any(s.get("hidden") for s in r["scenarios"]):
                fail(f"G2 {bid}/{r['id']}: 의뢰에 숨은 주민이 없음")
            for kind, c in (("starter", r["starter"]), ("solution", r["solution"])):
                VERDICTS.append({"b": bid, "req": r["id"], "kind": kind, "id": r["id"], "code": c, "ok": [run(c, s)[0] for s in r["scenarios"]]})
            for k, p in enumerate(r.get("partials", [])):
                VERDICTS.append({"b": bid, "req": r["id"], "kind": "partial", "id": f"{r['id']}#{k}", "code": p["code"], "ok": [run(p["code"], s)[0] for s in r["scenarios"]]})
            for p in r.get("partials", []):
                stats["partials"] += 1
                if not fails(p["code"], r["scenarios"]):
                    fail(f"G7 {bid}/{r['id']}: 미완성 답 '{p['note']}'이 통과함")
            print(f"ok   {bid}/의뢰 {r['id']:<10} [{r['mc']}] 미완성 답 {len(r.get('partials', []))}개 차단")
    for m in mcs:
        if m not in used:
            fail(f"G4 오개념 '{m}'을 쓰는 문제가 없음")
    print(f"\n버그 {stats['bugs']}개 · 오답 수정 {stats['wrong']}개 · 어려움 조합 {stats['pairs']}개 · 의뢰 {stats['requests']}개 · 미완성 답 {stats['partials']}개 검사")
    (ROOT / "tools" / "verdicts.json").write_text(json.dumps(VERDICTS, ensure_ascii=False), encoding="utf-8")
    print(f"판정 기록 {len(VERDICTS)}건 → tools/verdicts.json (브라우저 판정 비교용)")
    print("결과:", "통과" if not bad else f"{len(bad)}건 실패")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
