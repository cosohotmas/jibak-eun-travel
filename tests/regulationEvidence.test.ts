import assert from 'node:assert/strict';
import {
  REGULATION_EVIDENCE_RECORDS,
  normalizeQuoteText,
  checkRecordAgainstQuote,
  isEvidenceStale,
  verifyAndSanitizeAnswerNumbers,
  type RegulationEvidenceRecord,
} from '../src/lib/regulationEvidence.js';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

runTest('data/regulationEvidence.json: 모든 레코드 quote는 빈 문자열이고 status는 unverified', () => {
  assert.ok(REGULATION_EVIDENCE_RECORDS.length > 0, '레코드가 비어 있습니다.');
  for (const r of REGULATION_EVIDENCE_RECORDS) {
    assert.equal(r.quote, '', `${r.id}의 quote가 비어 있지 않습니다.`);
    assert.equal(r.status, 'unverified', `${r.id}의 status가 unverified가 아닙니다.`);
  }
});

runTest('정규화: 전각 단위(㎝, ㎏, ㎖), 쉼표, "4만" 표기 정규화', () => {
  assert.equal(normalizeQuoteText('158㎝, 32㎏, 100㎖'), '158cm, 32kg, 100ml');
  assert.equal(normalizeQuoteText('1,000ml 이하'), '1000ml 이하');
  assert.equal(normalizeQuoteText('4만㎤ 미만'), '40000cm3 미만');
});

runTest('어미 포함 operator 대조 (이하이거나, 이상인, 초과하는, 미만인, 이내인)', () => {
  const base: RegulationEvidenceRecord = {
    id: 'test-rec',
    mode: 'bus',
    value: 115,
    unit: 'cm',
    operator: '이하',
    scope: '차내',
    article: '',
    sourceType: '정책안내',
    capturedFrom: '테스트',
    quote: '세 변의 합이 115㎝ 이하이거나 10㎏ 미만인 경우',
    url: 'https://example.com',
    checkedAt: '2026-12-15',
    status: 'verified',
  };
  assert.equal(checkRecordAgainstQuote(base).ok, true);

  const subway: RegulationEvidenceRecord = {
    ...base,
    id: 'test-subway',
    mode: 'subway',
    value: 158,
    unit: 'cm',
    operator: '이상',
    quote: '세 변의 합이 158cm 이상인 휴대품',
  };
  assert.equal(checkRecordAgainstQuote(subway).ok, true);

  const exceed: RegulationEvidenceRecord = {
    ...base,
    id: 'test-exceed',
    mode: 'subway',
    value: 32,
    unit: 'kg',
    operator: '초과',
    quote: '중량 32㎏ 초과하는 물품',
  };
  assert.equal(checkRecordAgainstQuote(exceed).ok, true);

  const within: RegulationEvidenceRecord = {
    ...base,
    id: 'test-within',
    mode: 'flight',
    value: 100,
    unit: 'ml',
    operator: '이내',
    quote: '용기당 100㎖ 이내인 액체류',
  };
  assert.equal(checkRecordAgainstQuote(within).ok, true);
});

runTest('verified 레코드 quote 불일치 시 실패 반환', () => {
  const mismatch: RegulationEvidenceRecord = {
    id: 'test-mismatch',
    mode: 'bus',
    value: 115,
    unit: 'cm',
    operator: '이하',
    scope: '차내',
    article: '',
    sourceType: '정책안내',
    capturedFrom: '테스트',
    quote: '세 변의 합이 120cm 이하인 경우',
    url: 'https://example.com',
    checkedAt: '2026-12-15',
    status: 'verified',
  };
  assert.equal(checkRecordAgainstQuote(mismatch).ok, false);
});

runTest('isEvidenceStale: 90일은 false, 91일은 true', () => {
  const now = new Date('2026-12-15T00:00:00Z');
  assert.equal(isEvidenceStale('2026-09-16', now, 90), false); // 90 days
  assert.equal(isEvidenceStale('2026-09-15', now, 90), true);  // 91 days
});

runTest('verifyAndSanitizeAnswerNumbers: verified 레코드가 0건이면 단정 차단', () => {
  const res = verifyAndSanitizeAnswerNumbers('기내 액체는 100ml 이하만 가능합니다.', ['flight']);
  assert.equal(res.blockedNoVerifiedEvidence, true);
  assert.match(res.sanitized, /확인필요|미검증/);
});

console.log('\nALL EVIDENCE TESTS PASSED');
