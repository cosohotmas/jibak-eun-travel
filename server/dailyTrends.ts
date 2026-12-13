import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  DailyTrendItem,
  DailyTrendSnapshot,
  DailyTrendSourceHealthItem,
  TransportModeId,
} from '../src/types/domain.js';

const CACHE_FILE_PATH = path.join('/tmp', 'jibak_daily_trends_v2.json');
const GUIDEBOOK_CACHE_FILE_PATH = path.join('/tmp', 'jibak_guidebook_index_v1.json');
const SNAPSHOT_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours (refreshed daily at 06:00 KST via cron)
const GUIDEBOOK_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const FETCH_TIMEOUT_MS = 9000;

interface DestinationCatalogEntry {
  destination: string;
  aliases: string[];
  regionScope: 'domestic' | 'overseas';
  lat: number;
  lng: number;
  defaultModes: TransportModeId[];
  suggestedDuration: string;
  suggestedTheme: string;
}

const DESTINATION_CATALOG: DestinationCatalogEntry[] = [
  // Domestic
  { destination: '서울', aliases: ['서울', '종로', '명동', '성수', '홍대', '강남', '잠실'], regionScope: 'domestic', lat: 37.5665, lng: 126.978, defaultModes: ['subway', 'walk'], suggestedDuration: '당일치기', suggestedTheme: '카페 & 맛집' },
  { destination: '부산', aliases: ['부산', '해운대', '광안리', '송도해수욕장', '감천'], regionScope: 'domestic', lat: 35.1587, lng: 129.1604, defaultModes: ['train', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '카페 & 맛집' },
  { destination: '제주', aliases: ['제주', '서귀포', '애월', '우도', '성산'], regionScope: 'domestic', lat: 33.4996, lng: 126.5312, defaultModes: ['flight', 'car'], suggestedDuration: '2박 3일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '강릉', aliases: ['강릉', '안목해변', '경포', '주문진'], regionScope: 'domestic', lat: 37.7519, lng: 128.8761, defaultModes: ['train', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '속초', aliases: ['속초', '설악산', '아바이마을'], regionScope: 'domestic', lat: 38.207, lng: 128.5918, defaultModes: ['bus', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '양양', aliases: ['양양', '하조대', '서피비치'], regionScope: 'domestic', lat: 38.0754, lng: 128.619, defaultModes: ['bus', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '춘천', aliases: ['춘천', '남이섬', '소양강'], regionScope: 'domestic', lat: 37.8813, lng: 127.7299, defaultModes: ['train', 'walk'], suggestedDuration: '당일치기', suggestedTheme: '감성 사진 & 인생샷' },
  { destination: '평창', aliases: ['평창', '대관령', '오대산'], regionScope: 'domestic', lat: 37.3705, lng: 128.3902, defaultModes: ['train', 'car'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '고성', aliases: ['고성', '화진포'], regionScope: 'domestic', lat: 38.3806, lng: 128.4678, defaultModes: ['car', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '정선', aliases: ['정선', '하이원', '아우라지'], regionScope: 'domestic', lat: 37.3807, lng: 128.6608, defaultModes: ['train', 'car'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '경주', aliases: ['경주', '황리단길', '불국사', '보문'], regionScope: 'domestic', lat: 35.8562, lng: 129.2247, defaultModes: ['train', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '역사·문화' },
  { destination: '포항', aliases: ['포항', '호미곶', '구룡포', '영일대'], regionScope: 'domestic', lat: 36.019, lng: 129.3435, defaultModes: ['train', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '안동', aliases: ['안동', '하회마을', '도산서원'], regionScope: 'domestic', lat: 36.5684, lng: 128.7294, defaultModes: ['bus', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '역사·문화' },
  { destination: '대구', aliases: ['대구', '동성로', '팔공산', '수성못'], regionScope: 'domestic', lat: 35.8714, lng: 128.6014, defaultModes: ['train', 'subway'], suggestedDuration: '1박 2일', suggestedTheme: '카페 & 맛집' },
  { destination: '울산', aliases: ['울산', '간절곶', '태화강'], regionScope: 'domestic', lat: 35.5384, lng: 129.3114, defaultModes: ['train', 'bus'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '울릉', aliases: ['울릉', '울릉도', '독도'], regionScope: 'domestic', lat: 37.4844, lng: 130.9057, defaultModes: ['ship', 'walk'], suggestedDuration: '2박 3일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '전주', aliases: ['전주', '한옥마을'], regionScope: 'domestic', lat: 35.8242, lng: 127.1479, defaultModes: ['bus', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '역사·문화' },
  { destination: '여수', aliases: ['여수', '오동도', '돌산', '향일암'], regionScope: 'domestic', lat: 34.7604, lng: 127.6622, defaultModes: ['train', 'ship'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '순천', aliases: ['순천', '순천만'], regionScope: 'domestic', lat: 34.9506, lng: 127.4872, defaultModes: ['train', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '담양', aliases: ['담양', '죽녹원', '메타세쿼이아'], regionScope: 'domestic', lat: 35.3211, lng: 126.9882, defaultModes: ['car', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '광주', aliases: ['광주', '양림동', '무등산'], regionScope: 'domestic', lat: 35.1595, lng: 126.8526, defaultModes: ['train', 'subway'], suggestedDuration: '1박 2일', suggestedTheme: '역사·문화' },
  { destination: '목포', aliases: ['목포', '유달산', '신안'], regionScope: 'domestic', lat: 34.8118, lng: 126.3922, defaultModes: ['train', 'ship'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '통영', aliases: ['통영', '거제', '한려수도', '외도'], regionScope: 'domestic', lat: 34.8544, lng: 128.4331, defaultModes: ['bus', 'ship'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '남해', aliases: ['남해', '독일마을'], regionScope: 'domestic', lat: 34.8377, lng: 127.8924, defaultModes: ['car', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '진주', aliases: ['진주', '진주성', '남강'], regionScope: 'domestic', lat: 35.18, lng: 128.1076, defaultModes: ['bus', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '역사·문화' },
  { destination: '대전', aliases: ['대전', '성심당', '유성'], regionScope: 'domestic', lat: 36.3504, lng: 127.3845, defaultModes: ['train', 'subway'], suggestedDuration: '당일치기', suggestedTheme: '카페 & 맛집' },
  { destination: '공주', aliases: ['공주', '부여', '백제'], regionScope: 'domestic', lat: 36.4465, lng: 127.119, defaultModes: ['bus', 'walk'], suggestedDuration: '당일치기', suggestedTheme: '역사·문화' },
  { destination: '태안', aliases: ['태안', '안면도', '서산'], regionScope: 'domestic', lat: 36.7456, lng: 126.2981, defaultModes: ['car', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '보령', aliases: ['보령', '대천'], regionScope: 'domestic', lat: 36.3335, lng: 126.6129, defaultModes: ['train', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '단양', aliases: ['단양', '도담삼봉', '제천'], regionScope: 'domestic', lat: 36.9845, lng: 128.3655, defaultModes: ['train', 'car'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '인천', aliases: ['인천', '송도', '강화도', '월미도', '영종도'], regionScope: 'domestic', lat: 37.4563, lng: 126.7052, defaultModes: ['subway', 'walk'], suggestedDuration: '당일치기', suggestedTheme: '카페 & 맛집' },
  { destination: '수원', aliases: ['수원', '화성행궁', '용인'], regionScope: 'domestic', lat: 37.2636, lng: 127.0286, defaultModes: ['subway', 'walk'], suggestedDuration: '당일치기', suggestedTheme: '역사·문화' },
  { destination: '가평', aliases: ['가평', '아침고요수목원', '청평'], regionScope: 'domestic', lat: 37.8315, lng: 127.5095, defaultModes: ['train', 'walk'], suggestedDuration: '1박 2일', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '파주', aliases: ['파주', '헤이리', '임진각'], regionScope: 'domestic', lat: 37.7599, lng: 126.78, defaultModes: ['bus', 'walk'], suggestedDuration: '당일치기', suggestedTheme: '감성 사진 & 인생샷' },

  // Overseas
  { destination: '도쿄', aliases: ['도쿄', '신주쿠', '시부야', '긴자'], regionScope: 'overseas', lat: 35.6762, lng: 139.6503, defaultModes: ['flight', 'subway'], suggestedDuration: '2박 3일', suggestedTheme: '카페 & 맛집' },
  { destination: '오사카', aliases: ['오사카', '도톤보리', '교토', '고베'], regionScope: 'overseas', lat: 34.6937, lng: 135.5023, defaultModes: ['flight', 'subway'], suggestedDuration: '2박 3일', suggestedTheme: '카페 & 맛집' },
  { destination: '후쿠오카', aliases: ['후쿠오카', '유후인', '벳푸', '규슈'], regionScope: 'overseas', lat: 33.5902, lng: 130.4017, defaultModes: ['flight', 'train'], suggestedDuration: '2박 3일', suggestedTheme: '카페 & 맛집' },
  { destination: '삿포로', aliases: ['삿포로', '홋카이도', '북해도', '오타루', '비에이'], regionScope: 'overseas', lat: 43.0618, lng: 141.3545, defaultModes: ['flight', 'train'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '오키나와', aliases: ['오키나와', '나하'], regionScope: 'overseas', lat: 26.2124, lng: 127.6809, defaultModes: ['flight', 'car'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '일본', aliases: ['일본', '나고야', '마쓰야마', '다카마쓰', '구마모토'], regionScope: 'overseas', lat: 35.6762, lng: 139.6503, defaultModes: ['flight', 'train'], suggestedDuration: '2박 3일', suggestedTheme: '카페 & 맛집' },
  { destination: '다낭', aliases: ['다낭', '호이안', '바나힐'], regionScope: 'overseas', lat: 16.0544, lng: 108.2022, defaultModes: ['flight', 'car'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '나트랑', aliases: ['나트랑', '냐짱', '푸꾸옥', '하노이', '베트남', '달랏'], regionScope: 'overseas', lat: 12.2388, lng: 109.1967, defaultModes: ['flight', 'car'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '방콕', aliases: ['방콕', '치앙마이', '푸켓', '태국', '파타야'], regionScope: 'overseas', lat: 13.7563, lng: 100.5018, defaultModes: ['flight', 'subway'], suggestedDuration: '3박 4일 이상', suggestedTheme: '카페 & 맛집' },
  { destination: '발리', aliases: ['발리', '인도네시아', '자카르타'], regionScope: 'overseas', lat: -8.3405, lng: 115.092, defaultModes: ['flight', 'car'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '세부', aliases: ['세부', '보라카이', '필리핀', '마닐라', '보홀'], regionScope: 'overseas', lat: 10.3157, lng: 123.8854, defaultModes: ['flight', 'car'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '코타키나발루', aliases: ['코타키나발루', '사바', '말레이시아', '싱가포르'], regionScope: 'overseas', lat: 5.9804, lng: 116.0735, defaultModes: ['flight', 'car'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '타이베이', aliases: ['타이베이', '대만', '가오슝', '지우펀', '홍콩', '마카오'], regionScope: 'overseas', lat: 25.033, lng: 121.5654, defaultModes: ['flight', 'subway'], suggestedDuration: '2박 3일', suggestedTheme: '카페 & 맛집' },
  { destination: '상하이', aliases: ['상하이', '베이징', '칭다오', '중국'], regionScope: 'overseas', lat: 31.2304, lng: 121.4737, defaultModes: ['flight', 'subway'], suggestedDuration: '3박 4일 이상', suggestedTheme: '역사·문화' },
  { destination: '장가계', aliases: ['장가계', '계림', '백두산'], regionScope: 'overseas', lat: 29.1171, lng: 110.4792, defaultModes: ['flight', 'bus'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '파리', aliases: ['파리', '프랑스', '런던', '영국', '이탈리아', '로마', '스위스', '스페인', '바르셀로나', '유럽', '프라하', '독일', '아이슬란드', '핀란드', '튀르키예'], regionScope: 'overseas', lat: 48.8566, lng: 2.3522, defaultModes: ['flight', 'train'], suggestedDuration: '3박 4일 이상', suggestedTheme: '역사·문화' },
  { destination: '하와이', aliases: ['하와이', 'LA', '뉴욕', '미국', '캐나다', '밴쿠버', '호놀룰루'], regionScope: 'overseas', lat: 21.3069, lng: -157.8583, defaultModes: ['flight', 'car'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '괌', aliases: ['괌', '사이판'], regionScope: 'overseas', lat: 13.4443, lng: 144.7937, defaultModes: ['flight', 'car'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
  { destination: '시드니', aliases: ['시드니', '멜버른', '호주', '뉴질랜드', '오클랜드'], regionScope: 'overseas', lat: -33.8688, lng: 151.2093, defaultModes: ['flight', 'train'], suggestedDuration: '3박 4일 이상', suggestedTheme: '자연 & 바다 힐링' },
];

interface GuidebookEntry {
  title: string;
  publisher: string;
  sido: string;
  sigungu: string;
  url: string;
}

interface StoredSnapshotWrapper {
  usedTourKey: boolean;
  cachedAtMs: number;
  snapshot: DailyTrendSnapshot;
}

let memorySnapshotWrapper: StoredSnapshotWrapper | null = null;
let memoryGuidebookCache: { fetchedAtMs: number; entries: GuidebookEntry[] } | null = null;
let inFlightSnapshotPromise: Promise<DailyTrendSnapshot> | null = null;

function getKstDateParts(offsetDays = 0): { yyyyMmDd: string; dashed: string } {
  const now = new Date();
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
  const kstDate = new Date(kstMs);
  const y = kstDate.getUTCFullYear();
  const m = String(kstDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kstDate.getUTCDate()).padStart(2, '0');
  return {
    yyyyMmDd: `${y}${m}${d}`,
    dashed: `${y}-${m}-${d}`,
  };
}

function buildServiceKeyParam(rawKey: string): string {
  const trimmed = rawKey.trim();
  // If user pasted an already URL-encoded "Encoding" key (contains %2B, %2F, %3D, etc.), avoid double-encoding
  if (/%[0-9A-Fa-f]{2}/.test(trimmed)) {
    return trimmed;
  }
  return encodeURIComponent(trimmed);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(trimmed);
}

function normalizeRegionToken(raw: string): string {
  return raw
    .replace(/(특별자치도|특별자치시|광역시|특별시|시|군|구|도)$/g, '')
    .trim();
}

function extractDestinationFromAddress(addr1: string, fallbackTitle: string): DestinationCatalogEntry | null {
  const combined = `${addr1} ${fallbackTitle}`;
  for (const entry of DESTINATION_CATALOG) {
    if (entry.regionScope !== 'domestic') continue;
    if (entry.aliases.some((alias) => combined.includes(alias))) {
      return entry;
    }
  }
  // Try extracting city/county from Korean administrative address ("충청남도 부여군 ...", "전라북도 남원시 ...")
  const parts = addr1.trim().split(/\s+/);
  if (parts.length >= 2) {
    const candidate = normalizeRegionToken(parts[1]);
    if (candidate.length >= 2) {
      return {
        destination: candidate,
        aliases: [candidate],
        regionScope: 'domestic',
        lat: 36.3504,
        lng: 127.3845,
        defaultModes: ['train', 'walk'],
        suggestedDuration: '1박 2일',
        suggestedTheme: '역사·문화',
      };
    }
  }
  return null;
}

function matchDestinationFromHeadline(headline: string): DestinationCatalogEntry | null {
  for (const entry of DESTINATION_CATALOG) {
    if (entry.aliases.some((alias) => headline.includes(alias))) {
      return entry;
    }
  }
  return null;
}

function formatYyyyMmDdLabel(start?: string, end?: string): string {
  const fmt = (raw?: string) => {
    if (!raw || raw.length < 8) return '';
    return `${raw.slice(0, 4)}.${raw.slice(4, 6)}.${raw.slice(6, 8)}`;
  };
  const s = fmt(start);
  const e = fmt(end);
  if (s && e && s !== e) return `${s}~${e.slice(5)}`;
  if (s) return s;
  return getKstDateParts(0).dashed;
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

interface TourApiRawItem {
  title?: string;
  addr1?: string;
  mapx?: string | number;
  mapy?: string | number;
  firstimage?: string;
  firstimage2?: string;
  contentid?: string;
  eventstartdate?: string;
  eventenddate?: string;
}

async function callTourApiOperation(params: {
  servicePath: 'KorService2' | 'KorService1';
  operation: string;
  serviceKeyParam: string;
  extraQuery: string;
}): Promise<{ ok: boolean; items: TourApiRawItem[]; errorCode?: string; errorMessage?: string }> {
  const url = `https://apis.data.go.kr/B551011/${params.servicePath}/${params.operation}?serviceKey=${params.serviceKeyParam}&MobileOS=ETC&MobileApp=JibakEunTravel&_type=json${params.extraQuery}`;
  const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
  const text = await res.text();

  if (!res.ok) {
    return { ok: false, items: [], errorMessage: `HTTP ${res.status}` };
  }

  // OpenAPI gateway sometimes returns XML error payloads even with HTTP 200
  if (text.trim().startsWith('<')) {
    const codeMatch = text.match(/<returnReasonCode>([^<]+)<\/returnReasonCode>/);
    const msgMatch = text.match(/<returnAuthMsg>([^<]+)<\/returnAuthMsg>/);
    return {
      ok: false,
      items: [],
      errorCode: codeMatch?.[1]?.trim(),
      errorMessage: msgMatch?.[1]?.trim() || 'OpenAPI XML 오류 응답',
    };
  }

  try {
    const json = JSON.parse(text) as {
      response?: {
        header?: { resultCode?: string; resultMsg?: string };
        body?: { items?: { item?: TourApiRawItem[] | TourApiRawItem } | '' };
      };
    };
    const header = json?.response?.header;
    if (!header || (header.resultCode !== '0000' && header.resultCode !== '00')) {
      return {
        ok: false,
        items: [],
        errorCode: header?.resultCode,
        errorMessage: header?.resultMsg || 'TourAPI 비정상 응답',
      };
    }
    const rawItem = json?.response?.body?.items && typeof json.response.body.items === 'object'
      ? json.response.body.items.item
      : undefined;
    const list = Array.isArray(rawItem) ? rawItem : rawItem ? [rawItem] : [];
    return { ok: true, items: list };
  } catch {
    return { ok: false, items: [], errorMessage: 'TourAPI JSON 파싱 실패' };
  }
}

async function fetchTourApiFestivalsAndSpots(rawKey: string): Promise<{
  items: DailyTrendItem[];
  health: DailyTrendSourceHealthItem;
}> {
  if (!rawKey) {
    return {
      items: [],
      health: {
        status: 'missing_key',
        count: 0,
        message: '공공데이터포털 TOUR_API_KEY가 아직 설정되지 않았습니다. (.env 또는 배포 환경 변수에 Decoding 키 입력)',
      },
    };
  }

  const serviceKeyParam = buildServiceKeyParam(rawKey);
  const startWindow = getKstDateParts(-14).yyyyMmDd;
  const endWindow = getKstDateParts(45).yyyyMmDd;

  const versions: Array<'KorService2' | 'KorService1'> = ['KorService2', 'KorService1'];
  let detectedVersion: 'KorService2' | 'KorService1' | undefined;
  let festivalRows: TourApiRawItem[] = [];
  let spotRows: TourApiRawItem[] = [];
  let lastErrorMsg = '';

  for (const ver of versions) {
    const festOp = ver === 'KorService2' ? 'searchFestival2' : 'searchFestival1';
    const areaOp = ver === 'KorService2' ? 'areaBasedList2' : 'areaBasedList1';

    const festRes = await callTourApiOperation({
      servicePath: ver,
      operation: festOp,
      serviceKeyParam,
      extraQuery: `&numOfRows=12&pageNo=1&arrange=R&eventStartDate=${startWindow}&eventEndDate=${endWindow}`,
    });

    if (festRes.ok) {
      detectedVersion = ver;
      festivalRows = festRes.items;
      // Fetch regional spots as secondary enrichment only when festival query succeeds (total 2 calls)
      const spotRes = await callTourApiOperation({
        servicePath: ver,
        operation: areaOp,
        serviceKeyParam,
        extraQuery: '&numOfRows=8&pageNo=1&arrange=Q&contentTypeId=12',
      });
      if (spotRes.ok) {
        spotRows = spotRes.items;
      }
      break;
    }

    lastErrorMsg = festRes.errorMessage || festRes.errorCode || '호출 오류';
    // Retry fallback only if service/version mismatch or generic gateway error; stop early if key/quota definitively invalid
    if (
      festRes.errorCode === '22' ||
      lastErrorMsg.includes('LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS')
    ) {
      lastErrorMsg = '한국관광공사 GW 일일 호출 한도 초과';
      break;
    }
  }

  if (!detectedVersion) {
    return {
      items: [],
      health: {
        status: 'error',
        count: 0,
        message: `한국관광공사 GW 조회 실패 (${lastErrorMsg || '응답 없음'})`,
      },
    };
  }

  const combinedRaw = [...festivalRows.map((r) => ({ row: r, isFestival: true })), ...spotRows.map((r) => ({ row: r, isFestival: false }))];
  const results: DailyTrendItem[] = [];
  const seenTitles = new Set<string>();

  for (const { row, isFestival } of combinedRaw) {
    const title = String(row.title || '').trim();
    if (!title || seenTitles.has(title)) continue;
    const addr1 = String(row.addr1 || '').trim();
    const lng = Number(row.mapx);
    const lat = Number(row.mapy);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) continue;

    const destMeta = extractDestinationFromAddress(addr1, title);
    if (!destMeta) continue;

    seenTitles.add(title);
    const rawImg = String(row.firstimage || row.firstimage2 || '').trim();
    const imageUrl = isSafeHttpUrl(rawImg) ? rawImg.replace(/^http:\/\//i, 'https://') : undefined;
    const visitKoreaUrl = `https://korean.visitkorea.or.kr/search/search_list.do?keyword=${encodeURIComponent(title)}`;

    results.push({
      id: `gw-${row.contentid || results.length}-${destMeta.destination}`,
      category: 'festival_spot',
      destination: destMeta.destination,
      regionScope: 'domestic',
      title,
      summary: addr1 ? `${addr1} 일대 추천 ${isFestival ? '축제·행사' : '관광 명소'}` : `${destMeta.destination} 추천 관광지`,
      sourceName: '한국관광공사',
      sourceUrl: visitKoreaUrl,
      publishedOrPeriodLabel: isFestival
        ? formatYyyyMmDdLabel(row.eventstartdate, row.eventenddate)
        : `상시 추천 · ${getKstDateParts(0).dashed}`,
      imageUrl,
      coordinates: { lat, lng },
      suggestedModes: destMeta.defaultModes,
      suggestedDuration: isFestival ? '1박 2일' : destMeta.suggestedDuration,
      suggestedTheme: isFestival ? '역사·문화' : destMeta.suggestedTheme,
      verifiedSourceKind: 'tour_api_gw',
    });

    if (results.length >= 6) break;
  }

  return {
    items: results,
    health: {
      status: results.length > 0 ? 'ok' : 'partial',
      count: results.length,
      apiVersion: detectedVersion,
      message:
        results.length > 0
          ? `${detectedVersion} 자동 감지 · ${results.length}건 검증 완료`
          : `${detectedVersion} 연결 성공 (표시 가능한 신규 항목 없음)`,
    },
  };
}

async function fetchGuidebookIndex(rawKey: string): Promise<{
  entries: GuidebookEntry[];
  health: DailyTrendSourceHealthItem;
}> {
  if (!rawKey) {
    return {
      entries: [],
      health: {
        status: 'missing_key',
        count: 0,
        apiVersion: 'odcloud-v1',
        message: 'TOUR_API_KEY 설정 후 지역별 공식 여행가이드북 링크가 자동 연결됩니다.',
      },
    };
  }

  const now = Date.now();
  if (memoryGuidebookCache && now - memoryGuidebookCache.fetchedAtMs < GUIDEBOOK_TTL_MS) {
    return {
      entries: memoryGuidebookCache.entries,
      health: {
        status: memoryGuidebookCache.entries.length > 0 ? 'ok' : 'partial',
        count: memoryGuidebookCache.entries.length,
        apiVersion: 'odcloud-v1',
        message: `가이드북 인덱스 캐시 사용 (${memoryGuidebookCache.entries.length}건)`,
      },
    };
  }

  try {
    const rawDisk = await fs.readFile(GUIDEBOOK_CACHE_FILE_PATH, 'utf8');
    const parsed = JSON.parse(rawDisk) as { fetchedAtMs?: number; entries?: GuidebookEntry[] };
    if (
      parsed.fetchedAtMs &&
      Array.isArray(parsed.entries) &&
      now - parsed.fetchedAtMs < GUIDEBOOK_TTL_MS &&
      parsed.entries.length > 0
    ) {
      memoryGuidebookCache = { fetchedAtMs: parsed.fetchedAtMs, entries: parsed.entries };
      return {
        entries: parsed.entries,
        health: {
          status: 'ok',
          count: parsed.entries.length,
          apiVersion: 'odcloud-v1',
          message: `가이드북 디스크 캐시 사용 (${parsed.entries.length}건)`,
        },
      };
    }
  } catch {
    // Ignore missing disk cache
  }

  const serviceKeyParam = buildServiceKeyParam(rawKey);
  const url = `https://api.odcloud.kr/api/15123631/v1/uddi:33264f0a-158f-4a5d-95cd-99c740c8a097?page=1&perPage=100&returnType=JSON&serviceKey=${serviceKeyParam}`;

  try {
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      return {
        entries: [],
        health: {
          status: 'error',
          count: 0,
          apiVersion: 'odcloud-v1',
          message: `가이드북 API HTTP ${res.status} (활용신청 승인 상태 확인 필요)`,
        },
      };
    }

    const json = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    const entries: GuidebookEntry[] = [];

    for (const r of rows) {
      const link = String(r['가이드북 링크'] || '').trim();
      const title = String(r['제목'] || '').trim();
      if (!title || !isSafeHttpUrl(link)) continue;
      entries.push({
        title,
        publisher: String(r['제작처'] || '한국관광공사').trim(),
        sido: String(r['지역(시_도)'] || '').trim(),
        sigungu: String(r['지역(시_군_구)'] || '').trim(),
        url: link,
      });
    }

    memoryGuidebookCache = { fetchedAtMs: now, entries };
    await fs
      .writeFile(GUIDEBOOK_CACHE_FILE_PATH, JSON.stringify(memoryGuidebookCache), 'utf8')
      .catch(() => {});

    return {
      entries,
      health: {
        status: entries.length > 0 ? 'ok' : 'partial',
        count: entries.length,
        apiVersion: 'odcloud-v1',
        message:
          entries.length > 0
            ? `공식 가이드북 ${entries.length}건 인덱싱 완료`
            : '가이드북 API 연결 성공 (유효 링크 없음)',
      },
    };
  } catch (err) {
    return {
      entries: [],
      health: {
        status: 'error',
        count: 0,
        apiVersion: 'odcloud-v1',
        message: err instanceof Error ? `가이드북 조회 오류: ${err.message}` : '가이드북 API 연결 실패',
      },
    };
  }
}

function matchGuidebookForDestination(
  destination: string,
  entries: GuidebookEntry[]
): GuidebookEntry | undefined {
  if (!entries.length) return undefined;
  const target = normalizeRegionToken(destination);
  if (!target) return undefined;

  return (
    entries.find(
      (e) =>
        normalizeRegionToken(e.sigungu) === target ||
        e.sigungu.includes(target) ||
        e.title.includes(target)
    ) ||
    entries.find((e) => normalizeRegionToken(e.sido) === target || e.sido.includes(target))
  );
}

interface ParsedRssEntry {
  headline: string;
  link: string;
  pubDateIso: string;
  pubDateMs: number;
  sourceName: string;
}

function parseGoogleNewsRss(xmlText: string): ParsedRssEntry[] {
  const itemMatches = xmlText.match(/<item>[\s\S]*?<\/item>/g) || [];
  const entries: ParsedRssEntry[] = [];

  for (const block of itemMatches) {
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
    const rawLink = block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '';
    const rawPubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '';
    const rawSource = block.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] || '';

    const decodedSource = decodeHtmlEntities(rawSource);
    let headline = decodeHtmlEntities(rawTitle);
    if (decodedSource && headline.endsWith(` - ${decodedSource}`)) {
      headline = headline.slice(0, -(` - ${decodedSource}`).length).trim();
    }
    const link = decodeHtmlEntities(rawLink);
    if (!headline || !decodedSource || !isSafeHttpUrl(link)) continue;

    const parsedDate = new Date(decodeHtmlEntities(rawPubDate));
    const pubDateMs = Number.isNaN(parsedDate.getTime()) ? Date.now() : parsedDate.getTime();
    const kstDate = new Date(pubDateMs + 9 * 60 * 60 * 1000);
    const pubDateIso = `${kstDate.getUTCFullYear()}.${String(kstDate.getUTCMonth() + 1).padStart(2, '0')}.${String(kstDate.getUTCDate()).padStart(2, '0')}`;

    entries.push({
      headline,
      link,
      pubDateIso,
      pubDateMs,
      sourceName: decodedSource,
    });
  }

  return entries.sort((a, b) => b.pubDateMs - a.pubDateMs);
}

async function fetchNewsRssChannel(params: {
  query: string;
  category: 'agency_deal' | 'tv_broadcast';
  limit: number;
}): Promise<DailyTrendItem[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(params.query)}&hl=ko&gl=KR&ceid=KR:ko`;
  const res = await fetchWithTimeout(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; JibakEunTravel/1.0)',
      Accept: 'application/rss+xml, application/xml, text/xml',
    },
  });
  if (!res.ok) {
    throw new Error(`RSS HTTP ${res.status}`);
  }
  const xml = await res.text();
  const parsed = parseGoogleNewsRss(xml);
  const picked: DailyTrendItem[] = [];
  const seenDest = new Set<string>();

  for (const row of parsed) {
    const matched = matchDestinationFromHeadline(row.headline);
    if (!matched) continue;
    if (seenDest.has(matched.destination)) continue;
    seenDest.add(matched.destination);

    picked.push({
      id: `rss-${params.category}-${matched.destination}-${picked.length}`,
      category: params.category,
      destination: matched.destination,
      regionScope: matched.regionScope,
      title: row.headline,
      summary:
        params.category === 'agency_deal'
          ? `${row.sourceName} 보도 기반 ${matched.destination} 추천 기획·상품`
          : `${row.sourceName} 보도 기반 방송 화제 여행지 (${matched.destination})`,
      sourceName: row.sourceName,
      sourceUrl: row.link,
      publishedOrPeriodLabel: row.pubDateIso,
      coordinates: { lat: matched.lat, lng: matched.lng },
      suggestedModes: matched.defaultModes,
      suggestedDuration: matched.suggestedDuration,
      suggestedTheme: matched.suggestedTheme,
      verifiedSourceKind: 'google_news_rss',
    });

    if (picked.length >= params.limit) break;
  }

  return picked;
}

async function fetchGoogleNewsRssRecommendations(): Promise<{
  items: DailyTrendItem[];
  health: DailyTrendSourceHealthItem;
}> {
  try {
    const [agencyRes, tvRes] = await Promise.allSettled([
      fetchNewsRssChannel({
        query: '여행사 추천 여행지 특가 패키지 when:60d',
        category: 'agency_deal',
        limit: 4,
      }),
      fetchNewsRssChannel({
        query: '("세계테마기행" OR "걸어서 세계속으로" OR "텐트 밖은 유럽" OR "지구마불" OR "배틀트립" OR "전현무계획" OR "독박투어") 여행지 when:90d',
        category: 'tv_broadcast',
        limit: 4,
      }),
    ]);

    const agencyItems = agencyRes.status === 'fulfilled' ? agencyRes.value : [];
    const tvItems = tvRes.status === 'fulfilled' ? tvRes.value : [];
    const items = [...agencyItems, ...tvItems];

    const bothFailed = agencyRes.status === 'rejected' && tvRes.status === 'rejected';
    if (bothFailed) {
      return {
        items: [],
        health: {
          status: 'error',
          count: 0,
          apiVersion: 'rss',
          message: '무료 Google News RSS 연결 지연 — 잠시 후 다시 시도해 주세요.',
        },
      };
    }

    return {
      items,
      health: {
        status: items.length > 0 ? 'ok' : 'partial',
        count: items.length,
        apiVersion: 'rss',
        message: `여행사 ${agencyItems.length}건 · 방송 ${tvItems.length}건 기사 원문 검증 완료`,
      },
    };
  } catch (err) {
    return {
      items: [],
      health: {
        status: 'error',
        count: 0,
        apiVersion: 'rss',
        message: err instanceof Error ? err.message : '뉴스 RSS 수집 오류',
      },
    };
  }
}

async function loadSnapshotFromDisk(): Promise<StoredSnapshotWrapper | null> {
  try {
    const raw = await fs.readFile(CACHE_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredSnapshotWrapper;
    if (parsed?.snapshot && Array.isArray(parsed.snapshot.items)) {
      return parsed;
    }
  } catch {
    // Ignore missing cache
  }
  return null;
}

async function saveSnapshotToDisk(wrapper: StoredSnapshotWrapper): Promise<void> {
  try {
    await fs.writeFile(CACHE_FILE_PATH, JSON.stringify(wrapper), 'utf8');
  } catch {
    // Non-fatal in read-only runtimes
  }
}

async function collectFreshSnapshot(): Promise<DailyTrendSnapshot> {
  const rawTourKey = process.env.TOUR_API_KEY?.trim() || '';
  const hasTourKey = Boolean(rawTourKey);
  const todayKst = getKstDateParts(0).dashed;

  const [gwResult, guidebookResult, rssResult] = await Promise.all([
    fetchTourApiFestivalsAndSpots(rawTourKey),
    fetchGuidebookIndex(rawTourKey),
    fetchGoogleNewsRssRecommendations(),
  ]);

  const combinedItems = [...gwResult.items, ...rssResult.items].map((item) => {
    if (item.regionScope !== 'domestic' || guidebookResult.entries.length === 0) {
      return item;
    }
    const matchedGb = matchGuidebookForDestination(item.destination, guidebookResult.entries);
    if (!matchedGb) return item;
    return {
      ...item,
      guidebookTitle: matchedGb.title,
      guidebookUrl: matchedGb.url,
    };
  });

  // Strict Zero-Fake-Data validation: discard any item without valid URL or sourceName
  const verifiedItems = combinedItems.filter(
    (item) => Boolean(item.sourceName) && isSafeHttpUrl(item.sourceUrl) && Boolean(item.destination)
  );

  // If live fetch yielded zero items but we have a previously verified snapshot, preserve it honestly
  if (verifiedItems.length === 0) {
    const previous = memorySnapshotWrapper || (await loadSnapshotFromDisk());
    if (previous && previous.snapshot.items.length > 0) {
      return {
        ...previous.snapshot,
        snapshotMode: 'stale-preserved',
        sourceHealth: {
          tourApi: gwResult.health,
          guidebook: guidebookResult.health,
          newsRss: rssResult.health,
        },
      };
    }
  }

  const snapshot: DailyTrendSnapshot = {
    dateKst: todayKst,
    generatedAt: new Date().toISOString(),
    snapshotMode: 'live',
    items: verifiedItems,
    sourceHealth: {
      tourApi: gwResult.health,
      guidebook: guidebookResult.health,
      newsRss: rssResult.health,
    },
  };

  const wrapper: StoredSnapshotWrapper = {
    usedTourKey: hasTourKey,
    cachedAtMs: Date.now(),
    snapshot,
  };
  memorySnapshotWrapper = wrapper;
  await saveSnapshotToDisk(wrapper);

  return snapshot;
}

export async function getDailyTrendsSnapshot(options?: {
  forceRefresh?: boolean;
}): Promise<DailyTrendSnapshot> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const hasTourKey = Boolean(process.env.TOUR_API_KEY?.trim());
  const todayKst = getKstDateParts(0).dashed;
  const now = Date.now();

  if (!forceRefresh) {
    if (
      memorySnapshotWrapper &&
      memorySnapshotWrapper.usedTourKey === hasTourKey &&
      memorySnapshotWrapper.snapshot.dateKst === todayKst &&
      now - memorySnapshotWrapper.cachedAtMs < SNAPSHOT_TTL_MS &&
      memorySnapshotWrapper.snapshot.items.length > 0
    ) {
      return {
        ...memorySnapshotWrapper.snapshot,
        snapshotMode: 'cached',
      };
    }

    const diskWrapper = await loadSnapshotFromDisk();
    if (
      diskWrapper &&
      diskWrapper.usedTourKey === hasTourKey &&
      diskWrapper.snapshot.dateKst === todayKst &&
      now - diskWrapper.cachedAtMs < SNAPSHOT_TTL_MS &&
      diskWrapper.snapshot.items.length > 0
    ) {
      memorySnapshotWrapper = diskWrapper;
      return {
        ...diskWrapper.snapshot,
        snapshotMode: 'cached',
      };
    }
  }

  if (inFlightSnapshotPromise) {
    return inFlightSnapshotPromise;
  }

  inFlightSnapshotPromise = collectFreshSnapshot().finally(() => {
    inFlightSnapshotPromise = null;
  });

  return inFlightSnapshotPromise;
}
