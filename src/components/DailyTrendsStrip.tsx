import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  MapPin,
  Newspaper,
  Tv,
  AlertCircle,
} from 'lucide-react';
import type {
  DailyTrendCategory,
  DailyTrendItem,
  DailyTrendSnapshot,
} from '../types/domain';

interface DailyTrendsStripProps {
  snapshot: DailyTrendSnapshot | null;
  loading: boolean;
  error: string | null;
  activeDestination: string;
  onSelectTrend: (item: DailyTrendItem) => void;
}

const FILTER_TABS: Array<{
  id: 'all' | DailyTrendCategory;
  label: string;
}> = [
  { id: 'all', label: '전체' },
  { id: 'festival_spot', label: '축제·관광지(공사)' },
  { id: 'agency_deal', label: '여행사 뉴스' },
  { id: 'tv_broadcast', label: '방송·TV 화제' },
];

const CATEGORY_LABEL: Record<DailyTrendCategory, string> = {
  festival_spot: '관광공사 GW',
  agency_deal: '여행사 추천',
  tv_broadcast: 'TV·방송 화제',
};

export const DailyTrendsStrip: React.FC<DailyTrendsStripProps> = ({
  snapshot,
  loading,
  error,
  activeDestination,
  onSelectTrend,
}) => {
  const [filter, setFilter] = useState<'all' | DailyTrendCategory>('all');
  const [expanded, setExpanded] = useState(false);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});

  const filteredItems = useMemo(() => {
    if (!snapshot?.items) return [];
    if (filter === 'all') return snapshot.items;
    return snapshot.items.filter((it) => it.category === filter);
  }, [snapshot, filter]);

  const counts = useMemo(() => {
    const base = { all: 0, festival_spot: 0, agency_deal: 0, tv_broadcast: 0 };
    if (!snapshot?.items) return base;
    base.all = snapshot.items.length;
    snapshot.items.forEach((it) => {
      base[it.category] += 1;
    });
    return base;
  }, [snapshot]);

  const tourKeyMissing = snapshot?.sourceHealth.tourApi.status === 'missing_key';
  const showEmptyNotice = !loading && filteredItems.length === 0;
  const visibleItems = expanded ? filteredItems.slice(0, 6) : filteredItems.slice(0, 3);

  return (
    <section
      aria-label="일일 추천 여행지 빠른 연동 섹션"
      className="mx-auto max-w-7xl px-4 sm:px-6 pb-8"
    >
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
        {/* Compact Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Compass className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
              <h2 className="text-sm font-bold text-[var(--text-primary)] tracking-tight">
                오늘의 추천 여행지 → 규정·체크리스트 바로 적용
              </h2>
              {snapshot?.dateKst && (
                <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                  · {snapshot.dateKst} 기준
                  {snapshot.snapshotMode === 'stale-preserved' ? ' (이전 검증 캐시)' : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              목적지를 선택하면 위 AI 컨시어지·교통 최소규정·이동경로 실지도·3분할 체크리스트에 즉시 반영됩니다.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="일일 추천 카테고리 필터"
            className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5 shrink-0"
          >
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              const count = counts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                      : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`ml-1 font-mono-num text-[11px] ${
                      active ? 'text-white/85' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Honest Source Notice */}
        {tourKeyMissing && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-[var(--status-warn)] shrink-0" />
            <span>
              <code className="font-mono-num font-semibold text-[var(--text-primary)]">TOUR_API_KEY</code> 미설정으로 현재는 무료 Google News RSS 검증 기사만 표시 중이며, 키 등록 시 한국관광공사 축제·가이드북이 자동 연동됩니다.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-[var(--status-danger)] flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2 animate-pulse"
              >
                <div className="h-3 w-2/5 rounded bg-[var(--bg-subtle)]" />
                <div className="h-4 w-full rounded bg-[var(--bg-subtle)]" />
                <div className="h-6 w-1/2 rounded bg-[var(--bg-subtle)]" />
              </div>
            ))}
          </div>
        )}

        {/* Honest Empty State */}
        {showEmptyNotice && !error && (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-4 text-center text-xs text-[var(--text-muted)]">
            {filter === 'festival_spot' && tourKeyMissing
              ? 'TOUR_API_KEY가 등록되면 한국관광공사 진행 중 축제·관광지 항목이 이 탭에 자동으로 채워집니다.'
              : '현재 선택한 카테고리에서 검증된 원문 링크가 있는 추천 항목이 없습니다.'}
          </div>
        )}

        {/* Compact 3-Column Row */}
        {!loading && visibleItems.length > 0 && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {visibleItems.map((item) => {
                const isSelected = activeDestination === item.destination;
                const showThumb = Boolean(item.imageUrl) && !brokenImageIds[item.id];
                const CategoryIcon =
                  item.category === 'festival_spot'
                    ? Calendar
                    : item.category === 'tv_broadcast'
                    ? Tv
                    : Newspaper;

                return (
                  <article
                    key={item.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)]/40'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {showThumb && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          onError={() =>
                            setBrokenImageIds((prev) => ({ ...prev, [item.id]: true }))
                          }
                          className="w-14 h-14 rounded-lg object-cover shrink-0 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                        />
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand-primary)] truncate">
                            <CategoryIcon className="w-3 h-3 shrink-0" />
                            <span>{item.destination}</span>
                            <span className="text-[var(--text-muted)] font-normal">
                              · {CATEGORY_LABEL[item.category]}
                            </span>
                          </span>
                          <span className="font-mono-num shrink-0">
                            {item.regionScope === 'domestic' ? '국내' : '해외'}
                          </span>
                        </div>

                        <h3 className="text-xs font-bold text-[var(--text-primary)] leading-snug line-clamp-2">
                          {item.title}
                        </h3>

                        <div className="text-[11px] text-[var(--text-muted)] font-mono-num truncate">
                          {item.sourceName} · {item.publishedOrPeriodLabel}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => onSelectTrend(item)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? 'bg-[var(--brand-accent)] text-white'
                            : 'bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]'
                        }`}
                      >
                        <MapPin className="w-3 h-3" />
                        <span>{isSelected ? '플랜 적용중' : '규정·지도 적용'}</span>
                      </button>

                      <div className="flex items-center gap-2 text-[11px] font-medium shrink-0">
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[var(--text-secondary)] hover:text-[var(--brand-primary)] hover:underline whitespace-nowrap"
                        >
                          <span>원문</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        {item.guidebookUrl && (
                          <a
                            href={item.guidebookUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={item.guidebookTitle || '한국관광공사 공식 가이드북'}
                            className="inline-flex items-center gap-0.5 text-[var(--brand-accent)] hover:underline whitespace-nowrap"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>가이드북</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {filteredItems.length > 3 && (
              <div className="flex justify-center pt-0.5">
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <span>
                    {expanded
                      ? '접기 (3건만 보기)'
                      : `추천 여행지 더보기 (${Math.min(6, filteredItems.length) - 3}건)`}
                  </span>
                  {expanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
