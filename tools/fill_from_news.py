#!/usr/bin/env python3
"""
국토부 정책뉴스(버스 수하물 규정) 본문 텍스트에서 해당 문장을 그대로 추출해
data/regulationEvidence.json 의 버스·철도·항공 quote 를 채웁니다.

준비
  정책뉴스 본문(korea.kr 기사)을 복사해 news.txt 로 저장하세요. (저장소에 올리지 마세요)

사용법
  # (A) 항공 기내 크기 레코드만 추가 (기존 버스·철도 quote 는 건드리지 않음)
  python3 fill_from_news.py --json data/regulationEvidence.json --only flight \
      --flight-line "기사에서 복사한 '일반석에 적용되는 수하물…' 줄"
  # 또는 기사 전체를 news.txt 로 저장했다면
  python3 fill_from_news.py --json data/regulationEvidence.json --only flight --news news.txt

  # (B) 버스·철도·항공 전부 (버스·철도 quote 가 전체 줄로 덮어써짐)
  python3 fill_from_news.py --json data/regulationEvidence.json --news news.txt

채우는 대상
  bus-carryon-sum-cm / bus-carryon-weight-kg / bus-trunk-sum-cm / bus-trunk-weight-kg
  rail-general-weight-kg / rail-general-sum-cm / rail-branch-weight-kg / rail-branch-sum-cm
  flight-cabin-size-sum-cm (없으면 참고용 레코드로 새로 만듦)
status 는 바꾸지 않습니다(unverified 유지).
"""
import argparse
import json
import re
import sys
from pathlib import Path

URL = "https://www.korea.kr/news/policyNewsView.do?newsId=148963991"


def extract(text: str) -> dict:
    t = text.replace("\r", "")
    out = {}

    m = re.search(r"△\s*고속[·ㆍ]시외버스\s*(.*?)(?=△\s*공항버스)", t, re.S)
    if not m:
        raise SystemExit("'△ 고속·시외버스' ~ '△ 공항버스' 구간을 찾지 못했습니다.")
    lines = [l.strip() for l in m.group(1).split("\n") if l.strip()]
    out["bus"] = " ".join(lines)

    m = re.search(r"※\s*(중량\s*32kg.*?불가능합니다\.)", t, re.S)
    if not m:
        raise SystemExit("철도 ※ 문단(중량 32kg … 불가능합니다.)을 찾지 못했습니다.")
    out["rail"] = " ".join(l.strip() for l in m.group(1).split("\n") if l.strip())

    m = re.search(r"-\s*(일반석에 적용되는 수하물.*?)(?:\n|$)", t)
    if not m:
        raise SystemExit("항공 기내 수하물 줄(일반석에 적용되는 수하물…)을 찾지 못했습니다.")
    out["flight"] = m.group(1).strip()
    return out


BUS = ["bus-carryon-sum-cm", "bus-carryon-weight-kg", "bus-trunk-sum-cm", "bus-trunk-weight-kg"]
RAIL = ["rail-general-weight-kg", "rail-general-sum-cm", "rail-branch-weight-kg", "rail-branch-sum-cm"]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    ap.add_argument("--news", help="정책뉴스 본문 텍스트 파일")
    ap.add_argument("--only", choices=["all", "flight"], default="all",
                    help="flight: 항공 기내 크기 레코드만 처리")
    ap.add_argument("--flight-line", help="기사에서 복사한 항공 기내 수하물 줄(한 줄)")
    ap.add_argument("--checked-at", default="2026-12-15")
    a = ap.parse_args()

    q = {}
    if a.flight_line:
        line = a.flight_line.strip().lstrip("-").strip()
        if "일반석에 적용되는 수하물" not in line:
            raise SystemExit("--flight-line 에 '일반석에 적용되는 수하물' 문구가 없습니다. 기사에서 해당 줄을 그대로 복사하세요.")
        q["flight"] = line
    if a.only == "all":
        if not a.news:
            raise SystemExit("--only all 에는 --news 가 필요합니다.")
        q.update(extract(Path(a.news).read_text(encoding="utf-8")))
    elif "flight" not in q:
        if not a.news:
            raise SystemExit("--flight-line 또는 --news 중 하나가 필요합니다.")
        q["flight"] = extract(Path(a.news).read_text(encoding="utf-8"))["flight"]
    path = Path(a.json)
    records = json.loads(path.read_text(encoding="utf-8"))
    by_id = {r["id"]: r for r in records}

    done = []
    for rid in (BUS if a.only == "all" else []):
        if rid in by_id:
            by_id[rid]["quote"] = q["bus"]
            by_id[rid]["capturedFrom"] = "국토부 정책뉴스 '버스 별 반입 기준' → 고속·시외버스"
            by_id[rid]["checkedAt"] = a.checked_at
            done.append(rid)
    for rid in (RAIL if a.only == "all" else []):
        if rid in by_id:
            by_id[rid]["quote"] = q["rail"]
            by_id[rid]["capturedFrom"] = "국토부 정책뉴스 '기차 내 반입 가능 수하물' ※ 문단"
            by_id[rid]["checkedAt"] = a.checked_at
            done.append(rid)

    fid = "flight-cabin-size-sum-cm"
    if fid not in by_id:
        records.append(dict(
            id=fid, mode="flight", value=115, unit="cm", operator="이하",
            scope="일반석 기내 휴대 수하물 (항공사·좌석등급별 상이, 참고용)", usage="reference",
            article="", sourceType="정책안내", capturedFrom="", quote="", url=URL,
            checkedAt=a.checked_at, status="unverified",
            note="55×40×20cm, 10~12kg은 범위라 value 없음. 한도로 판정에 쓰지 않음"))
        by_id[fid] = records[-1]
    by_id[fid]["quote"] = q["flight"]
    by_id[fid]["capturedFrom"] = "국토부 정책뉴스 '항공기 내 반입 가능 수하물' 첫 항목"
    by_id[fid]["checkedAt"] = a.checked_at
    done.append(fid)

    path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"채움 {len(done)}건:")
    for d in done:
        print("  +", d)
    print("※ 원문과 눈으로 대조한 뒤에만 verified 로 바꾸세요. 정책브리핑 문장은 수정하지 마세요.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
