export type LiveLawStatus = 'live' | 'cached' | 'missing_key' | 'error';

export interface LiveLawRecord {
  sourceId: string;
  lawQuery: string;
  status: LiveLawStatus;
  verified: boolean;
  lawName?: string;
  lawId?: string;
  mst?: string;
  effectiveDate?: string;
  promulgationDate?: string;
  detailUrl?: string;
  fetchedAt: string;
  message: string;
}

interface LawTargetConfig {
  sourceId: string;
  lawQuery: string;
  fallbackUrl: string;
}

const LAW_TARGETS: LawTargetConfig[] = [
  {
    sourceId: 'src-law-road39',
    lawQuery: '도로교통법',
    fallbackUrl: 'https://www.law.go.kr/법령/도로교통법',
  },
  {
    sourceId: 'src-molit-flight',
    lawQuery: '항공보안법',
    fallbackUrl: 'https://www.law.go.kr/법령/항공보안법',
  },
];

const CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const REQUEST_TIMEOUT_MS = 6000;

let cachedMap: Record<string, LiveLawRecord> = {};
let cacheTimestampMs = 0;
let inflightPromise: Promise<Record<string, LiveLawRecord>> | null = null;

function formatYmd(raw?: string | number): string | undefined {
  if (!raw) return undefined;
  const s = String(raw).trim();
  if (/^\d{8}$/.test(s)) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  return s || undefined;
}

function nowKstString(): string {
  return new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
}

interface LawSearchItem {
  법령명한글?: string;
  법령ID?: string;
  법령일련번호?: string;
  시행일자?: string;
  공포일자?: string;
  법령상세링크?: string;
}

async function fetchSingleLaw(target: LawTargetConfig, ocKey: string): Promise<LiveLawRecord> {
  const fetchedAt = nowKstString();
  const params = new URLSearchParams({
    OC: ocKey,
    target: 'law',
    type: 'JSON',
    query: target.lawQuery,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`https://www.law.go.kr/DRF/lawSearch.do?${params.toString()}`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      return {
        sourceId: target.sourceId,
        lawQuery: target.lawQuery,
        status: 'error',
        verified: false,
        detailUrl: target.fallbackUrl,
        fetchedAt,
        message: `법제처 API 응답 오류 (HTTP ${res.status})`,
      };
    }

    const rawText = await res.text();
    let json: {
      LawSearch?: {
        law?: LawSearchItem | LawSearchItem[];
      };
      result?: string;
      msg?: string;
      Law?: string;
    };
    try {
      json = JSON.parse(rawText);
    } catch {
      const safeSnippet = rawText.slice(0, 180).replaceAll(ocKey, '[REDACTED]').replace(/\s+/g, ' ').trim();
      return {
        sourceId: target.sourceId,
        lawQuery: target.lawQuery,
        status: 'error',
        verified: false,
        detailUrl: target.fallbackUrl,
        fetchedAt,
        message: `법제처 API 비JSON 응답: ${safeSnippet || '응답 본문 없음'}`,
      };
    }

    const rawList = json?.LawSearch?.law;
    const list = Array.isArray(rawList) ? rawList : rawList ? [rawList] : [];
    const exact = list.find((item) => item?.법령명한글?.trim() === target.lawQuery) || list[0];

    if (!exact) {
      const rawErr = [json.result, json.msg, json.Law].filter(Boolean).join(' — ');
      const safeErr = rawErr
        ? rawErr.replaceAll(ocKey, '[REDACTED]').slice(0, 220)
        : `검색 결과에서 "${target.lawQuery}" 법령을 찾지 못했습니다.`;
      return {
        sourceId: target.sourceId,
        lawQuery: target.lawQuery,
        status: 'error',
        verified: false,
        detailUrl: target.fallbackUrl,
        fetchedAt,
        message: `법제처 API 응답: ${safeErr}`,
      };
    }

    const relativeLink = exact.법령상세링크?.trim();
    const detailUrl = relativeLink
      ? relativeLink.startsWith('http')
        ? relativeLink
        : `https://www.law.go.kr${relativeLink.replace(/&OC=[^&]*/i, '')}`
      : target.fallbackUrl;

    return {
      sourceId: target.sourceId,
      lawQuery: target.lawQuery,
      status: 'live',
      verified: true,
      lawName: exact.법령명한글?.trim() || target.lawQuery,
      lawId: exact.법령ID ? String(exact.법령ID) : undefined,
      mst: exact.법령일련번호 ? String(exact.법령일련번호) : undefined,
      effectiveDate: formatYmd(exact.시행일자),
      promulgationDate: formatYmd(exact.공포일자),
      detailUrl,
      fetchedAt,
      message: '법제처 국가법령정보 API 실시간 검증 완료',
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? '법제처 API 응답 시간 초과 (6초)'
        : err instanceof Error
        ? `법제처 API 호출 실패: ${err.message}`
        : '법제처 API 호출 실패';
    return {
      sourceId: target.sourceId,
      lawQuery: target.lawQuery,
      status: 'error',
      verified: false,
      detailUrl: target.fallbackUrl,
      fetchedAt,
      message: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getLiveLawVerificationMap(options?: {
  forceRefresh?: boolean;
}): Promise<Record<string, LiveLawRecord>> {
  const ocKey = process.env.LAW_API_OC?.trim();
  if (!ocKey) {
    const fetchedAt = nowKstString();
    const missingMap: Record<string, LiveLawRecord> = {};
    for (const t of LAW_TARGETS) {
      missingMap[t.sourceId] = {
        sourceId: t.sourceId,
        lawQuery: t.lawQuery,
        status: 'missing_key',
        verified: false,
        detailUrl: t.fallbackUrl,
        fetchedAt,
        message: 'LAW_API_OC 환경변수가 설정되지 않아 내장 기준표로 표시 중입니다.',
      };
    }
    return missingMap;
  }

  const now = Date.now();
  const isFresh = Object.keys(cachedMap).length > 0 && now - cacheTimestampMs < CACHE_TTL_MS;
  if (!options?.forceRefresh && isFresh) {
    const out: Record<string, LiveLawRecord> = {};
    for (const [k, v] of Object.entries(cachedMap)) {
      out[k] = v.verified ? { ...v, status: 'cached' } : v;
    }
    return out;
  }

  if (inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const results = await Promise.all(LAW_TARGETS.map((t) => fetchSingleLaw(t, ocKey)));
      const next: Record<string, LiveLawRecord> = {};
      for (const r of results) {
        next[r.sourceId] = r;
      }
      cachedMap = next;
      cacheTimestampMs = Date.now();
      return next;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export function getCachedLawVerificationMap(): Record<string, LiveLawRecord> {
  return cachedMap;
}
