#!/usr/bin/env python3
"""
data/regulationEvidence.json 정리 (이미 JSON 안에 있는 문장을 옮기기만 하며, 새 원문을 만들지 않습니다.)

사용법
  python3 split_records.py --json data/regulationEvidence.json

하는 일
  1) 선박: ship-carryon-example 의 quote 로 값 레코드 2건 생성
       ship-carryon-weight-kg (15, kg, 이하) / ship-carryon-sum-cm (150, cm, 이내)
       (원본 ship-carryon-example 은 value 없이 그대로 둠, 삭제하려면 직접 지우세요)
  2) 도보: 원문에 있는 "체중의 10%"와 자체 계산값 6kg 을 분리
       walk-backpack-body-ratio (10, %, 이하, quote 있음)
       walk-backpack-self       (6, kg, 자체 계산, quote 없음, derived=true)
  3) 정책뉴스 버스 quote 문맥 통일
       트렁크 두 레코드: '하부 트렁크의 경우…' 문장을 공유
       차내 두 레코드: 두 조각을 ', ' 로 이어 한 줄로 통일
  모든 status 는 건드리지 않습니다. 여러 번 실행해도 안전합니다.
"""
import argparse
import json
from pathlib import Path


def find(records, rid):
    return next((r for r in records if r["id"] == rid), None)


def insert_after(records, base_id, rec):
    base = find(records, base_id)
    records.insert(records.index(base) + 1, rec)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    a = ap.parse_args()
    path = Path(a.json)
    records = json.loads(path.read_text(encoding="utf-8"))
    log = []

    # 1) 선박
    ship = find(records, "ship-carryon-example")
    if ship and ship.get("quote"):
        common = dict(
            mode="ship", article="휴대품 정의 7호 1)", sourceType="약관",
            capturedFrom="예시 선사 운송약관(2022) 휴대품 정의 7호 1)",
            quote=ship["quote"], url=ship["url"], checkedAt=ship["checkedAt"],
            status="unverified",
        )
        if find(records, "ship-carryon-weight-kg") is None:
            insert_after(records, "ship-carryon-example", dict(
                id="ship-carryon-weight-kg", value=15, unit="kg", operator="이하",
                scope="연안여객선 휴대품 1개당 중량 (예시 선사 약관, 이용 선사별 확인필요)", **common))
            log.append("ship-carryon-weight-kg 추가")
        if find(records, "ship-carryon-sum-cm") is None:
            insert_after(records, "ship-carryon-weight-kg", dict(
                id="ship-carryon-sum-cm", value=150, unit="cm", operator="이내",
                scope="연안여객선 휴대품 가로·세로·높이 합 (예시 선사 약관, 이용 선사별 확인필요)", **common))
            log.append("ship-carryon-sum-cm 추가")
        if "분리" not in (ship.get("note") or ""):
            ship["note"] = "값은 ship-carryon-weight-kg / ship-carryon-sum-cm 로 분리됨. 선사별 확인필요"
            log.append("ship-carryon-example note 갱신")

    # 2) 도보
    walk = find(records, "walk-backpack-self")
    if walk and find(records, "walk-backpack-body-ratio") is None and walk.get("quote"):
        ratio = dict(
            id="walk-backpack-body-ratio", mode="walk", value=10, unit="%", operator="이하",
            scope="배낭 무게 / 체중 (등산 일반 권고, 비법정)", article="",
            sourceType="정책안내", capturedFrom=walk["capturedFrom"], quote=walk["quote"],
            url=walk["url"], checkedAt=walk["checkedAt"], status="unverified",
            note="원문 근거는 '체중의 10% 이하' 입니다",
        )
        walk["quote"] = ""
        walk["scope"] = "자체 설정값 (체중 60kg 가정 × 10% 계산, 비법정) — 원문에 6kg 없음"
        walk["sourceType"] = "자체 설정"
        walk["derived"] = True
        walk["derivedFrom"] = "walk-backpack-body-ratio"
        walk["note"] = "원문에 없는 계산값. 검증 대상이 아니므로 verified 로 바꾸지 말 것"
        records.insert(records.index(walk), ratio)
        log.append("walk-backpack-body-ratio 추가, walk-backpack-self 를 자체 계산값으로 정리")

    # 3) 정책뉴스 버스 문맥 통일
    t_sum, t_wt = find(records, "bus-trunk-sum-cm"), find(records, "bus-trunk-weight-kg")
    if t_sum and t_wt and "하부 트렁크" in t_wt.get("quote", "") and t_sum["quote"] != t_wt["quote"]:
        t_sum["quote"] = t_wt["quote"]
        log.append("bus-trunk-sum-cm quote 를 트렁크 문장으로 통일")
    c_sum, c_wt = find(records, "bus-carryon-sum-cm"), find(records, "bus-carryon-weight-kg")
    if c_sum and c_wt and c_sum["quote"] and c_wt["quote"] and c_sum["quote"] != c_wt["quote"]:
        if len(c_sum["quote"]) < 40 and len(c_wt["quote"]) < 40:
            joined = f'{c_sum["quote"]}, {c_wt["quote"]}'
            c_sum["quote"] = c_wt["quote"] = joined
            log.append("bus-carryon-* quote 를 차내 한 줄로 통일")

    if log:
        path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\n".join(f"- {l}" for l in log) or "변경 없음 (이미 정리됨)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
