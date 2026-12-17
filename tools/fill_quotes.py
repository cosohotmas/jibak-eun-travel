#!/usr/bin/env python3
"""
약관 PDF에서 원문 문장을 그대로 추출해 data/regulationEvidence.json 의 quote 를 채웁니다.

사용법
  pip install pdfplumber
  python3 fill_quotes.py \
      --json data/regulationEvidence.json \
      --kobus-pdf 고속버스_운송약관.pdf \
      --korail-pdf 여객운송_약관_및_부속_약관_전문.pdf \
      [--checked-at 2026-12-15] [--promote]

동작
  - 대상 레코드가 JSON에 없으면 만들고, 있으면 quote / capturedFrom / checkedAt 만 갱신합니다.
  - 수치와 조건 표현(이하/미만/이내)이 quote 안에서 맞는지 검사해 결과를 출력합니다.
  - status 는 기본적으로 바꾸지 않습니다(unverified 유지).
    PDF 원문과 눈으로 대조한 뒤에만 --promote 로 검사를 통과한 레코드를 verified 로 바꾸세요.
"""
import argparse
import json
import re
import sys
from pathlib import Path

import pdfplumber

KOBUS_URL = "https://www.kobus.co.kr/cmn/HspdBusStplAgrm.do"
KORAIL_URL = (
    "https://info.korail.com/crosseditor_u/binary/files/000001/"
    "%EC%97%AC%EA%B0%9D%EC%9A%B4%EC%86%A1%20%EC%95%BD%EA%B4%80%20%EB%B0%8F%20"
    "%EB%B6%80%EC%86%8D%20%EC%95%BD%EA%B4%80%20%EC%A0%84%EB%AC%B8.pdf"
)


def _join_lines(text: str) -> str:
    """공백 글리프가 없는 PDF용: 줄바꿈 위치의 공백 여부를 추정해 이어 붙입니다.
    다음 줄의 첫 어절이 한 글자(조사 등)면 단어 중간에서 끊긴 것으로 보고 붙이고,
    그 외에는 공백을 넣습니다. (추정이므로 결과를 PDF와 눈으로 확인하세요.)"""
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    out = lines[0] if lines else ""
    for nxt in lines[1:]:
        first = nxt.split(" ", 1)[0]
        out += nxt if len(first) == 1 else " " + nxt
    return out


def pdf_text(path: str) -> str:
    """페이지별 텍스트를 읽습니다.

    2단 편집 PDF는 기본 추출 시 좌우 열의 문장이 한 줄에서 섞일 수 있으므로,
    페이지 중앙을 기준으로 양쪽에 충분한 글자가 있으면 좌측 열과 우측 열을
    각각 읽은 뒤 합칩니다. 단일 열 페이지는 기존 추출 방식을 유지합니다.
    """
    parts = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            midpoint = page.width / 2
            left_chars = [c for c in page.chars if c["x0"] < midpoint]
            right_chars = [c for c in page.chars if c["x0"] >= midpoint]

            # 좌우 열이 모두 실제 본문을 갖는 경우에만 2단 보정을 적용합니다.
            is_two_column = len(left_chars) > 80 and len(right_chars) > 80
            page_parts = []
            crops = (
                (page.crop((0, 0, midpoint, page.height)),
                 page.crop((midpoint, 0, page.width, page.height)))
                if is_two_column
                else (page,)
            )
            for crop in crops:
                n_space = sum(1 for c in crop.chars if c["text"] == " ")
                if n_space > 0:
                    page_parts.append(crop.extract_text() or "")
                else:
                    page_parts.append(_join_lines(crop.extract_text(x_tolerance=1.5) or ""))
            parts.append("\n".join(page_parts))
    text = "".join(parts) if len(parts) == 1 else " ".join(parts)
    return re.sub(r"[ \u00a0]{2,}", " ", text)


def between(text: str, start_pat: str, end_pat: str, include_end: bool = False) -> str:
    m = re.search(start_pat, text)
    if not m:
        raise SystemExit(f"시작 문구를 찾지 못했습니다: {start_pat}")
    rest = text[m.start():]
    e = re.search(end_pat, rest[len(m.group(0)):])
    if not e:
        raise SystemExit(f"끝 문구를 찾지 못했습니다: {end_pat}")
    end = len(m.group(0)) + (e.end() if include_end else e.start())
    return rest[:end].strip()


def extract_all(kobus_pdf: str, korail_pdf: str) -> dict:
    kobus = pdf_text(kobus_pdf)
    head = re.search(r"제20조\s*\(허용중량", kobus)
    if not head:
        raise SystemExit("고속버스 약관에서 제20조(허용중량…) 제목을 찾지 못했습니다.")
    k20 = kobus[head.start():]
    k20 = k20[: re.search(r"제21조\s*\(", k20).start()]
    p1 = re.search(r"①(.*?)(?=②)", k20, re.S).group(1).strip()
    p2 = re.search(r"②(.*)$", k20, re.S).group(1).strip()

    korail = pdf_text(korail_pdf)
    h22 = re.search(r"제22조\s*\(휴대품\)", korail)
    if not h22:
        raise SystemExit("코레일 약관에서 제22조(휴대품) 제목을 찾지 못했습니다.")
    k22 = korail[h22.start():]
    first = re.search(r"①(.*?게시합니다\.)", k22, re.S).group(1).strip()

    return {
        "kobus_carryon": "① " + p1,
        "kobus_trunk": "② " + p2,
        "korail_count": "① " + first,
    }


def norm(s: str) -> str:
    s = s.replace("킬로그램", "kg").replace("㎏", "kg").replace("㎖", "ml").replace("ℓ", "L").replace("리터", "L")
    s = s.replace("세제곱센티미터", "cm3").replace("㎤", "cm3").replace("㎝", "cm")
    s = re.sub(r"(\d+)\s*만", lambda m: str(int(m.group(1)) * 10000), s)
    s = s.replace(",", "")
    return re.sub(r"\s+", "", s)


def check(rec: dict) -> list:
    """수치+단위가 경계 있게 존재하고, 바로 뒤 조건 표현이 operator 와 맞는지 검사."""
    problems = []
    q = norm(rec["quote"])
    if not q:
        return ["quote 비어 있음"]
    unit = {"count": "개", "cm3": "cm3"}.get(rec["unit"], rec["unit"])
    value = str(rec["value"])
    pat = rf"(?<!\d){re.escape(value)}{re.escape(unit)}(?!\d)"
    # 개수는 "두 개/한 개/1개" 표기가 섞여 수치 대신 단어를 허용
    words = {"count": {"1": "한개", "2": "두개"}}
    found = re.search(pat, q) or (
        rec["unit"] in words and words[rec["unit"]].get(value, "~") in q
    )
    if not found:
        problems.append(f"수치 {rec['value']}{rec['unit']} 를 quote 에서 찾지 못함")
        return problems
    op = rec.get("operator")
    if op:
        m = re.search(pat, q)
        tail = q[m.end(): m.end() + 12] if m else q
        head = q[max(0, m.start() - 4): m.start()] if m else ""
        syn = {"이하": ("이하", "최대"), "초과": ("초과", "넘고", "넘는")}.get(op, (op,))
        if rec["unit"] == "count" and not m:
            tail = q
        if not any((w in tail) or (w in head) for w in syn):
            problems.append(f"수치 뒤 조건 표현이 operator '{op}' 와 다름")
    return problems


TARGETS = [
    dict(id="bus-express-carryon-weight-kg", mode="bus", value=10, unit="kg", operator="이하",
         scope="고속버스 차내 (4만㎤ 미만과 OR 조건)", article="제20조 제1항", src="kobus_carryon",
         captured="고속버스 운송약관(시행 2025-05-01) 제20조 ①", url=KOBUS_URL),
    dict(id="bus-express-carryon-volume-cm3", mode="bus", value=40000, unit="cm3", operator="미만",
         scope="고속버스 차내 (10kg 이하와 OR 조건)", article="제20조 제1항", src="kobus_carryon",
         captured="고속버스 운송약관(시행 2025-05-01) 제20조 ①", url=KOBUS_URL),
    dict(id="bus-express-trunk-count", mode="bus", value=1, unit="count", operator=None,
         scope="고속버스 적재 휴대화물 (1인당 1개, 정확히 1개로 표기됨)", article="제20조 제2항", src="kobus_trunk",
         captured="고속버스 운송약관(시행 2025-05-01) 제20조 ②", url=KOBUS_URL),
    dict(id="bus-express-trunk-weight-kg", mode="bus", value=30, unit="kg", operator="미만",
         scope="고속버스 적재 휴대화물 (4만㎤ 미만과 OR 조건)", article="제20조 제2항", src="kobus_trunk",
         captured="고속버스 운송약관(시행 2025-05-01) 제20조 ②", url=KOBUS_URL),
    dict(id="bus-express-trunk-volume-cm3", mode="bus", value=40000, unit="cm3", operator="미만",
         scope="고속버스 적재 휴대화물 (30kg 미만과 OR 조건)", article="제20조 제2항", src="kobus_trunk",
         captured="고속버스 운송약관(시행 2025-05-01) 제20조 ②", url=KOBUS_URL),
    dict(id="rail-carryon-count", mode="train", value=2, unit="count", operator="이내",
         scope="코레일 휴대품 (좌석·통로를 차지하지 않는 물품)", article="제22조 제1항", src="korail_count",
         captured="코레일 여객운송약관(개정 2025-04-18) 제22조 ①", url=KORAIL_URL),
]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    ap.add_argument("--kobus-pdf", required=True)
    ap.add_argument("--korail-pdf", required=True)
    ap.add_argument("--checked-at", default="2026-12-15")
    ap.add_argument("--promote", action="store_true",
                    help="PDF 원문과 눈으로 대조한 뒤, 검사를 통과한 레코드만 verified 로 변경")
    a = ap.parse_args()

    quotes = extract_all(a.kobus_pdf, a.korail_pdf)
    path = Path(a.json)
    records = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
    by_id = {r["id"]: r for r in records}

    failed = 0
    for t in TARGETS:
        rec = by_id.get(t["id"])
        if rec is None:
            rec = dict(id=t["id"], mode=t["mode"], value=t["value"], unit=t["unit"],
                       operator=t["operator"], scope=t["scope"], article=t["article"],
                       sourceType="약관", capturedFrom="", quote="", url=t["url"],
                       checkedAt=a.checked_at, status="unverified")
            records.append(rec)
            by_id[t["id"]] = rec
        rec["quote"] = quotes[t["src"]]
        rec["operator"] = t["operator"]
        rec["article"] = t["article"]
        rec["capturedFrom"] = t["captured"]
        rec["checkedAt"] = a.checked_at
        problems = check(rec)
        if problems:
            failed += 1
            print(f"[실패] {rec['id']}: {'; '.join(problems)}")
        else:
            print(f"[통과] {rec['id']} (quote {len(rec['quote'])}자)")
            if a.promote:
                rec["status"] = "verified"

    path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\n저장: {path}  (실패 {failed}건)")
    print("※ 추출한 quote 를 PDF 원문과 눈으로 대조한 뒤에만 --promote 를 사용하세요.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
