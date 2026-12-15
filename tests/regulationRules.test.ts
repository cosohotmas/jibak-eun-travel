import assert from 'node:assert/strict';
import {
  evaluateBusCarryOn,
  evaluateBusTrunk,
  evaluateRailCarryOn,
  evaluateSubwayCarryOn,
  evaluateBatteryWh,
  evaluateCartBatteryLimit,
  evaluateItemAgainstModes,
} from '../src/lib/regulationRules.js';
import { computeStrictestConstraints } from '../server/knowledgeGraph.js';
import { computeStrictestTransitRule } from '../src/lib/localRagEngine.js';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// 1. Bus carry-on OR logic: 세 변 합 115cm 이하 OR 10kg 미만
runTest('버스 차내: 115cm · 12kg → 통과 (115cm 이하 충족)', () => {
  const res = evaluateBusCarryOn({ weightKg: 12, sumCm: 115 });
  assert.equal(res.status, 'pass');
});

runTest('버스 차내: 116cm · 9.9kg → 통과 (10kg 미만 충족)', () => {
  const res = evaluateBusCarryOn({ weightKg: 9.9, sumCm: 116 });
  assert.equal(res.status, 'pass');
});

runTest('버스 차내: 116cm · 10kg → 초과 (둘 다 미충족)', () => {
  const res = evaluateBusCarryOn({ weightKg: 10, sumCm: 116 });
  assert.equal(res.status, 'exceeds');
});

// 2. Bus trunk OR logic: 세 변 합 160cm 이하 OR 30kg 미만
runTest('버스 하부 트렁크: 160cm · 35kg → 통과 (160cm 이하 충족)', () => {
  const res = evaluateBusTrunk({ weightKg: 35, sumCm: 160 });
  assert.equal(res.status, 'pass');
});

runTest('버스 하부 트렁크: 161cm · 29.9kg → 통과 (30kg 미만 충족)', () => {
  const res = evaluateBusTrunk({ weightKg: 29.9, sumCm: 161 });
  assert.equal(res.status, 'pass');
});

runTest('버스 하부 트렁크: 161cm · 30kg → 초과 (둘 다 미충족)', () => {
  const res = evaluateBusTrunk({ weightKg: 30, sumCm: 161 });
  assert.equal(res.status, 'exceeds');
});

// 3. Subway: >= 158cm OR > 32kg, battery > 160Wh
runTest('지하철: 세 변 합 158cm → 제한(exceeds)', () => {
  const res = evaluateSubwayCarryOn({ weightKg: 10, sumCm: 158 });
  assert.equal(res.status, 'exceeds');
});

runTest('지하철: 중량 32kg (합 157cm) → 통과(pass)', () => {
  const res = evaluateSubwayCarryOn({ weightKg: 32, sumCm: 157 });
  assert.equal(res.status, 'pass');
});

runTest('지하철: 배터리 160Wh → 통과(pass)', () => {
  const res = evaluateSubwayCarryOn({ weightKg: 1, sumCm: 30, batteryWh: 160 });
  assert.equal(res.status, 'pass');
});

runTest('지하철: 배터리 161Wh → 제한(exceeds, 제35조 제1항 제7호)', () => {
  const res = evaluateSubwayCarryOn({ weightKg: 1, sumCm: 30, batteryWh: 161 });
  assert.equal(res.status, 'exceeds');
  assert.match(res.note, /160Wh/);
});

// 4. Rail: general >32kg or >158cm, unknown line note
runTest('철도(노선 미지정): 32kg · 158cm → 통과 + 동해선·대경선 안내', () => {
  const res = evaluateRailCarryOn({ weightKg: 32, sumCm: 158 });
  assert.equal(res.status, 'pass');
  assert.match(res.note, /동해선·대경선은 25kg·150cm/);
});

runTest('철도(노선 미지정): 33kg · 100cm → 초과 + 동해선·대경선 안내', () => {
  const res = evaluateRailCarryOn({ weightKg: 33, sumCm: 100 });
  assert.equal(res.status, 'exceeds');
  assert.match(res.note, /동해선·대경선은 25kg·150cm/);
});

runTest('철도(노선 미지정): 10kg · 159cm → 초과', () => {
  const res = evaluateRailCarryOn({ weightKg: 10, sumCm: 159 });
  assert.equal(res.status, 'exceeds');
});

// 5. Battery: <=100 pass, 101~160 caution ("항공사 승인 필요(주의)"), >160 exceeds
runTest('배터리: 100Wh → 통과', () => {
  const res = evaluateBatteryWh(100);
  assert.equal(res.status, 'pass');
});

runTest('배터리: 101Wh → 항공사 승인 필요(주의)', () => {
  const res = evaluateBatteryWh(101);
  assert.equal(res.status, 'caution');
  assert.match(res.note, /항공사 승인 필요\(주의\)/);
});

runTest('배터리: 160Wh → 항공사 승인 필요(주의)', () => {
  const res = evaluateBatteryWh(160);
  assert.equal(res.status, 'caution');
  assert.match(res.note, /항공사 승인 필요\(주의\)/);
});

runTest('배터리: 161Wh → 반입 불가(exceeds)', () => {
  const res = evaluateBatteryWh(161);
  assert.equal(res.status, 'exceeds');
  assert.match(res.note, /반입 불가/);
});

// 6. Cart battery count limit (1인 최대 2개 on flight)
runTest('장바구니 보조배터리: 항공 모드 3개 → 제한 초과 경고', () => {
  const res = evaluateCartBatteryLimit([{ batteryWh: 37, qty: 3 }], ['flight']);
  assert.equal(res.overLimit, true);
  assert.equal(res.count, 3);
});

// 7. Carrier-specific reference (flight / ship) → "참고, 항공사 확인" / "참고, 운송사 확인"
runTest('항공·연안여객선: 참고값 표시 및 확정 한도 null 검증', () => {
  const flightRes = evaluateItemAgainstModes({
    modes: ['flight'],
    weightKg: 5,
    sumCm: 100,
    flightScope: 'domestic',
  });
  assert.equal(flightRes.badgeLabel, '참고, 항공사 확인');

  const flightServerC = computeStrictestConstraints(['flight']);
  const flightClientC = computeStrictestTransitRule(['flight']);
  assert.equal(flightServerC.maxWeightKg, null);
  assert.equal(flightServerC.maxSumCm, null);
  assert.equal(flightClientC.maxWeightKg, null);
  assert.equal(flightClientC.maxSumCm, null);
  assert.match(flightServerC.headlineSummary, /항공사 확인/);
  assert.match(flightClientC.headlineSummary, /항공사 확인/);

  const shipRes = evaluateItemAgainstModes({
    modes: ['ship'],
    weightKg: 5,
    sumCm: 100,
  });
  assert.equal(shipRes.badgeLabel, '참고, 운송사 확인');
});

// 8. Combined mode: 철도 + 지하철 → 원문 대조 확인필요 반영 확인
runTest('철도 + 지하철 동시 선택 → 서버/클라이언트 규정 일치', () => {
  const serverC = computeStrictestConstraints(['train', 'subway']);
  const clientC = computeStrictestTransitRule(['train', 'subway']);
  assert.equal(serverC.maxWeightKg, clientC.maxWeightKg);
  assert.equal(serverC.maxSumCm, clientC.maxSumCm);
  assert.equal(serverC.hasUnverifiedMode, clientC.hasUnverifiedMode);
});

// 9. Flight liquid unknown scope → ask domestic/international
runTest('항공 액체(국내/국제 미지정): 단정 금지 및 질문 반환', () => {
  const res = evaluateItemAgainstModes({
    modes: ['flight'],
    weightKg: 0.3,
    sumCm: 30,
    liquidMl: 150,
    flightScope: 'unknown',
  });
  assert.equal(res.badgeLabel, '확인필요');
  assert.match(res.note, /국내선\/국제선/);
});

console.log('\nALL BOUNDARY TESTS PASSED');
