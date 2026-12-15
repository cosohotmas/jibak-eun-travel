import type { CartItem, FlightScope, TransportModeId } from '../types/domain.js';

export const BUS_MAX_WEIGHT_KG = 10;
export const BUS_MAX_VOLUME_CM3 = 40000;
export const SUBWAY_LIMIT_SUM_CM = 158;
export const SUBWAY_MAX_WEIGHT_KG = 32;
export const FLIGHT_BATTERY_APPROVAL_THRESHOLD_WH = 100;
export const FLIGHT_BATTERY_MAX_WH = 160;
export const FLIGHT_BATTERY_MAX_COUNT = 2;
export const FLIGHT_INTL_LIQUID_ML = 100;

export function parseDimensionsVolumeCm3(dimensionsCm: string | null | undefined): number | null {
  if (!dimensionsCm) return null;
  const nums = dimensionsCm.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 3) return null;
  const [a, b, c] = nums.slice(0, 3).map(Number);
  if (![a, b, c].every((n) => Number.isFinite(n) && n > 0)) return null;
  return Math.round(a * b * c);
}

export function evaluateBusCarryOn(params: {
  weightKg: number;
  dimensionsCm?: string | null;
  volumeCm3?: number | null;
}): { status: 'pass' | 'caution' | 'exceeds'; note: string } {
  const { weightKg } = params;
  const vol =
    typeof params.volumeCm3 === 'number' && Number.isFinite(params.volumeCm3)
      ? params.volumeCm3
      : parseDimensionsVolumeCm3(params.dimensionsCm);

  if (weightKg <= BUS_MAX_WEIGHT_KG) {
    return {
      status: 'pass',
      note: `고속버스 제22조 충족 (${weightKg}kg ≤ 10kg${vol !== null ? `, 부피 ${vol.toLocaleString()}㎤` : ''} · 시외버스 확인필요)`,
    };
  }

  if (vol !== null && vol < BUS_MAX_VOLUME_CM3) {
    return {
      status: 'pass',
      note: `고속버스 제22조 충족 (${weightKg}kg > 10kg이나 부피 ${vol.toLocaleString()}㎤ < 40,000㎤ · 시외버스 확인필요)`,
    };
  }

  if (vol !== null && vol >= BUS_MAX_VOLUME_CM3) {
    return {
      status: 'exceeds',
      note: `고속버스 제22조 초과 (${weightKg}kg > 10kg 및 부피 ${vol.toLocaleString()}㎤ ≥ 40,000㎤ · 시외버스 확인필요)`,
    };
  }

  return {
    status: 'caution',
    note: `고속버스 확인필요 (${weightKg}kg > 10kg · 부피 정보 없음, 40,000㎤ 미만 확인필요 · 시외버스 확인필요)`,
  };
}

export function evaluateSubwayCarryOn(params: {
  weightKg: number;
  sumCm: number;
}): { status: 'pass' | 'exceeds'; note: string } {
  const reasons: string[] = [];
  if (params.sumCm >= SUBWAY_LIMIT_SUM_CM) {
    reasons.push(`세 변 합 ${params.sumCm}cm ≥ ${SUBWAY_LIMIT_SUM_CM}cm`);
  }
  if (params.weightKg > SUBWAY_MAX_WEIGHT_KG) {
    reasons.push(`중량 ${params.weightKg}kg > ${SUBWAY_MAX_WEIGHT_KG}kg`);
  }
  if (reasons.length > 0) {
    return {
      status: 'exceeds',
      note: `서울 지하철 1~8호선 제36조 제한 (${reasons.join(', ')})`,
    };
  }
  return {
    status: 'pass',
    note: `서울 지하철 1~8호선 제36조 기준 이내 (${params.weightKg}kg ≤ 32kg · 합 ${params.sumCm}cm < 158cm)`,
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
  volumeCm3?: number | null;
  liquidMl?: number | null;
  batteryWh?: number | null;
  flightScope?: FlightScope;
}

export interface ModeEvaluationOutput {
  status: 'pass' | 'caution' | 'exceeds';
  badgeLabel: '규정적합' | '규정주의' | '규격초과' | '확인필요' | '참고, 운송사 확인' | '참고, 항공사 확인';
  note: string;
}

export function evaluateItemAgainstModes(input: EvaluateModesInput): ModeEvaluationOutput {
  const { modes, weightKg, sumCm, dimensionsCm, volumeCm3, liquidMl, batteryWh, flightScope } = input;
  const exceedsReasons: string[] = [];
  const cautionReasons: string[] = [];
  let hasNeedsCheck = false;
  let hasCarrierRef = false;
  let hasFlightRef = false;

  for (const mode of modes) {
    if (mode === 'subway') {
      const r = evaluateSubwayCarryOn({ weightKg, sumCm });
      if (r.status === 'exceeds') exceedsReasons.push(r.note);
    } else if (mode === 'bus') {
      const r = evaluateBusCarryOn({ weightKg, dimensionsCm, volumeCm3 });
      if (r.status === 'exceeds') exceedsReasons.push(r.note);
      else if (r.status === 'caution') {
        hasNeedsCheck = true;
        cautionReasons.push(r.note);
      }
      // 시외버스는 항상 확인필요 안내 포함
    } else if (mode === 'train') {
      hasNeedsCheck = true;
      cautionReasons.push('철도(KTX) 32kg·158cm 적용 근거 확인필요');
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
