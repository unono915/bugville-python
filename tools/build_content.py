"""tools/content_data.py → content/buildings.json, content/misconceptions.json
- 버그의 힌트 줄(lines)은 기준 코드와 버그 코드를 비교해 자동으로 계산한다.
- 콘텐츠를 고친 뒤에는 이 스크립트를 실행하고 check_content.py로 검사한다."""
import difflib, json, pathlib, sys, importlib.util

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("content_data", ROOT / "tools" / "content_data.py")
cd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cd)


def changed_lines(before, after):
    """after 코드에서 before와 달라진(또는 사라진 자리의) 줄 번호(1부터)."""
    a, b = before.split("\n"), after.split("\n")
    out = set()
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b).get_opcodes():
        if tag == "equal":
            continue
        if j2 > j1:
            out.update(range(j1 + 1, j2 + 1))
        else:  # 삭제: 지워진 자리 바로 위 줄을 가리킨다
            out.add(max(1, j1))
    return sorted(out)


def apply_edit(base, edit):
    if "code" in edit:
        return edit["code"]
    if base.count(edit["find"]) != 1:
        raise SystemExit(f"find가 정확히 한 번 나와야 함: {edit['find']!r}")
    return base.replace(edit["find"], edit["replace"])


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    out = []
    for b in cd.BUILDINGS:
        b = json.loads(json.dumps(b, ensure_ascii=False))
        for bug in b["bugs"]:
            mutated = apply_edit(b["code"], bug)
            bug["lines"] = changed_lines(b["code"], mutated)
            for wf in bug.get("wrongFixes", []):
                wf["code"] = apply_edit(mutated, wf)
                wf.pop("find", None); wf.pop("replace", None)
        # 어려움 모드 조합: 첫 버그를 적용한 뒤 두 번째 버그의 find가 정확히 한 번 남는 경우만.
        # 게임은 이 목록에서만 고른다 (check_content.py G6이 같은 목록을 검사).
        b["pairs"] = []
        for x in b["bugs"]:
            cx = b["code"].replace(x["find"], x["replace"])
            for y in b["bugs"]:
                if x is y or cx.count(y["find"]) != 1:
                    continue
                both = cx.replace(y["find"], y["replace"])
                b["pairs"].append({"a": x["id"], "b": y["id"], "code": both, "lines": changed_lines(b["code"], both)})
        for r in b.get("requests", []):
            r["lines"] = changed_lines(r["starter"], r["solution"])
            for p in r.get("partials", []):
                base = r["solution"] if p.get("base") == "solution" else r["starter"]
                p["code"] = apply_edit(base, p)
                for k in ("find", "replace", "base"):
                    p.pop(k, None)
        out.append(b)
    (ROOT / "content" / "buildings.json").write_text(json.dumps({"version": 2, "buildings": out}, ensure_ascii=False, indent=1), encoding="utf-8")
    (ROOT / "content" / "misconceptions.json").write_text(json.dumps(cd.MISCONCEPTIONS, ensure_ascii=False, indent=1), encoding="utf-8")
    nb = sum(len(b["bugs"]) for b in out); nr = sum(len(b.get("requests", [])) for b in out)
    print(f"건물 {len(out)}개, 버그 {nb}개, 의뢰 {nr}개, 오개념 {len(cd.MISCONCEPTIONS)}개를 썼습니다.")


if __name__ == "__main__":
    main()
