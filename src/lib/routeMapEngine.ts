import type {
  LocalConversionNode,
  StrictestConstraints,
  TransportModeId,
} from '../types/domain';
import { LOCAL_REGULATION_NODES, LOCAL_OFFICIAL_SOURCES } from './localRagEngine';

export interface RouteWaypoint {
  id: string;
  order: number;
  name: string;
  roleLabel: string;
  kind: 'origin' | 'hub' | 'destination' | 'local';
  lat: number;
  lng: number;
  note: string;
}

export interface RouteLeg {
  id: string;
  order: number;
  from: RouteWaypoint;
  to: RouteWaypoint;
  mode: TransportModeId;
  modeLabel: string;
  durationHint: string;
  ruleHeadline: string;
  strictLimitBadge: string;
  legalNote: string;
  sourceName: string;
  sourceUrl: string;
  colorHex: string;
  dashed: boolean;
  isBottleneck: boolean;
}

export interface RouteMapPlan {
  destinationLabel: string;
  isOverseas: boolean;
  waypoints: RouteWaypoint[];
  legs: RouteLeg[];
  kakaoDirectionsUrl: string;
  googleMapsUrl: string;
  localSpotName: string;
}

interface DestinationGeoSpec {
  key: string;
  isOverseas: boolean;
  hubName: string;
  hubKind: 'rail' | 'bus' | 'airport' | 'ship' | 'road';
  hubLat: number;
  hubLng: number;
  stayName: string;
  stayLat: number;
  stayLng: number;
  localSpotName: string;
  localLat: number;
  localLng: number;
  transitDuration: string;
}

const MODE_COLORS: Record<TransportModeId, string> = {
  walk: '#0d9488',   // teal-600
  car: '#2563eb',    // blue-600
  subway: '#4f46e5', // indigo-600
  bus: '#d97706',    // amber-600
  train: '#0284c7',  // sky-600
  ship: '#0891b2',   // cyan-600
  flight: '#7c3aed', // violet-600
};

const MODE_SHORT: Record<TransportModeId, string> = {
  walk: '도보',
  car: '자가용',
  subway: '지하철',
  bus: '고속·시외버스',
  train: '철도(KTX·SRT)',
  ship: '배(여객선)',
  flight: '항공(기내)',
};

const ORIGIN_POINTS = {
  homeWalk: { name: '출발지 (서울 강남 · 도심)', lat: 37.4981, lng: 127.0276 },
  seoulStation: { name: '서울역 (KTX·공항철도)', lat: 37.5547, lng: 126.9707 },
  expressBus: { name: '서울고속버스터미널', lat: 37.5049, lng: 127.0049 },
  gimpoAirport: { name: '김포국제공항', lat: 37.5587, lng: 126.7945 },
  incheonAirport: { name: '인천국제공항 (T1/T2)', lat: 37.4602, lng: 126.4407 },
  incheonPort: { name: '인천항 연안여객터미널', lat: 37.4543, lng: 126.6012 },
};

const DESTINATION_SPECS: DestinationGeoSpec[] = [
  // 국내 주요 권역 (9)
  {
    key: '부산',
    isOverseas: false,
    hubName: '부산역 (KTX)',
    hubKind: 'rail',
    hubLat: 35.1152,
    hubLng: 129.0422,
    stayName: '해운대 해변·숙소 권역',
    stayLat: 35.1587,
    stayLng: 129.1604,
    localSpotName: '부산역 물품보관함 · 해운대 편의점 조달',
    localLat: 35.1631,
    localLng: 129.1586,
    transitDuration: '약 2시간 40분',
  },
  {
    key: '강릉',
    isOverseas: false,
    hubName: '강릉역 (KTX)',
    hubKind: 'rail',
    hubLat: 37.7638,
    hubLng: 128.8992,
    stayName: '안목해변 카페거리 권역',
    stayLat: 37.7726,
    stayLng: 128.9473,
    localSpotName: '강릉역 락커 · 안목해변 드럭스토어',
    localLat: 37.7711,
    localLng: 128.9435,
    transitDuration: '약 2시간',
  },
  {
    key: '여수',
    isOverseas: false,
    hubName: '여수엑스포역 · 여객선터미널',
    hubKind: 'ship',
    hubLat: 34.7530,
    hubLng: 127.7487,
    stayName: '오동도 · 돌산 해양공원 권역',
    stayLat: 34.7418,
    stayLng: 127.7525,
    localSpotName: '여수엑스포역 수하물 보관 · 편의점',
    localLat: 34.7465,
    localLng: 127.7445,
    transitDuration: '약 3시간',
  },
  {
    key: '경주',
    isOverseas: false,
    hubName: '경주역 (KTX)',
    hubKind: 'rail',
    hubLat: 35.7983,
    hubLng: 129.1394,
    stayName: '황리단길 · 첨성대 권역',
    stayLat: 35.8347,
    stayLng: 129.2190,
    localSpotName: '경주역 짐배송 · 황남동 편의점',
    localLat: 35.8377,
    localLng: 129.2102,
    transitDuration: '약 2시간 10분',
  },
  {
    key: '전주',
    isOverseas: false,
    hubName: '전주고속버스터미널',
    hubKind: 'bus',
    hubLat: 35.8359,
    hubLng: 127.1292,
    stayName: '전주 한옥마을 권역',
    stayLat: 35.8147,
    stayLng: 127.1526,
    localSpotName: '한옥마을 공영 보관소 · 골목 편의점',
    localLat: 35.8169,
    localLng: 127.1510,
    transitDuration: '약 2시간 50분',
  },
  {
    key: '춘천',
    isOverseas: false,
    hubName: '춘천역 (ITX-청춘)',
    hubKind: 'rail',
    hubLat: 37.8851,
    hubLng: 127.7171,
    stayName: '소양강 스카이워크 · 의암호',
    stayLat: 37.8982,
    stayLng: 127.7244,
    localSpotName: '춘천역 락커 · 명동 상권 편의점',
    localLat: 37.8809,
    localLng: 127.7276,
    transitDuration: '약 1시간 15분',
  },
  {
    key: '대구',
    isOverseas: false,
    hubName: '동대구역 (KTX)',
    hubKind: 'rail',
    hubLat: 35.8797,
    hubLng: 128.6285,
    stayName: '동성로 · 반월당 권역',
    stayLat: 35.8691,
    stayLng: 128.5944,
    localSpotName: '동대구역 수하물 락커 · 동성로 드럭스토어',
    localLat: 35.8682,
    localLng: 128.5959,
    transitDuration: '약 1시간 45분',
  },
  {
    key: '안동',
    isOverseas: false,
    hubName: '안동역 · 터미널',
    hubKind: 'bus',
    hubLat: 36.5784,
    hubLng: 128.6980,
    stayName: '안동 하회마을 권역',
    stayLat: 36.5391,
    stayLng: 128.5186,
    localSpotName: '안동역 보관소 · 하회마을 매점',
    localLat: 36.5382,
    localLng: 128.5245,
    transitDuration: '약 2시간 30분',
  },
  {
    key: '제주',
    isOverseas: false,
    hubName: '제주국제공항',
    hubKind: 'airport',
    hubLat: 33.5104,
    hubLng: 126.4914,
    stayName: '애월 · 제주시 해안 권역',
    stayLat: 33.4628,
    stayLng: 126.3292,
    localSpotName: '제주공항 짐배송 · 해안 편의점 조달',
    localLat: 33.4659,
    localLng: 126.3324,
    transitDuration: '약 1시간 10분',
  },
  // 커스텀 국내 대표 지역
  {
    key: '속초',
    isOverseas: false,
    hubName: '속초고속버스터미널',
    hubKind: 'bus',
    hubLat: 38.1908,
    hubLng: 128.5994,
    stayName: '속초해수욕장 · 중앙시장',
    stayLat: 38.2044,
    stayLng: 128.5919,
    localSpotName: '속초터미널 보관함 · 해변 편의점',
    localLat: 38.1915,
    localLng: 128.6012,
    transitDuration: '약 2시간 30분',
  },
  {
    key: '양양',
    isOverseas: false,
    hubName: '양양종합여객터미널',
    hubKind: 'bus',
    hubLat: 38.0749,
    hubLng: 128.6227,
    stayName: '서피비치 · 하조대 권역',
    stayLat: 38.0273,
    stayLng: 128.7186,
    localSpotName: '하조대 편의점 · 서핑 렌탈샵',
    localLat: 38.0260,
    localLng: 128.7204,
    transitDuration: '약 2시간 20분',
  },
  {
    key: '울릉',
    isOverseas: false,
    hubName: '울릉 도동항 여객선터미널',
    hubKind: 'ship',
    hubLat: 37.4840,
    hubLng: 130.9095,
    stayName: '저동 · 나리분지 권역',
    stayLat: 37.5194,
    stayLng: 130.8705,
    localSpotName: '도동항 보관소 · 현지 마트',
    localLat: 37.4852,
    localLng: 130.9082,
    transitDuration: '약 3시간 30분',
  },
  // 해외 권역 (8)
  {
    key: '일본',
    isOverseas: true,
    hubName: '도쿄 하네다/나리타 공항',
    hubKind: 'airport',
    hubLat: 35.5494,
    hubLng: 139.7798,
    stayName: '도쿄 시내 (신주쿠·시부야)',
    stayLat: 35.6895,
    stayLng: 139.7004,
    localSpotName: '역사 코인락커 · 돈키호테/편의점',
    localLat: 35.6918,
    localLng: 139.7034,
    transitDuration: '약 2시간 20분',
  },
  {
    key: '동남아',
    isOverseas: true,
    hubName: '다낭/방콕 국제공항',
    hubKind: 'airport',
    hubLat: 16.0439,
    hubLng: 108.1994,
    stayName: '미케비치 · 리조트 권역',
    stayLat: 16.0595,
    stayLng: 108.2468,
    localSpotName: '현지 드럭스토어 · 호텔 어메니티',
    localLat: 16.0620,
    localLng: 108.2442,
    transitDuration: '약 4시간 50분',
  },
  {
    key: '유럽',
    isOverseas: true,
    hubName: '파리 샤를드골 공항',
    hubKind: 'airport',
    hubLat: 49.0097,
    hubLng: 2.5479,
    stayName: '파리 도심 · 유레일 거점',
    stayLat: 48.8566,
    stayLng: 2.3522,
    localSpotName: '파리 북역 수하물 보관 · 코인세탁',
    localLat: 48.8809,
    localLng: 2.3553,
    transitDuration: '약 13시간',
  },
  {
    key: '대만/홍콩/마카오',
    isOverseas: true,
    hubName: '타오위안 국제공항',
    hubKind: 'airport',
    hubLat: 25.0797,
    hubLng: 121.2342,
    stayName: '타이베이 메인역 · 야시장',
    stayLat: 25.0478,
    stayLng: 121.5170,
    localSpotName: 'MRT 역 코인락커 · 현지 편의점',
    localLat: 25.0462,
    localLng: 121.5198,
    transitDuration: '약 2시간 35분',
  },
  {
    key: '중국/몽골',
    isOverseas: true,
    hubName: '상하이 푸동 국제공항',
    hubKind: 'airport',
    hubLat: 31.1443,
    hubLng: 121.8083,
    stayName: '상하이 와이탄 · 고속철 거점',
    stayLat: 31.2304,
    stayLng: 121.4737,
    localSpotName: '상하이 홍차오역 보관소 · 편의점',
    localLat: 31.1942,
    localLng: 121.3204,
    transitDuration: '약 2시간 10분',
  },
  {
    key: '미주/캐나다/하와이',
    isOverseas: true,
    hubName: 'LA / 호놀룰루 국제공항',
    hubKind: 'airport',
    hubLat: 33.9416,
    hubLng: -118.4085,
    stayName: '다운타운 · 렌터카 투어 권역',
    stayLat: 34.0522,
    stayLng: -118.2437,
    localSpotName: '현지 마트(Target/CVS) 조달 거점',
    localLat: 34.0480,
    localLng: -118.2550,
    transitDuration: '약 11시간',
  },
  {
    key: '괌/사이판',
    isOverseas: true,
    hubName: '괌 안토니오 B. 원 팻 공항',
    hubKind: 'airport',
    hubLat: 13.4839,
    hubLng: 144.7960,
    stayName: '투몬 비치 리조트 권역',
    stayLat: 13.5126,
    stayLng: 144.8054,
    localSpotName: 'ABC 스토어 · 수상 장비 렌탈',
    localLat: 13.5145,
    localLng: 144.8072,
    transitDuration: '약 4시간 30분',
  },
  {
    key: '호주/뉴질랜드',
    isOverseas: true,
    hubName: '시드니 킹스포드 스미스 공항',
    hubKind: 'airport',
    hubLat: -33.9399,
    hubLng: 151.1753,
    stayName: '시드니 하버 · 서큘러 키',
    stayLat: -33.8613,
    stayLng: 151.2108,
    localSpotName: '역사 락커 · Chemist Warehouse 조달',
    localLat: -33.8688,
    localLng: 151.2093,
    transitDuration: '약 10시간 20분',
  },
];

const dynamicDestinationGeoMap = new Map<
  string,
  { lat: number; lng: number; isOverseas: boolean }
>();

export function registerDynamicDestinationGeo(
  destination: string,
  coords: { lat: number; lng: number },
  isOverseas = false
): void {
  const key = destination.trim();
  if (!key || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return;
  dynamicDestinationGeoMap.set(key, {
    lat: coords.lat,
    lng: coords.lng,
    isOverseas,
  });
}

function resolveDestinationSpec(destination: string): DestinationGeoSpec {
  const normalized = destination.trim();
  const dynamic = dynamicDestinationGeoMap.get(normalized);
  if (dynamic) {
    return {
      key: normalized,
      isOverseas: dynamic.isOverseas,
      hubName: dynamic.isOverseas ? `${normalized} 국제공항 거점` : `${normalized} 주요 역·터미널`,
      hubKind: dynamic.isOverseas ? 'airport' : 'rail',
      hubLat: dynamic.lat,
      hubLng: dynamic.lng,
      stayName: `${normalized} 추천 스팟·체류 권역`,
      stayLat: Number((dynamic.lat + 0.008).toFixed(5)),
      stayLng: Number((dynamic.lng + 0.009).toFixed(5)),
      localSpotName: `${normalized} 물품보관함 · 편의점 조달`,
      localLat: Number((dynamic.lat + 0.005).toFixed(5)),
      localLng: Number((dynamic.lng + 0.006).toFixed(5)),
      transitDuration: dynamic.isOverseas ? '약 2~5시간 (항공)' : '약 2~3시간',
    };
  }

  const exact = DESTINATION_SPECS.find(
    (d) => d.key === normalized || normalized.includes(d.key) || d.key.includes(normalized)
  );
  if (exact) return exact;

  const overseasAliasMap: Array<{ keywords: string[]; targetKey: string }> = [
    { keywords: ['도쿄', '오사카', '후쿠오카', '교토', '삿포로', '나고야'], targetKey: '일본' },
    { keywords: ['다낭', '방콕', '나트랑', '푸꾸옥', '치앙마이', '발리', '싱가포르', '베트남', '태국'], targetKey: '동남아' },
    { keywords: ['파리', '런던', '로마', '바르셀로나', '스위스', '프라하', '독일'], targetKey: '유럽' },
    { keywords: ['타이베이', '대만', '홍콩', '마카오'], targetKey: '대만/홍콩/마카오' },
    { keywords: ['상하이', '베이징', '칭다오', '몽골', '울란바토르'], targetKey: '중국/몽골' },
    { keywords: ['뉴욕', 'la', '하와이', '캐나다', '밴쿠버', '미국', '샌프란시스코'], targetKey: '미주/캐나다/하와이' },
    { keywords: ['괌', '사이판'], targetKey: '괌/사이판' },
    { keywords: ['시드니', '멜버른', '호주', '뉴질랜드', '오클랜드'], targetKey: '호주/뉴질랜드' },
  ];

  const lower = normalized.toLowerCase();
  for (const alias of overseasAliasMap) {
    if (alias.keywords.some((k) => lower.includes(k))) {
      const found = DESTINATION_SPECS.find((d) => d.key === alias.targetKey);
      if (found) {
        return {
          ...found,
          key: normalized || found.key,
          stayName: `${normalized} 중심 체류 권역`,
        };
      }
    }
  }

  // Generic custom domestic fallback (e.g., 대전/포항/통영/남해 등)
  return {
    key: normalized || '국내 여행지',
    isOverseas: false,
    hubName: `${normalized || '목적지'} 주요 역·터미널`,
    hubKind: 'rail',
    hubLat: 36.3504,
    hubLng: 127.3845,
    stayName: `${normalized || '목적지'} 숙소·관광 권역`,
    stayLat: 36.3620,
    stayLng: 127.3980,
    localSpotName: `${normalized || '목적지'} 보관함 · 편의점 조달`,
    localLat: 36.3595,
    localLng: 127.3920,
    transitDuration: '약 2시간',
  };
}

function getRegulationMeta(mode: TransportModeId, constraints: StrictestConstraints | null) {
  const reg = LOCAL_REGULATION_NODES.find((r) => r.transportMode === mode) || LOCAL_REGULATION_NODES[0];
  const source = LOCAL_OFFICIAL_SOURCES.find((s) => s.id === reg.sourceId) || LOCAL_OFFICIAL_SOURCES[0];

  const isBottleneck =
    Boolean(constraints) &&
    ((constraints?.maxWeightKg !== null && reg.maxWeightKg === constraints?.maxWeightKg) ||
      (constraints?.maxSumCm !== null && reg.maxSumCm === constraints?.maxSumCm) ||
      (constraints?.maxLiquidMl !== null && reg.maxLiquidMl === constraints?.maxLiquidMl));

  const limitParts = [`${reg.maxWeightKg}kg`, `${reg.maxSumCm}cm`];
  if (reg.maxLiquidMl) limitParts.push(`액체 ${reg.maxLiquidMl}ml`);
  if (reg.maxBatteryWh) limitParts.push(`${reg.maxBatteryWh}Wh`);

  return {
    reg,
    source,
    isBottleneck,
    strictLimitBadge: limitParts.join(' · '),
  };
}

export function buildRouteMapPlan(params: {
  destination: string;
  selectedModes: TransportModeId[];
  constraints: StrictestConstraints | null;
  localConversions: LocalConversionNode[];
}): RouteMapPlan {
  const { destination, selectedModes, constraints } = params;
  const spec = resolveDestinationSpec(destination);
  const modes = selectedModes.length > 0 ? selectedModes : (['train', 'walk'] as TransportModeId[]);

  const hasFlight = modes.includes('flight');
  const hasTrain = modes.includes('train');
  const hasBus = modes.includes('bus');
  const hasShip = modes.includes('ship');
  const hasCar = modes.includes('car');
  const hasSubway = modes.includes('subway');

  // Determine Primary Trunk Transport Mode
  const primaryMode: TransportModeId = hasFlight
    ? 'flight'
    : hasShip
      ? 'ship'
      : hasTrain
        ? 'train'
        : hasBus
          ? 'bus'
          : hasCar
            ? 'car'
            : hasSubway
              ? 'subway'
              : 'walk';

  // Determine Origin Hub
  const originPoint = spec.isOverseas
    ? ORIGIN_POINTS.incheonAirport
    : primaryMode === 'flight'
      ? ORIGIN_POINTS.gimpoAirport
      : primaryMode === 'bus'
        ? ORIGIN_POINTS.expressBus
        : primaryMode === 'train'
          ? ORIGIN_POINTS.seoulStation
          : ORIGIN_POINTS.homeWalk;

  const wpStart: RouteWaypoint = {
    id: 'wp-start',
    order: 1,
    name: hasCar ? ORIGIN_POINTS.homeWalk.name : '집 앞 출발 (도보·환승)',
    roleLabel: '출발',
    kind: 'origin',
    lat: ORIGIN_POINTS.homeWalk.lat,
    lng: ORIGIN_POINTS.homeWalk.lng,
    note: '집 밖을 나서는 첫 구간부터 최소단위 하중·규격을 적용합니다.',
  };

  const wpOriginHub: RouteWaypoint = {
    id: 'wp-origin-hub',
    order: 2,
    name: originPoint.name,
    roleLabel: '출발 거점',
    kind: 'hub',
    lat: originPoint.lat,
    lng: originPoint.lng,
    note: hasFlight
      ? '기내 보안검색(국제선 액체 100ml·배터리 1인 2개/160Wh 이하) 및 수하물 참고 체크 포인트'
      : '승차 전 상단 선반(38cm)·차내 반입 규격 최종 점검 거점',
  };

  const wpDestHub: RouteWaypoint = {
    id: 'wp-dest-hub',
    order: 3,
    name: spec.hubName,
    roleLabel: '도착 거점',
    kind: 'hub',
    lat: spec.hubLat,
    lng: spec.hubLng,
    note: `${spec.key} 도착 후 물품보관함·당일 짐배송 전환 가능 거점`,
  };

  const wpStay: RouteWaypoint = {
    id: 'wp-stay',
    order: 4,
    name: spec.stayName,
    roleLabel: '최종 목적지',
    kind: 'destination',
    lat: spec.stayLat,
    lng: spec.stayLng,
    note: spec.localSpotName,
  };

  const wpLocal: RouteWaypoint = {
    id: 'wp-local',
    order: 5,
    name: spec.localSpotName,
    roleLabel: '현지 조달 핀',
    kind: 'local',
    lat: spec.localLat,
    lng: spec.localLng,
    note: '무거운 액체류·여분 짐을 빼고 현지 구매/보관으로 무게를 절감하는 포인트',
  };

  const legs: RouteLeg[] = [];
  const waypoints: RouteWaypoint[] = [];

  if (primaryMode === 'car') {
    // Direct drive from origin to stay + local procurement stop
    const stayOrder = 2;
    const localOrder = 3;
    const stayWp = { ...wpStay, order: stayOrder };
    const localWp = { ...wpLocal, order: localOrder };
    waypoints.push(wpStart, stayWp, localWp);

    const carMeta = getRegulationMeta('car', constraints);
    legs.push({
      id: 'leg-car-trunk',
      order: 1,
      from: wpStart,
      to: stayWp,
      mode: 'car',
      modeLabel: MODE_SHORT.car,
      durationHint: spec.transitDuration,
      ruleHeadline: carMeta.reg.title,
      strictLimitBadge: carMeta.strictLimitBadge,
      legalNote: carMeta.reg.legalNote || '',
      sourceName: carMeta.source.name,
      sourceUrl: carMeta.source.url,
      colorHex: MODE_COLORS.car,
      dashed: false,
      isBottleneck: carMeta.isBottleneck,
    });

    const localLastMode: TransportModeId = modes.includes('walk') ? 'walk' : 'car';
    const lastMeta = getRegulationMeta(localLastMode, constraints);
    legs.push({
      id: 'leg-local-last',
      order: 2,
      from: stayWp,
      to: localWp,
      mode: localLastMode,
      modeLabel: `${MODE_SHORT[localLastMode]} (현지 조달)`,
      durationHint: '도보 5~10분',
      ruleHeadline: lastMeta.reg.title,
      strictLimitBadge: lastMeta.strictLimitBadge,
      legalNote: '부피 큰 소모품은 현지 편의점·마트 조달로 트렁크 적재 절감',
      sourceName: lastMeta.source.name,
      sourceUrl: lastMeta.source.url,
      colorHex: MODE_COLORS[localLastMode],
      dashed: localLastMode === 'walk',
      isBottleneck: lastMeta.isBottleneck,
    });
  } else {
    // Multi-leg: Access (Walk/Subway) -> Trunk (Flight/Train/Bus/Ship) -> Egress + Local
    const accessMode: TransportModeId = hasSubway ? 'subway' : 'walk';
    const accessMeta = getRegulationMeta(accessMode, constraints);
    const trunkMeta = getRegulationMeta(primaryMode, constraints);
    const egressMode: TransportModeId = modes.includes('walk')
      ? 'walk'
      : hasSubway
        ? 'subway'
        : hasCar
          ? 'car'
          : 'bus';
    const egressMeta = getRegulationMeta(egressMode, constraints);

    waypoints.push(wpStart, wpOriginHub, wpDestHub, wpStay, wpLocal);

    legs.push({
      id: 'leg-access',
      order: 1,
      from: wpStart,
      to: wpOriginHub,
      mode: accessMode,
      modeLabel: `${MODE_SHORT[accessMode]} 환승`,
      durationHint: '약 25~40분',
      ruleHeadline: accessMeta.reg.title,
      strictLimitBadge: accessMeta.strictLimitBadge,
      legalNote: accessMeta.reg.legalNote || '',
      sourceName: accessMeta.source.name,
      sourceUrl: accessMeta.source.url,
      colorHex: MODE_COLORS[accessMode],
      dashed: accessMode === 'walk',
      isBottleneck: accessMeta.isBottleneck,
    });

    legs.push({
      id: 'leg-trunk',
      order: 2,
      from: wpOriginHub,
      to: wpDestHub,
      mode: primaryMode,
      modeLabel: MODE_SHORT[primaryMode],
      durationHint: spec.transitDuration,
      ruleHeadline: trunkMeta.reg.title,
      strictLimitBadge: trunkMeta.strictLimitBadge,
      legalNote: trunkMeta.reg.legalNote || '',
      sourceName: trunkMeta.source.name,
      sourceUrl: trunkMeta.source.url,
      colorHex: MODE_COLORS[primaryMode],
      dashed: primaryMode === 'flight',
      isBottleneck: trunkMeta.isBottleneck,
    });

    legs.push({
      id: 'leg-egress',
      order: 3,
      from: wpDestHub,
      to: wpStay,
      mode: egressMode,
      modeLabel: `현지 ${MODE_SHORT[egressMode]} 이동`,
      durationHint: '약 20~35분',
      ruleHeadline: egressMeta.reg.title,
      strictLimitBadge: egressMeta.strictLimitBadge,
      legalNote: egressMeta.reg.legalNote || '',
      sourceName: egressMeta.source.name,
      sourceUrl: egressMeta.source.url,
      colorHex: MODE_COLORS[egressMode],
      dashed: egressMode === 'walk',
      isBottleneck: egressMeta.isBottleneck,
    });

    const walkMeta = getRegulationMeta('walk', constraints);
    legs.push({
      id: 'leg-local-spot',
      order: 4,
      from: wpStay,
      to: wpLocal,
      mode: 'walk',
      modeLabel: '현지 조달·보관 거점',
      durationHint: '도보 5분 내외',
      ruleHeadline: '액체류·여벌짐 현지 조달로 짐 경량화',
      strictLimitBadge: '최대 1.5~3.4kg 감량',
      legalNote: '숙소·도착역 인근 편의점·물품보관함 활용 시 병목 구간 통과가 쉬워집니다.',
      sourceName: walkMeta.source.name,
      sourceUrl: walkMeta.source.url,
      colorHex: '#10b981',
      dashed: true,
      isBottleneck: false,
    });
  }

  const kakaoOrigin = encodeURIComponent(originPoint.name);
  const kakaoDest = encodeURIComponent(spec.stayName);
  const kakaoDirectionsUrl = `https://map.kakao.com/link/by/traffic/${kakaoOrigin},${originPoint.lat},${originPoint.lng}/${kakaoDest},${spec.stayLat},${spec.stayLng}`;

  const googleOrigin = encodeURIComponent(`${originPoint.lat},${originPoint.lng}`);
  const googleDest = encodeURIComponent(`${spec.stayLat},${spec.stayLng}`);
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${googleOrigin}&destination=${googleDest}&travelmode=transit`;

  return {
    destinationLabel: spec.key,
    isOverseas: spec.isOverseas,
    waypoints,
    legs,
    kakaoDirectionsUrl,
    googleMapsUrl,
    localSpotName: spec.localSpotName,
  };
}
