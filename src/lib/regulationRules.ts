import type { CartItem, FlightScope, TransportModeId } from '../types/domain.js';

export const BUS_CARRY_ON_SUM_CM = 115;
export const BUS_CARRY_ON_WEIGHT_KG = 10;
export const BUS_TRUNK_SUM_CM = 160;
export const BUS_TRUNK_WEIGHT_KG = 30;
export const RAIL_GENERAL_MAX_WEIGHT_KG = 32;
export const RAIL_GENERAL_MAX_SUM_CM = 158;
export const RAIL_BRANCH_MAX_WEIGHT_KG = 25;
export const RAIL_BRANCH_MAX_SUM_CM = 150;
export const SUBWAY_LIMIT_SUM_CM = 158;
export const SUBWAY_MAX_WEIGHT_KG = 32;
export const SUBWAY_MAX_BATTERY_WH = 160;
export const FLIGHT_BATTERY_APPROVAL_THRESHOLD_WH = 100;
export const FLIGHT_BATTERY_MAX_WH = 160;
export const FLIGHT_BATTERY_MAX_COUNT = 2;
export const FLIGHT_INTL_LIQUID_ML = 100;

export function evaluateBusCarryOn(params: {
  weightKg: number;
  sumCm: number;
}): { status: 'pass' | 'exceeds'; note: string } {
  const { weightKg, sumCm } = params;
  if (sumCm <= BUS_CARRY_ON_SUM_CM || weightKg < BUS_CARRY_ON_WEIGHT_KG) {
    return {
      status: 'pass',
      note: `고속·시외버스 차내 기준 충족 (합 ${sumCm}cm · ${weightKg}kg / 기준: 115cm 이하 또는 10kg 미만)`,
    };
  }
  return {
    status: 'exceeds',
    note: `고속·시외버스 차내 기준 초과 (합 ${sumCm}cm > 115cm 및 ${weightKg}kg ≥ 10kg)`,
  };
}

export function evaluateBusTrunk(params: {
  weightKg: number;
  sumCm: number;
}): { status: 'pass' | 'exceeds'; note: string } {
  const { weightKg, sumCm } = params;
  if (sumCm <= BUS_TRUNK_SUM_CM || weightKg < BUS_TRUNK_WEIGHT_KG) {
    return {
      status: 'pass',
      note: `고속·시외버스 하부 트렁크 기준 충족 (합 ${sumCm}cm · ${weightKg}kg / 기준: 160cm 이하 또는 30kg 미만)`,
    };
  }
  return {
    status: 'exceeds',
    note: `고속·시외버스 하부 트렁크 기준 초과 (합 ${sumCm}cm > 160cm 및 ${weightKg}kg ≥ 30kg)`,
  };
}

export function evaluateRailCarryOn(params: {
  weightKg: number;
  sumCm: number;
  line?: 'general' | 'donghae_daegyeong' | 'unknown';
}): { status: 'pass' | 'exceeds'; note: string } {
  const { weightKg, sumCm, line = 'unknown' } = params;
  if (line === 'donghae_daegyeong') {
    if (weightKg > RAIL_BRANCH_MAX_WEIGHT_KG || sumCm > RAIL_BRANCH_MAX_SUM_CM) {
      return {
        status: 'exceeds',
        note: `동해선·대경선 휴대 불가 (${weightKg}kg · 합 ${sumCm}cm / 기준: 25kg·150cm 초과 제한 · 코레일 약관 원문 대조 확인필요)`,
      };
    }
    return {
      status: 'pass',
      note: `동해선·대경선 기준 이내 (${weightKg}kg · 합 ${sumCm}cm / 코레일 약관 원문 대조 확인필요)`,
    };
  }
  const branchNotice = line === 'unknown' ? ' · 동해선·대경선은 25kg·150cm' : '';
  if (weightKg > RAIL_GENERAL_MAX_WEIGHT_KG || sumCm > RAIL_GENERAL_MAX_SUM_CM) {
    return {
      status: 'exceeds',
      note: `철도 일반 휴대 불가 (${weightKg}kg · 합 ${sumCm}cm / 기준: 32kg·158cm 초과 제한${branchNotice} · 코레일 약관 원문 대조 확인필요)`,
    };
  }
  return {
    status: 'pass',
    note: `철도 일반 기준 이내 (${weightKg}kg · 합 ${sumCm}cm${branchNotice} · 코레일 약관 원문 대조 확인필요)`,
  };
}

export function evaluateSubwayCarryOn(params: {
  weightKg: number;
  sumCm: number;
  batteryWh?: number | null;
}): { status: 'pass' | 'exceeds'; note: string } {
  const reasons: string[] = [];
  if (params.sumCm >= SUBWAY_LIMIT_SUM_CM) {
    reasons.push(`세 변 합 ${params.sumCm}cm ≥ ${SUBWAY_LIMIT_SUM_CM}cm (제36조)`);
  }
  if (params.weightKg > SUBWAY_MAX_WEIGHT_KG) {
    reasons.push(`중량 ${params.weightKg}kg > ${SUBWAY_MAX_WEIGHT_KG}kg (제36조)`);
  }
  if (
    params.batteryWh !== null &&
    params.batteryWh !== undefined &&
    params.batteryWh > SUBWAY_MAX_BATTERY_WH
  ) {
    reasons.push(`배터리 ${params.batteryWh}Wh > ${SUBWAY_MAX_BATTERY_WH}Wh (제35조 제1항 제7호, 2026-07-01 적용)`);
  }
  if (reasons.length > 0) {
    return {
      status: 'exceeds',
      note: `서울 지하철 1~8호선 제한 (${reasons.join(', ')})`,
    };
  }
  return {
    status: 'pass',
    note: `서울 지하철 1~8호선 기준 이내 (${params.weightKg}kg ≤ 32kg · 합 ${params.sumCm}cm < 158cm · 배터리 160Wh 이하)`,
  };
}

export function evaluateBatteryWh(
  batteryWh: number | null | undefined
): { status: 'pass' | 'caution' | 'exceeds'; note: string } {
  if (batteryWh === null || batteryWh === undefined) {
    return { status: 'pass', note: '' };
  }
  if (batteryWh > FLIGHT_BATTERY_MAX_WH) {
    return {
      status: 'exceeds',
      note: `반입 불가 (${batteryWh}Wh > 160Wh 초과, 2026-04-20 시행)`,
    };
  }
  if (batteryWh > FLIGHT_BATTERY_APPROVAL_THRESHOLD_WH) {
    return {
      status: 'caution',
      note: `항공사 승인 필요(주의) (${batteryWh}Wh · 100Wh 초과~160Wh 이하, 기내 충전·사용 금지)`,
    };
  }
  return {
    status: 'pass',
    note: `보조배터리 기내 반입 가능 (${batteryWh}Wh ≤ 100Wh · 1인 최대 2개 · 기내 충전·사용 금지, 2026-04-20 시행)`,
  };
}

export function evaluateCartBatteryLimit(
  cart: Pick<CartItem, 'batteryWh' | 'qty'>[],
  modes: TransportModeId[]
): { count: number; overLimit: boolean; message: string | null } {
  const count = cart
    .filter((item) => item.batteryWh !== null && item.batteryWh !== undefined)
    .reduce((sum, item) => sum + item.qty, 0);
  if (!modes.includes('flight') || count <= FLIGHT_BATTERY_MAX_COUNT) {
    return { count, overLimit: false, message: null };
  }
  return {
    count,
    overLimit: true,
    message: `보조배터리 1인 최대 ${FLIGHT_BATTERY_MAX_COUNT}개 제한 초과 (장바구니 ${count}개 · 2026-04-20 시행)`,
  };
}

export interface EvaluateModesInput {
  modes: TransportModeId[];
  weightKg: number;
  sumCm: number;
  dimensionsCm?: string | null;
  liquidMl?: number | null;
  batteryWh?: number | null;
  flightScope?: FlightScope;
  railLine?: 'general' | 'donghae_daegyeong' | 'unknown';
}

export interface ModeEvaluationOutput {
  status: 'pass' | 'caution' | 'exceeds';
  badgeLabel: '규정적합' | '규정주의' | '규격초과' | '확인필요' | '참고, 운송사 확인' | '참고, 항공사 확인';
  note: string;
}

export function evaluateItemAgainstModes(input: EvaluateModesInput): ModeEvaluationOutput {
  const { modes, weightKg, sumCm, liquidMl, batteryWh, flightScope, railLine } = input;
  const exceedsReasons: string[] = [];
  const cautionReasons: string[] = [];
  let hasNeedsCheck = false;
  let hasCarrierRef = false;
  let hasFlightRef = false;

  for (const mode of modes) {
    if (mode === 'subway') {
      const r = evaluateSubwayCarryOn({ weightKg, sumCm, batteryWh });
      if (r.status === 'exceeds') exceedsReasons.push(r.note);
    } else if (mode === 'bus') {
      const r = evaluateBusCarryOn({ weightKg, sumCm });
      if (r.status === 'exceeds') exceedsReasons.push(r.note);
    } else if (mode === 'train') {
      const r = evaluateRailCarryOn({ weightKg, sumCm, line: railLine ?? 'unknown' });
      if (r.status === 'exceeds') exceedsReasons.push(r.note);
      else {
        hasNeedsCheck = true;
        cautionReasons.push(r.note);
      }
    } else if (mode === 'car') {
      hasNeedsCheck = true;
      cautionReasons.push('자가용 고정 규격 수치 없음(확인필요 · 후사경 시야 확보)');
    } else if (mode === 'ship') {
      hasCarrierRef = true;
      if (weightKg > 15 || sumCm > 150) {
        cautionReasons.push(`연안여객선 참고(15kg·150cm 초과 가능, 선사별 확인필요)`);
      } else {
        cautionReasons.push('연안여객선 15kg·150cm 참고, 운송사 확인');
      }
    } else if (mode === 'walk') {
      if (weightKg > 6) {
        cautionReasons.push(`도보 일반 권고(체중 10%, 약 6kg) 초과`);
      }
    } else if (mode === 'flight') {
      // 보조배터리 (2026-04-20 시행)
      if (batteryWh !== null && batteryWh !== undefined) {
        const b = evaluateBatteryWh(batteryWh);
        if (b.status === 'exceeds') exceedsReasons.push(b.note);
        else if (b.status === 'caution') cautionReasons.push(b.note);
      }
      // 액체 100ml·1L: 국제선에만 적용, 미지정 시 단정하지 않고 확인 질문
      if (liquidMl !== null && liquidMl !== undefined) {
        if (flightScope === 'international') {
          if (liquidMl > FLIGHT_INTL_LIQUID_ML) {
            exceedsReasons.push(`국제선 액체 ${liquidMl}ml > 100ml (1L 투명 지퍼백)`);
          }
        } else if (flightScope !== 'domestic') {
          hasNeedsCheck = true;
          cautionReasons.push('국내선/국제선 여부를 알려주세요 (액체 100ml·1L는 국제선에만 적용)');
        }
      }
      // 항공사별 10kg·115cm는 확정 한도가 아닌 참고값 -> "참고, 항공사 확인"
      hasFlightRef = true;
      if (weightKg > 10 || sumCm > 115) {
        cautionReasons.push('항공 기내 참고(10kg·115cm) 초과 가능, 항공사 확인');
      } else {
        cautionReasons.push('항공 기내 10kg·115cm 참고, 항공사 확인');
      }
    }
  }

  if (exceedsReasons.length > 0) {
    return {
      status: 'exceeds',
      badgeLabel: '규격초과',
      note: `규격초과 (${exceedsReasons.join(' / ')})`,
    };
  }

  if (hasNeedsCheck) {
    return {
      status: 'caution',
      badgeLabel: '확인필요',
      note: `확인필요 (${cautionReasons.join(' / ')})`,
    };
  }

  if (hasFlightRef && !hasCarrierRef) {
    return {
      status: 'caution',
      badgeLabel: '참고, 항공사 확인',
      note: cautionReasons.join(' / '),
    };
  }

  if (hasCarrierRef || hasFlightRef) {
    return {
      status: 'caution',
      badgeLabel: '참고, 운송사 확인',
      note: cautionReasons.join(' / '),
    };
  }

  if (cautionReasons.length > 0) {
    return {
      status: 'caution',
      badgeLabel: '규정주의',
      note: `규정주의 (${cautionReasons.join(' / ')})`,
    };
  }

  return {
    status: 'pass',
    badgeLabel: '규정적합',
    note: `이동수단 기준 이내 (${weightKg}kg · 합 ${sumCm}cm)`,
  };
}
