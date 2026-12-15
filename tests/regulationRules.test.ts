import assert from 'node:assert/strict';
import {
  evaluateBusCarryOn,
  evaluateSubwayCarryOn,
  evaluateBatteryWh,
  evaluateCartBatteryLimit,
  evaluateItemAgainstModes,
  parseDimensionsVolumeCm3,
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

// 1. Bus OR logic: 10kg 이하 OR 4만㎤ 미만
runTest('버스: 12kg · 30,000㎤ → 통과 (OR 조건 충족)', () => {
  const res = evaluateBusCarryOn({ weightKg: 12, volumeCm3: 30000 });
  assert.equal(res.status, 'pass');
});

runTest('버스: 12kg · 50,000㎤ → 초과 (둘 다 미충족)', () => {
  const res = evaluateBusCarryOn({ weightKg: 12, volumeCm3: 50000 });
  assert.equal(res.status, 'exceeds');
});

runTest('버스: 상품 치수 파싱 (40×25×30 = 30,000㎤)', () => {
  assert.equal(parseDimensionsVolumeCm3('40×25×30'), 30000);
  const res = evaluateItemAgainstModes({
    modes: ['bus'],
    weightKg: 12,
    sumCm: 95,
    dimensionsCm: '40×25×30',
  });
  assert.equal(res.status, 'pass');
  assert.equal(res.badgeLabel, '규정적합');
});

// 2. Subway: >= 158cm OR > 32kg
runTest('지하철: 세 변 합 158cm → 제한(exceeds)', () => {
  const res = evaluateSubwayCarryOn({ weightKg: 10, sumCm: 158 });
  assert.equal(res.status, 'exceeds');
});

runTest('지하철: 중량 32kg (합 157cm) → 통과(pass)', () => {
  const res = evaluateSubwayCarryOn({ weightKg: 32, sumCm: 157 });
  assert.equal(res.status, 'pass');
});

// 3. Battery: <=100 pass, 101~160 caution ("항공사 승인 필요(주의)"), >160 exceeds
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

// 4. Cart battery count limit (1인 최대 2개 on flight)
runTest('장바구니 보조배터리: 항공 모드 3개 → 제한 초과 경고', () => {
  const res = evaluateCartBatteryLimit([{ batteryWh: 37, qty: 3 }], ['flight']);
  assert.equal(res.overLimit, true);
  assert.equal(res.count, 3);
});

// 5. Combined mode: 철도 + 지하철 → 확인필요 (null 기준 존재 시 통과 표시 금지)
runTest('철도 + 지하철 동시 선택 → 확인필요 (통과 아님)', () => {
  const res = evaluateItemAgainstModes({
    modes: ['train', 'subway'],
    weightKg: 5,
    sumCm: 100,
  });
  assert.equal(res.badgeLabel, '확인필요');
  assert.notEqual(res.badgeLabel, '규정적합');

  const serverC = computeStrictestConstraints(['train', 'subway']);
  const clientC = computeStrictestTransitRule(['train', 'subway']);
  assert.equal(serverC.maxWeightKg, null);
  assert.equal(serverC.maxSumCm, null);
  assert.equal(clientC.maxWeightKg, null);
  assert.equal(clientC.maxSumCm, null);
  assert.equal(serverC.hasUnverifiedMode, true);
  assert.equal(clientC.hasUnverifiedMode, true);
});

// 6. Carrier-specific reference (flight / ship) → "참고, 항공사 확인" / "참고, 운송사 확인"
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

// 7. Flight liquid unknown scope → ask domestic/international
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
