# SPEC — 집밖은여행 (`jibak-eun-travel`) 기술 명세서

- **문서 버전**: v1.1
- **최종 업데이트**: 2026-12-13
- **대상 스택**: React 19 · TypeScript · Vite 8 · Tailwind CSS v4 · Express · Firebase · Vercel

---

## 1. 시스템 아키텍처

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ Client (React 19 + Vite 8 + Tailwind v4)                                   │
│  ├─ App.tsx (상태 허브: 이동수단, tripContext, 체크리스트, 장바구니, 일일추천) │
│  ├─ TransportContextBar / DynamicHeroSection                               │
│  ├─ Main Workspace: ChatbotWorkspace ↔ RouteMapPanel (Kakao / Leaflet)     │
│  ├─ SummarySidePanel (테트리스 적재율 게이지 · 3분할 체크리스트)               │
│  ├─ DailyTrendsStrip (하단 보조 추천 섹션 → 원클릭으로 메인 워크스페이스 연동)  │
│  └─ CatalogSection / CheckoutModal / MyPageModal / AdminConsole            │
└───────────────┬─────────────────────────────────────────┬──────────────────┘
                │ /api/* (JSON)                           │ Firebase Client SDK
                ▼                                         ▼
┌───────────────────────────────────────────┐   ┌────────────────────────────┐
│ Express API (`server/app.ts`)             │   │ Firebase Auth & Firestore  │
│  ├─ local: `server.ts` (포트 3000 + Vite) │   │  ├─ /orders/{orderId}      │
│  ├─ prod : `api/index.ts` (Vercel Fn)     │   │  ├─ /inquiries/{inquiryId} │
│  ├─ knowledgeGraph.ts (규정/카탈로그/RAG) │   │  └─ /checklists/{id}       │
│  └─ dailyTrends.ts (Single-Flight 수집기) │   └────────────────────────────┘
└───────┬──────────────────────────┬────────┘
        │                          │
        ▼                          ▼
┌──────────────────────┐  ┌──────────────────────────────────────────────────┐
│ Gemini API           │  │ Daily Trend Sources (429-Free Pipeline)          │
│ · gemini-4-hydrogen  │  │ · 한국관광공사 GW (KorService2 → KorService1)      │
│ · Structured JSON    │  │ · 한국관광공사 여행가이드북 (odcloud 15123631/v1)   │
└──────────────────────┘  │ · Google News Korea RSS (여행사/방송 기사 원문)     │
                          └──────────────────────────────────────────────────┘
```

---

## 2. API 엔드포인트 명세 (`server/app.ts`)

### 2.1 공개 API
| Method | Path | 설명 | 캐시 / 비고 |
| --- | --- | --- | --- |
| `GET` | `/api/health` | 서버 상태 확인 | JSON `{ ok, service, timestamp }` |
| `GET` | `/api/store/bootstrap` | 상품, 배너, 히어로 슬라이드, 프리셋, 점호 항목, 초기 규정/출처 조회 | 앱 초기 부트스트랩 |
| `GET` | `/api/trends/daily` | 일일 추천 여행지 스냅샷 조회 (`DailyTrendSnapshot`) | `s-maxage=21600, stale-while-revalidate=43200` |
| `GET` | `/api/cron/daily-trends` | 일일 추천 강제 갱신 크론 엔드포인트 | `vercel.json` `0 21 * * *` (06:00 KST), 선택적 `CRON_SECRET` Bearer 검증 |
| `POST` | `/api/graph/constraints` | 선택된 `modes` 기반 최소단위 규정 및 상품 적합성 재계산 | `{ modes: TransportModeId[] }` |
| `POST` | `/api/chat` | 지식 그래프 + 카탈로그 그라운딩 AI 상담 응답 | Gemini Structured JSON |
| `POST` | `/api/events/track` | 클릭·진단·현지조달·일일추천 선택 이벤트 기록 | 메모리 `storeRuntime` |

### 2.2 관리자 API (`#admin-console`)
- 인증: Stateless HMAC-SHA256 서명 토큰 (`Authorization: Bearer <token>`, TTL 8시간)
- `GET /api/admin/auth/status`, `POST /api/admin/auth/setup`, `POST /api/admin/auth/login`, `POST /api/admin/auth/logout`
- 보호 라우트 (`requireAdmin`):
  - `GET /api/admin/dashboard`
  - `POST /api/admin/products`, `PATCH /api/admin/products/:id`, `DELETE /api/admin/products/:id`
  - `POST /api/admin/banners`, `PATCH /api/admin/banners/:id`
  - `POST /api/admin/hero-slides`, `PATCH /api/admin/hero-slides/:id`, `DELETE /api/admin/hero-slides/:id`
  - `PATCH /api/admin/automations/:id`, `PATCH /api/admin/actions/:id`
  - `POST /api/admin/trends/refresh` — 일일 추천 3대 소스 강제 재수집 및 `DailyTrendSnapshot` 반환
  - `POST /api/admin/copilot` — 실시간 운영 스냅샷 기반 AI 비서 질의

---

## 3. 일일 추천 파이프라인 명세 (`server/dailyTrends.ts`)

### 3.1 외부 소스 연동
1. **한국관광공사 `국문 관광정보 서비스_GW`** (`TOUR_API_KEY`):
   - `KorService2` (`searchFestival2`, `areaBasedList2`) 우선 호출
   - 응답 오류 시 `KorService1` (`searchFestival1`, `areaBasedList1`) 자동 폴백
   - 인증키에 `%XX` 인코딩 패턴이 있으면 재인코딩을 생략하고, 평문(`Decoding`)이면 `encodeURIComponent()` 적용
   - 일일 한도 초과 코드(`22` / `LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS`) 수신 시 즉시 재시도 중단
2. **`한국관광공사_여행가이드북정보`** (`TOUR_API_KEY`):
   - 엔드포인트: `https://api.odcloud.kr/api/15123631/v1/uddi:33264f0a-158f-4a5d-95cd-99c740c8a097`
   - 24시간 메모리·`/tmp` 인덱스 캐시 후 국내 추천 항목의 `destination`과 `시_군_구`/`시_도`/`제목` 매칭
3. **Google News Korea RSS** (키 불필요):
   - 여행사 프로모션(`when:60d`), TV/방송 여행지(`when:90d`) RSS XML 파싱
   - `DESTINATION_CATALOG` 도시/국가 사전을 통한 결정론적 좌표·기본 이동수단·추천 일정 매핑

### 3.2 캐시 및 무결성 정책
- **캐시 계층**: 인메모리 캐시(6시간 TTL) + `/tmp/jibak_daily_trends_v2.json` + HTTP `Cache-Control: public, s-maxage=21600, stale-while-revalidate=43200` + 동시 요청 **single-flight 잠금**
- **검증 필터(Zero-Fake-Data)**: `sourceName`, `destination`, 유효한 `http(s)` `sourceUrl`이 없는 항목은 폐기
- **장애 보존**: 신규 수집 결과가 0건이고 이전 검증 스냅샷이 존재하면 `snapshotMode: 'stale-preserved'`로 기존 데이터 유지
- **핵심 타입 (`src/types/domain.ts`)**: `DailyTrendSnapshot`, `DailyTrendItem`, `DailyTrendCategory`, `DailyTrendSourceHealthItem`

---

## 4. 규정 엔진 및 실지도 연동

- **단일 판정 함수 (`evaluateProductUnified`)**: 채팅 추천 카드, 카탈로그, 용량 게이지, 영수증 모달이 동일한 규격/무게/액체/배터리 판정 로직을 공유한다.
- **동적 좌표 등록 (`src/lib/routeMapEngine.ts`)**:
  - `registerDynamicDestinationGeo(destination, { lat, lng }, isOverseas)`로 일일 추천 좌표를 등록하면, 기본 목록에 없는 국내·해외 지역도 `buildRouteMapPlan()`이 해당 중심 좌표와 허브/현지조달 거점을 생성한다.
- **하이브리드 지도 렌더링 (`src/components/RouteMapPanel.tsx`)**:
  - 국내 + `VITE_KAKAO_MAP_APP_KEY` 존재 → Kakao Maps JS SDK
  - 해외 또는 키 미설정/로드 실패 → Leaflet + OpenStreetMap 자동 폴백

---

## 5. Firestore 데이터 모델 & 보안 규칙

정본: `firebase-blueprint.json`, `firestore.rules` (기본 deny-all 정책)

| 컬렉션 | 주요 필드 | 접근 권한 |
| --- | --- | --- |
| `/orders/{orderId}` | `userId`, `buyerName`, `buyerEmail`, `departureDate`, `paymentMethod`, 배송지 필드, `items`(최대 15), `totalAmount`, `shippingStatus`, `courier`, `trackingNumber`, `createdAt`, `updatedAt` | 본인 조회/생성(`결제완료`), 관리자 전체 조회 및 송장 필드 업데이트 |
| `/inquiries/{inquiryId}` | `userId`, `userEmail`, `orderId?`, `category`, `subject`, `message`, `status`, `createdAt`, `updatedAt` | 본인 조회/생성(`답변 대기`), 관리자 답변 상태 업데이트 |
| `/checklists/{checklistId}` | `userId`, `title`, `destination`, `duration`, `theme`, `companion`, `transportModes`, `haveItems`, `buyItems`, `localItems`, `carrierType`, `loadPercent`, `createdAt`, `updatedAt` | 본인 전용 CRUD |

- 관리자 이메일 검증: `isAdmin()` (`request.auth.token.email_verified == true` 및 허용 이메일 또는 `/admins/{uid}` 문서 존재)
- **주의**: `firebase-admin` 패키지는 사용하지 않는다.

---

## 6. 배포 및 스케줄링 (`vercel.json`)

```json
{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "crons": [
    {
      "path": "/api/cron/daily-trends",
      "schedule": "0 21 * * *"
    }
  ],
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api/index" },
    { "source": "/((?!api/).*)", "destination": "/index.html" }
  ]
}
```

- `0 21 * * *` (UTC) = 매일 **오전 06:00 (KST)** 자동 갱신 실행.
