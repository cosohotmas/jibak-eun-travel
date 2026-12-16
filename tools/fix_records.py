#!/usr/bin/env python3
"""
data/regulationEvidence.json 의 항공 액체류·지하철 배터리 레코드를 정리합니다.
(이미 JSON 안에 있는 문장을 옮기기만 하며, 새 원문을 만들어 넣지 않습니다.)

사용법
  python3 fix_records.py --json data/regulationEvidence.json

하는 일
  1) flight-liquid-container-ml 의 quote 가 국제선 한정 문장(Q1)이면,
     그 문장을 새 규칙 레코드 flight-liquid-scope-intl 로 옮기고,
     container-ml 의 quote 는 100㎖·1ℓ 기준 문장(Q2, flight-liquid-bag-l 의 quote)으로 교체
  2) subway-battery-effective-date 레코드를 추가 (quote 는 비워 둠 -> 부칙 문장을 직접 붙여넣기)
  3) 모든 status 는 건드리지 않음
이미 정리돼 있으면 아무것도 바꾸지 않습니다(여러 번 실행해도 안전).
"""
import argparse
import json
from pathlib import Path


def find(records, rid):
    return next((r for r in records if r["id"] == rid), None)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    a = ap.parse_args()
    path = Path(a.json)
    records = json.loads(path.read_text(encoding="utf-8"))
    changes = []

    cont = find(records, "flight-liquid-container-ml")
    bag = find(records, "flight-liquid-bag-l")
    if cont and bag:
        q1_is_scope = "100" not in cont["quote"] and "국제선" in cont["quote"]
        if q1_is_scope and find(records, "flight-liquid-scope-intl") is None:
            scope = dict(
                id="flight-liquid-scope-intl", mode="flight", value=None, unit=None,
                operator=None,
                scope="국제선·환승에 한해 액체류 반입 통제 (국내선 적용 제외)",
                article="", sourceType=cont["sourceType"],
                capturedFrom="국토부 정책Q&A Q1", quote=cont["quote"], url=cont["url"],
                checkedAt=cont["checkedAt"], status="unverified",
                note="적용 범위 규칙 레코드. 국내선도 인화성·독성·폭발성 물질은 금지",
            )
            records.insert(records.index(cont), scope)
            cont["quote"] = bag["quote"]
            cont["capturedFrom"] = "국토부 정책Q&A Q2"
            changes.append("flight-liquid-scope-intl 추가, container-ml quote 를 Q2 문장으로 교체")
        elif q1_is_scope:
            cont["quote"] = bag["quote"]
            cont["capturedFrom"] = "국토부 정책Q&A Q2"
            changes.append("container-ml quote 를 Q2 문장으로 교체")
        if bag.get("capturedFrom") != "국토부 정책Q&A Q2":
            bag["capturedFrom"] = "국토부 정책Q&A Q2"
            changes.append("bag-l capturedFrom 갱신")

    base = find(records, "subway-battery-wh")
    if base and find(records, "subway-battery-effective-date") is None:
        records.insert(records.index(base) + 1, dict(
            id="subway-battery-effective-date", mode="subway", value=None, unit=None,
            operator=None, scope="서울 지하철 1~8호선 제35조 제1항 제7호 시행일(2026-07-01)",
            article="부칙", sourceType="약관",
            capturedFrom="서울교통공사 여객운송약관(1~8호선) 부칙 (개정 2026-03-07)",
            quote="", url=base["url"], checkedAt=base["checkedAt"], status="unverified",
            note="부칙의 시행일 문장을 같은 페이지에서 직접 복사해 quote 에 넣을 것",
        ))
        changes.append("subway-battery-effective-date 추가 (quote 비어 있음)")

    if changes:
        path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\n".join(f"- {c}" for c in changes) or "변경 없음 (이미 정리됨)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
