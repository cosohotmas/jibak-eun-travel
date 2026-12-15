import fs from 'node:fs';
import path from 'node:path';

export type LiveLawStatus = 'live' | 'snapshot' | 'missing_key' | 'error';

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

interface SnapshotRecord {
  sourceId: string;
  lawQuery: string;
  lawName: string;
  lawId: string;
  mst: string;
  effectiveDate: string;
  promulgationDate: string;
  detailUrl: string;
}

interface LawSnapshotFile {
  capturedAt: string;
  records: Record<string, SnapshotRecord>;
}

function loadVerifiedSnapshot(): LawSnapshotFile | null {
  try {
    const filePath = path.resolve(process.cwd(), 'server', 'lawSnapshot.json');
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as LawSnapshotFile;
  } catch {
    return null;
  }
}

function buildSnapshotFallback(target: LawTargetConfig, reason: string): LiveLawRecord | null {
  const snap = loadVerifiedSnapshot();
  const rec = snap?.records?.[target.sourceId];
  if (!rec || !snap) return null;
  return {
    sourceId: target.sourceId,
    lawQuery: target.lawQuery,
    status: 'snapshot',
    verified: false,
    lawName: rec.lawName,
    lawId: rec.lawId,
    mst: rec.mst,
    effectiveDate: rec.effectiveDate,
    promulgationDate: rec.promulgationDate,
    detailUrl: rec.detailUrl || target.fallbackUrl,
    fetchedAt: `${snap.capturedAt} 스냅샷`,
    message: `법령 정보 확인(수치 미검증), ${snap.capturedAt} 스냅샷`,
  };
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
      const snapFallback = buildSnapshotFallback(target, `실시간 호출 HTTP ${res.status}`);
      if (snapFallback) return snapFallback;
      return {
        sourceId: target.sourceId,
        lawQuery: target.lawQuery,
        status: 'error',
        verified: false,
        detailUrl: target.fallbackUrl,
        fetchedAt,
        message: `법령 스냅샷 조회(open.law.go.kr) 응답 오류 (HTTP ${res.status})`,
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
      const snapFallback = buildSnapshotFallback(target, '실시간 비JSON 응답');
      if (snapFallback) return snapFallback;
      return {
        sourceId: target.sourceId,
        lawQuery: target.lawQuery,
        status: 'error',
        verified: false,
        detailUrl: target.fallbackUrl,
        fetchedAt,
        message: `법령 스냅샷 조회(open.law.go.kr) 비JSON 응답: ${safeSnippet || '응답 본문 없음'}`,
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
      const snapFallback = buildSnapshotFallback(target, '실시간 호출은 등록된 고정 IP 필요');
      if (snapFallback) return snapFallback;
      return {
        sourceId: target.sourceId,
        lawQuery: target.lawQuery,
        status: 'error',
        verified: false,
        detailUrl: target.fallbackUrl,
        fetchedAt,
        message: `법령 스냅샷 조회(open.law.go.kr) 응답: ${safeErr}`,
      };
    }

    const relativeLink = exact.법령상세링크?.trim();
    const detailUrl = relativeLink
      ? relativeLink.startsWith('http')
        ? relativeLink.replace(/([?&])OC=[^&]*&?/gi, '$1').replace(/[?&]$/, '')
        : `https://www.law.go.kr${relativeLink.replace(/([?&])OC=[^&]*&?/gi, '$1').replace(/[?&]$/, '')}`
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
      message: '법령 정보 확인(수치 미검증), 실시간 조회',
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? '법령 스냅샷 조회(open.law.go.kr) 응답 시간 초과 (6초)'
        : err instanceof Error
        ? `법령 스냅샷 조회(open.law.go.kr) 실패: ${err.message}`
        : '법령 스냅샷 조회(open.law.go.kr) 실패';
    const snapFallback = buildSnapshotFallback(target, msg);
    if (snapFallback) return snapFallback;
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
      const snapFallback = buildSnapshotFallback(t, 'LAW_API_OC 미설정');
      missingMap[t.sourceId] = snapFallback || {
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
      out[k] = v.verified && v.status === 'live' ? { ...v, status: 'snapshot' } : v;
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
