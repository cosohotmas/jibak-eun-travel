#!/usr/bin/env python3
"""
quote 가 원문(PDF/텍스트) 안에 '그대로' 들어 있는 레코드만 골라 verified 로 올립니다.

사용법 (원문이 있는 그룹만 지정하면 됩니다)
  python3 promote_verified.py --json data/regulationEvidence.json \
      --kobus-pdf data/고속버스_운송약관.pdf \
      --korail-pdf data/여객운송_약관_및_부속_약관_전문.pdf \
      [--ship-pdf 선박약관.pdf] \
      [--news news.txt] [--seoul-txt seoul.txt] [--molit-txt molit.txt] \
      [--apply]

  --apply 없이 실행하면 '승격 가능/불가' 표만 출력합니다(파일 변경 없음).
  --apply 를 붙이면 '승격 가능' 레코드의 status 만 verified 로 바꿉니다.

기준 (모두 만족해야 승격 가능)
  1) quote 가 원문에 그대로 있음 (공백·따옴표 종류 차이는 무시)
  2) 수치+단위, 조건 표현(operator)이 quote 와 일치 (fill_quotes.check)
  3) derived(자체 계산) 레코드와 빈 quote 는 승격하지 않음
news.txt / seoul.txt 는 기사·약관 페이지 본문을 그대로 복사해 저장한 텍스트 파일입니다(저장소에 올리지 마세요).

파일 없이 클립보드로 바로 대조하는 방법 (Mac) — 기사 본문을 복사한 직후:
  pbpaste | python3 promote_verified.py --json data/regulationEvidence.json --news -
(한 번에 한 가지 원문만 '-' 로 줄 수 있습니다.)
"""
import argparse
import json
import re
import sys
from pathlib import Path

from fill_quotes import check, pdf_text

GROUPS = {
    "kobus": ["bus-express-carryon-weight-kg", "bus-express-carryon-volume-cm3",
              "bus-express-trunk-count", "bus-express-trunk-weight-kg",
              "bus-express-trunk-volume-cm3"],
    "korail": ["rail-carryon-count"],
    "ship": ["ship-carryon-example", "ship-carryon-weight-kg", "ship-carryon-sum-cm"],
    "news": ["bus-carryon-sum-cm", "bus-carryon-weight-kg", "bus-trunk-sum-cm",
             "bus-trunk-weight-kg", "rail-general-weight-kg", "rail-general-sum-cm",
             "rail-branch-weight-kg", "rail-branch-sum-cm", "flight-cabin-size-sum-cm"],
    "molit": ["flight-liquid-scope-intl", "flight-liquid-container-ml", "flight-liquid-bag-l"],
    "seoul": ["subway-sum-cm", "subway-weight-kg", "subway-battery-wh",
              "subway-battery-effective-date"],
}


def read_text(path: str) -> str:
    """'-' 를 주면 표준 입력(예: pbpaste | python3 ... --news -)에서 읽습니다."""
    if path == "-":
        return sys.stdin.read()
    return Path(path).read_text(encoding="utf-8")


def flat(s: str) -> str:
    s = re.sub(r"[\"'“”‘’「」『』]", "", s)
    return re.sub(r"\s+", "", s)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    ap.add_argument("--kobus-pdf")
    ap.add_argument("--korail-pdf")
    ap.add_argument("--ship-pdf")
    ap.add_argument("--news")
    ap.add_argument("--seoul-txt")
    ap.add_argument("--molit-txt", help="국토부 정책Q&A(액체류 반입 통제) 페이지 본문 텍스트")
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args()

    sources = {}
    if a.kobus_pdf:
        sources["kobus"] = flat(pdf_text(a.kobus_pdf))
    if a.korail_pdf:
        sources["korail"] = flat(pdf_text(a.korail_pdf))
    if a.ship_pdf:
        sources["ship"] = flat(pdf_text(a.ship_pdf))
    if a.news:
        sources["news"] = flat(read_text(a.news))
    if a.molit_txt:
        sources["molit"] = flat(read_text(a.molit_txt))
    if a.seoul_txt:
        sources["seoul"] = flat(read_text(a.seoul_txt))

    path = Path(a.json)
    records = json.loads(path.read_text(encoding="utf-8"))
    by_id = {r["id"]: r for r in records}
    ok_ids = []

    print(f"{'레코드':34s} 결과")
    for group, ids in GROUPS.items():
        if group not in sources:
            continue
        for rid in ids:
            r = by_id.get(rid)
            if r is None:
                print(f"{rid:34s} - 레코드 없음")
                continue
            if r.get("derived") or not r.get("quote"):
                print(f"{rid:34s} ✗ 승격 대상 아님(derived 또는 빈 quote)")
                continue
            reasons = []
            if flat(r["quote"]) not in sources[group]:
                reasons.append("quote 가 원문에 그대로 없음")
            if r.get("value") is not None:
                reasons += check(r)
            if reasons:
                print(f"{rid:34s} ✗ {'; '.join(reasons)}")
            else:
                tag = "(이미 verified)" if r["status"] == "verified" else ""
                print(f"{rid:34s} ✓ 승격 가능 {tag}")
                ok_ids.append(rid)

    if a.apply:
        for rid in ok_ids:
            by_id[rid]["status"] = "verified"
        path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"\nverified 로 변경: {len(ok_ids)}건")
    else:
        print(f"\n승격 가능 {len(ok_ids)}건 (파일은 바꾸지 않았습니다. --apply 로 적용)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
