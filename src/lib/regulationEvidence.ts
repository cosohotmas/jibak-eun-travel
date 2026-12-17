import evidenceJson from '../../data/regulationEvidence.json' with { type: 'json' };
import type { TransportModeId } from '../types/domain.js';

export type EvidenceOperator = '이하' | '미만' | '이상' | '초과' | '이내' | null;
export type EvidenceStatus = 'verified' | 'unverified';

export interface RegulationEvidenceRecord {
  id: string;
  mode: TransportModeId;
  value: number | null;
  unit: string | null;
  operator: EvidenceOperator;
  scope: string;
  article: string;
  sourceType: string;
  capturedFrom: string;
  quote: string;
  url: string;
  checkedAt: string;
  status: EvidenceStatus;
  note?: string;
}

export const REGULATION_EVIDENCE_RECORDS: RegulationEvidenceRecord[] =
  evidenceJson as RegulationEvidenceRecord[];

export function normalizeQuoteText(text: string): string {
  return text
    // Official Korean terms often spell small counts out (e.g. "두 개").
    // Normalize them so numeric evidence values can be checked consistently.
    .replace(/열/g, '10')
    .replace(/다섯/g, '5')
    .replace(/여섯/g, '6')
    .replace(/일곱/g, '7')
    .replace(/여덟/g, '8')
    .replace(/아홉/g, '9')
    .replace(/둘/g, '2')
    .replace(/셋/g, '3')
    .replace(/넷/g, '4')
    .replace(/하나/g, '1')
    .replace(/한/g, '1')
    .replace(/두/g, '2')
    .replace(/세/g, '3')
    .replace(/네/g, '4')
    .replace(/㎝/g, 'cm')
    .replace(/㎏/g, 'kg')
    .replace(/㎖/g, 'ml')
    .replace(/㎤/g, 'cm3')
    // 별표 28 원문은 Wh를 "와트시"로 표기하므로 동일 단위로 정규화합니다.
    .replace(/와트시/g, 'Wh')
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/(\d+(?:\.\d+)?)\s*만/g, (_, numStr: string) => String(Math.round(Number(numStr) * 10000)))
    .replace(/\s+/g, ' ')
    .trim();
}

const OPERATOR_PATTERNS: Record<Exclude<EvidenceOperator, null>, RegExp> = {
  이하: /(?:이하|최대)(?:이거나|인|이며|일|의|로|에)?/,
  미만: /미만(?:이거나|인|이며|일|의|로|에)?/,
  이상: /이상(?:이거나|인|이며|일|의|로|에)?/,
  초과: /초과(?:하는|한|할|이거나|인|이며|일|의|로|에)?/,
  이내: /이내(?:이거나|인|이며|일|의|로|에)?/,
};

export function checkRecordAgainstQuote(record: RegulationEvidenceRecord): {
  ok: boolean;
  reason?: string;
} {
  if (record.status !== 'verified') {
    return { ok: true };
  }
  if (!record.quote || record.quote.trim().length === 0) {
    return { ok: false, reason: `verified 레코드(${record.id})의 quote가 비어 있습니다.` };
  }
  const normalized = normalizeQuoteText(record.quote);
  if (record.value !== null) {
    const valStr = String(record.value);
    const valRegex = new RegExp(`(?<!\\d)${valStr.replace('.', '\\.')}(?!\\d)`);
    if (!valRegex.test(normalized)) {
      return {
        ok: false,
        reason: `레코드(${record.id})의 값(${valStr})이 정규화된 quote("${normalized}")에 없습니다.`,
      };
    }
  }
  if (record.operator !== null) {
    const opRegex = OPERATOR_PATTERNS[record.operator];
    if (!opRegex.test(normalized)) {
      return {
        ok: false,
        reason: `레코드(${record.id})의 operator("${record.operator}")에 대응하는 조건 표현이 quote("${normalized}")에 없습니다.`,
      };
    }
  }
  return { ok: true };
}

export function isEvidenceStale(
  checkedAt: string,
  now: Date = new Date(),
  maxDays = 90
): boolean {
  const checkedMs = Date.parse(checkedAt);
  if (Number.isNaN(checkedMs)) return true;
  const diffDays = (now.getTime() - checkedMs) / (1000 * 60 * 60 * 24);
  return diffDays > maxDays;
}

export function getEvidenceByModes(modes: TransportModeId[]): RegulationEvidenceRecord[] {
  return REGULATION_EVIDENCE_RECORDS.filter((r) => modes.includes(r.mode));
}

export function formatEvidenceSummary(modes: TransportModeId[]): string {
  const recs = getEvidenceByModes(modes);
  if (recs.length === 0) return '등록된 규정 근거 레코드 없음 (확인필요)';
  return recs
    .map((r) => {
      const valPart =
        r.value !== null && r.unit
          ? `${r.value}${r.unit === 'count' ? '개' : r.unit}${r.operator ? ` ${r.operator}` : ''}`
          : r.note || r.scope;
      const badge = r.status === 'verified' ? '검증됨' : '기준 미검증';
      const stale = isEvidenceStale(r.checkedAt) ? ' · stale' : '';
      return `- [${r.id}] (${badge}${stale}) ${r.scope}: ${valPart} (${r.sourceType}, 확인일 ${r.checkedAt})`;
    })
    .join('\n');
}

function normalizeUnitToken(unit: string): string {
  const u = unit.trim();
  if (u === '㎏' || u.toLowerCase() === 'kg') return 'kg';
  if (u === '㎝' || u.toLowerCase() === 'cm') return 'cm';
  if (u === '㎖' || u.toLowerCase() === 'ml') return 'ml';
  if (u === 'l' || u === 'L') return 'L';
  if (u.toLowerCase() === 'wh') return 'Wh';
  if (u === '개') return 'count';
  return u;
}

export function verifyAndSanitizeAnswerNumbers(
  answer: string,
  modes: TransportModeId[],
  evidenceRecords: RegulationEvidenceRecord[] = REGULATION_EVIDENCE_RECORDS
): {
  sanitized: string;
  replacedCount: number;
  blockedNoVerifiedEvidence: boolean;
} {
  const modeRecs = evidenceRecords.filter((r) => modes.includes(r.mode));
  const verifiedRecs = modeRecs.filter((r) => r.status === 'verified' && r.value !== null);

  if (verifiedRecs.length === 0) {
    return {
      sanitized:
        '선택하신 이동수단의 규정 수치에 대한 검증된 원문 근거(quote)가 아직 없어 확정 답변을 보류합니다. (기준 미검증 · 확인필요)',
      replacedCount: 0,
      blockedNoVerifiedEvidence: true,
    };
  }

  const allowedByUnit = new Map<string, Set<number>>();
  for (const r of verifiedRecs) {
    if (!r.unit || r.value === null) continue;
    const key = normalizeUnitToken(r.unit);
    if (!allowedByUnit.has(key)) allowedByUnit.set(key, new Set<number>());
    allowedByUnit.get(key)!.add(r.value);
  }

  let replacedCount = 0;
  const numUnitRegex = /(\d+(?:\.\d+)?)\s*(kg|㎏|cm|㎝|ml|㎖|Wh|L|개)/gi;
  const sanitized = answer.replace(numUnitRegex, (match, numStr: string, rawUnit: string) => {
    const unitKey = normalizeUnitToken(rawUnit);
    const numVal = Number(numStr);
    const allowed = allowedByUnit.get(unitKey);
    if (!allowed || !allowed.has(numVal)) {
      replacedCount += 1;
      return '확인필요';
    }
    return match;
  });

  return {
    sanitized,
    replacedCount,
    blockedNoVerifiedEvidence: false,
  };
}
