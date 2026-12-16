#!/usr/bin/env python3
"""
이전에 quote 를 채워 둔 JSON(old)에서, 현재 JSON(new)의 '빈 quote' 레코드로 quote 를 옮깁니다.
(id 가 같은 레코드만, 이미 채워진 quote 는 덮어쓰지 않습니다. 새 문장을 만들지 않습니다.)

사용법
  python3 merge_quotes.py --old old_regulationEvidence.json --new data/regulationEvidence.json
"""
import argparse
import json
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--old", required=True, help="quote 가 채워진 예전 JSON")
    ap.add_argument("--new", required=True, help="갱신할 JSON (data/regulationEvidence.json)")
    a = ap.parse_args()

    old = {r["id"]: r for r in json.loads(Path(a.old).read_text(encoding="utf-8"))}
    path = Path(a.new)
    new = json.loads(path.read_text(encoding="utf-8"))

    filled, skipped = [], []
    for r in new:
        if r.get("quote"):
            continue
        src = old.get(r["id"])
        if src and src.get("quote"):
            r["quote"] = src["quote"]
            filled.append(r["id"])
        else:
            skipped.append(r["id"])

    path.write_text(json.dumps(new, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"채움 {len(filled)}건:")
    for i in filled:
        print("  +", i)
    print(f"\n여전히 비어 있음 {len(skipped)}건:")
    for i in skipped:
        print("  -", i)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
