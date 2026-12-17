# AGENTS.md — 집밖은여행 (`jibak-eun-travel`)

본 문서는 AI 코딩 에이전트 및 협업 개발자가 **집밖은여행 (`jibak-eun-travel`)** 저장소를 안전하고 일관되게 수정·확장하기 위한 작업 지침서입니다.

---

## 1. 프로젝트 정체성 및 핵심 목적

- **서비스명**: 집밖은여행 (`jibak-eun-travel`)
- **핵심 도메인**: 지식 그래프(Knowledge Graph) + RAG 기반 **최소단위 교통·수하물 규정 검증 AI 트래블 컨시어지 & 스마트 패킹 스토어프론트**
- **성격**: 개인 포트폴리오 및 AI·풀스택 역량 시연용 웹 애플리케이션 (실제 상용 결제·실물 배송 없음)
- **메인 UX 우선순위**:
  1. **메인 워크스페이스**: AI 컨시어지 대화 ↔ 이동경로·규정 실지도 + 우측 테트리스 용량 게이지·3분할 체크리스트
  2. **보조 섹션**: 일일 추천 여행지 연동 섹션(`DailyTrendsStrip`)은 **메인 서비스가 아니라 메인 워크스페이스로 목적지를 공급하는 보조 섹션**으로 유지한다.

---

## 2. 문서 체계 (Source of Truth)

작업 전 아래 문서를 먼저 확인하고, 기능·API·환경 변수 변경 시 함께 최신화합니다.

| 문서 | 역할 |
| --- | --- |
| `README.md` | 프로젝트 소개, 로컬 실행, Vercel 배포 가이드, 문서 인덱스 |
| `docs/PRD.md` | 제품 요구사항, 사용자 여정, v1.1 기능 범위, 완료 기준 |
| `docs/SPEC.md` | 기술 아키텍처, API 계약, 캐싱·폴백, Firestore 스키마·보안 규칙 |
| `docs/PLANNING_ROADMAP.md` | 완료 이력 및 추후 업데이트 백로그 (`P2`~`P4`) |
| `firebase-blueprint.json` / `firestore.rules` | Cloud Firestore 데이터 모델 및 보안 규칙 정본 |

---

## 3. 자주 쓰는 명령어

```bash
npm install        # 의존성 설치
npm run dev        # 통합 개발 서버 실행 (Express + Vite 미들웨어, 포트 3000)
npm run lint       # TypeScript 타입 검사 (tsc --noEmit)
npm run build      # Vite 프로덕션 빌드 (dist/)
```

- 개발 서버는 항상 **포트 3000** (`server.ts`)을 사용합니다.
- 백엔드 라우트를 추가·수정할 때는 **`server/app.ts`** 에 작성합니다(`vite.config.ts`에 Express 마운트 금지).
- Vercel 서버리스 엔트리포인트는 `api/index.ts`이며 `server/app.ts`의 `createApiApp()`을 export합니다.

---

## 4. 절대 준수 원칙 (Guardrails)

### 4.1 Fact-First & Zero-Fake-Data
- **교통·수하물 규정**: `server/knowledgeGraph.ts`와 `src/lib/localRagEngine.ts`에 등록된 공식 기준(`kg`, `cm`, `ml`, `Wh`, 법령 조항)만 인용합니다.
- **일일 추천 여행지 (`server/dailyTrends.ts`)**:
  - 실제 검증 가능한 `sourceName`과 유효한 `http(s)` `sourceUrl`이 있는 항목만 반환합니다.
  - `TOUR_API_KEY` 미설정 또는 외부 API 장애 시 **임의의 모의 축제·뉴스·언론사 데이터를 절대 생성하지 않습니다.**
  - 대신 `sourceHealth` 상태를 정직하게 반환하고, 이전 검증 스냅샷이 있으면 `snapshotMode: 'stale-preserved'`로 보존합니다.
- **할당량 보호**: 일일 추천 파이프라인은 Gemini Google Search Grounding을 사용하지 않으며, 한국관광공사 GW(`KorService2` → `KorService1` 자동 폴백) + `여행가이드북정보`(`15123631/v1`) + Google News Korea RSS 조합과 다층 캐시(메모리 + `/tmp` + CDN `s-maxage=21600` + single-flight)로 429·쿼터 초과를 방지합니다.

### 4.2 환경 변수 및 보안
- `.env`는 절대 커밋하지 않습니다. 키 템플릿은 `.env.example`에만 기록합니다.
- **미사용 변수 금지**: 코드에서 참조하지 않는 환경 변수(예: 과거 `ADMIN_CONSOLE_PASSCODE`)는 `.env.example`에 남겨두지 않습니다.
- **API 키 노출 금지**: `GEMINI_API_KEY`, `TOUR_API_KEY`, `SESSION_SECRET`은 서버(`server/*`)에서만 읽습니다. 브라우저용 키는 `VITE_` 접두사(`VITE_KAKAO_MAP_APP_KEY`)만 사용합니다.
- **Firebase Admin SDK 금지**: 현재 프로젝트 환경에서는 `firebase-admin`을 추가하지 않으며, 주문·문의·체크리스트 영속화는 클라이언트 Firebase SDK + `firestore.rules`로 처리합니다.
- **관리자 콘솔(`#admin-console`)**: 포트폴리오 시연용으로 아무 번호 입력만으로 입장하도록 의도적으로 설계되어 있습니다. 토큰은 메모리 상태에만 보관하고 `localStorage`/`sessionStorage`에 저장하지 않습니다.

### 4.3 프론트엔드·디자인 규칙
- **스타일링**: Tailwind CSS v4 (`@import "tailwindcss";`)와 `src/index.css`의 디자인 토큰(`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--text-primary`, `--brand-primary`, `--brand-accent`, `--border-subtle`)을 재사용합니다. 라이트/다크 테마를 모두 깨뜨리지 않습니다.
- **단일 판정 원칙(SSOT)**: 상품 적합성(`규정적합 / 규정주의 / 규격초과`)은 반드시 `evaluateProductUnified()` 함수를 통해 계산합니다.
- **동적 지도 좌표**: 일일 추천에서 선택된 지역은 `registerDynamicDestinationGeo()`로 `src/lib/routeMapEngine.ts`에 등록해 미등록 도시도 정확한 위경도로 렌더링합니다.

---

## 5. 환경 변수 레퍼런스

| 변수명 | 범위 | 필수 여부 | 용도 |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Server | 필수 | `/api/chat`, `/api/admin/copilot` Gemini 호출 |
| `TOUR_API_KEY` | Server | 권장 | 공공데이터포털 일반 인증키(`Decoding` 권장) — 관광공사 GW & 가이드북 |
| `VITE_KAKAO_MAP_APP_KEY` | Client | 권장 | 국내 이동경로 카카오맵 JS SDK 렌더링 (미설정 시 Leaflet/OSM 폴백) |
| `SESSION_SECRET` | Server | 권장 | `#admin-console` HMAC 세션 서명 키 |
| `CRON_SECRET` | Server | 선택 | `/api/cron/daily-trends` Vercel Cron 보호 토큰 |
| `APP_URL` | Server | 자동 | 런타임 호스트 URL |

---

## 6. 변경 후 검증 체크리스트

1. `npm run lint` (`tsc --noEmit`) 통과 확인
2. `npm run build` (`vite build`) 성공 확인
3. API 수정 시 로컬 포트 3000에서 `curl`로 JSON 응답 확인 (특히 `/api/health`, `/api/trends/daily`)
4. 관련 문서(`README.md`, `docs/PRD.md`, `docs/SPEC.md`, `docs/PLANNING_ROADMAP.md`) 동기화 여부 점검

## 7. Git 및 GitHub 작업 규칙

- `main`에 직접 커밋하거나 push하지 않습니다. 모든 변경은 작업 브랜치와 Pull Request를 통해 반영합니다.
- 작업 시작 시 목적에 맞는 브랜치를 만들고, 구현·검증 후 사용자의 push 승인을 받은 뒤 원격에 push합니다.
  ```bash
  git switch -c <type>/<short-topic>
  git push -u origin <branch>
  gh pr create --base main --fill
  ```
- PR merge는 사용자가 직접 수행합니다. 에이전트는 PR 생성과 상태 보고까지만 담당합니다.
- merge된 것을 확인한 뒤에만 브랜치를 정리합니다. 정리 순서는 `main` 전환, `origin/main` fast-forward 동기화, 원격 브랜치 삭제, 로컬 브랜치 삭제입니다.
- push 전에는 현재 브랜치와 원격 대상, GitHub 인증 계정을 확인합니다. 인증 계정 전환이 필요하면 `cosohotmas` 계정으로 전환한 뒤 push하고, 작업 후 원래 계정으로 복귀합니다.
- `git reset --hard`, `git clean -f`, force push처럼 복구가 어려운 명령은 사용자의 별도 확인 없이 실행하지 않습니다.
- 커밋 메시지와 PR 본문에는 도구·모델 사용 흔적을 남기지 않으며, 비밀키·토큰·실제 환경변수 값을 기록하지 않습니다.
