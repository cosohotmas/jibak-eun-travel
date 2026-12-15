import {
  REGULATION_EVIDENCE_RECORDS,
  checkRecordAgainstQuote,
  isEvidenceStale,
} from '../src/lib/regulationEvidence.js';

let failed = 0;
let unverifiedCount = 0;
let staleCount = 0;

for (const rec of REGULATION_EVIDENCE_RECORDS) {
  if (isEvidenceStale(rec.checkedAt)) {
    staleCount += 1;
  }
  if (rec.status !== 'verified') {
    unverifiedCount += 1;
    continue;
  }
  const result = checkRecordAgainstQuote(rec);
  if (!result.ok) {
    console.error(`FAIL: ${result.reason}`);
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`\nRegulation evidence verification failed (${failed} error(s)).`);
  process.exit(1);
}

console.log(
  `Regulation evidence check passed: total=${REGULATION_EVIDENCE_RECORDS.length}, verified=${REGULATION_EVIDENCE_RECORDS.length - unverifiedCount}, unverified=${unverifiedCount}, stale=${staleCount}`
);
