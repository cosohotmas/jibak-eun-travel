import React, { useEffect, useState } from 'react';
import { ExternalLink, ShieldCheck, AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { FactCitation } from '../types/domain';
import { getEvidenceByModes, isEvidenceStale } from '../lib/regulationEvidence';

interface FactCitationFooterProps {
  citations: FactCitation[];
  uncertaintyNotice?: boolean;
  onSourceClick?: (sourceName: string, url: string) => void;
}

function getSourceBadge(c: FactCitation): { label: string; className: string } {
  if (c.sourceType === 'law_snapshot') {
    if (c.liveStatus === 'live') {
      return {
        label: '법령 정보 확인(수치 미검증), 실시간 조회',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      };
    }
    if (c.liveStatus === 'error') {
      return {
        label: '법령 정보 확인(수치 미검증), 오류',
        className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      };
    }
    return {
      label: c.liveMessage || '법령 정보 확인(수치 미검증), 2026-12-14 스냅샷',
      className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    };
  }
  if (c.sourceType === 'safety_guideline') {
    return {
      label: '일반 권고(비법정)',
      className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
    };
  }
  return {
    label: '수동 입력, 원문 확인필요',
    className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  };
}

function getEvidenceBadge(c: FactCitation): { label: string; className: string; stale: boolean } | null {
  if (!c.mode) return null;
  const records = getEvidenceByModes([c.mode]);
  if (records.length === 0) return null;

  const allVerified = records.every((r) => r.status === 'verified');
  const stale = records.some((r) => isEvidenceStale(r.checkedAt));
  if (allVerified) {
    return {
      label: '검증됨',
      className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      stale,
    };
  }
  return {
    label: '기준 미검증',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    stale,
  };
}

function getSourceExplanation(c: FactCitation, evidenceLabel: string | null): string {
  if (evidenceLabel === '검증됨') {
    return '등록된 기준의 원문·수치 대조가 완료된 상태입니다. 실제 운송사의 최신 운송조건이 바뀌었을 가능성까지 의미하는 것은 아닙니다.';
  }
  if (c.sourceType === 'law_snapshot') {
    return '법령 또는 행정규칙의 존재와 시행 정보를 확인한 스냅샷입니다. 표시된 수치가 원문과 대조되지 않았을 수 있으므로 확정 기준으로 단정하지 않습니다.';
  }
  if (c.sourceType === 'safety_guideline') {
    return '법적 의무가 아닌 안전·여행 일반 권고입니다. 여행자의 상황과 현장 안내를 함께 확인하세요.';
  }
  return '운송약관 또는 안내 원문을 수동으로 등록한 기준입니다. 선사·항공사·노선별 차이가 있을 수 있어 출발 전 원문 확인이 필요합니다.';
}

export const FactCitationFooter: React.FC<FactCitationFooterProps> = ({
  citations,
  uncertaintyNotice,
  onSourceClick,
}) => {
  const [selectedCitation, setSelectedCitation] = useState<FactCitation | null>(null);

  useEffect(() => {
    if (!selectedCitation) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedCitation(null);
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedCitation]);

  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
      {uncertaintyNotice && (
        <div className="mb-2 flex items-start gap-2 rounded-lg bg-amber-500/10 px-2.5 py-2 text-[var(--status-warn)]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            등록되지 않은 개별 항공사·특수 운송 조건은 임의로 추측하지 않으며, 등록된 기준 범위만 안내했습니다. 탑승 전 운송사 원문을 반드시 확인해 주세요.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <div className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
          <span>참고 출처 · 확인일</span>
        </div>
        <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
          조회: {citations[0].fetchedAt}
        </span>
      </div>

      <div className="space-y-1.5">
        {citations.map((c) => {
          const badge = getSourceBadge(c);
          const evidenceBadge = getEvidenceBadge(c);
          return (
            <div key={c.sourceName} className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] leading-snug">
                <span className={`px-1.5 py-0.5 rounded font-medium text-[10px] ${badge.className}`}>
                  {badge.label}
                </span>
                {evidenceBadge && (
                  <span className={`px-1.5 py-0.5 rounded font-medium text-[10px] ${evidenceBadge.className}`}>
                    {evidenceBadge.label}
                  </span>
                )}
                {evidenceBadge?.stale && (
                  <span className="px-1.5 py-0.5 rounded font-medium text-[10px] bg-rose-500/15 text-rose-700 dark:text-rose-300">
                    stale(90일 초과)
                  </span>
                )}
                <span>
                  {c.sourceName} · {c.effectiveDate ? `시행일 ${c.effectiveDate}` : `확인일 ${c.verifiedDate}`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCitation(c)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--brand-primary)] transition hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
                  aria-label={`${c.sourceName} 상세 설명 보기`}
                >
                  <Info className="h-3 w-3" />
                  자세히
                </button>
                {c.url ? (
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onSourceClick?.(c.sourceName, c.url)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--brand-primary)] hover:underline"
                  >
                    {c.sourceType === 'law_snapshot' ? '법령 메타데이터' : '원문 확인'}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">원문 링크 확인필요</span>
                )}
                {c.extraLinks?.map((extra) => (
                  <a
                    key={extra.url}
                    href={extra.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onSourceClick?.(`${c.sourceName} - ${extra.label}`, extra.url)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--brand-primary)] hover:underline"
                  >
                    {extra.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-2 pt-1.5 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
        {citations[0].advisoryText}
      </p>

      {selectedCitation && (() => {
        const selectedBadge = getEvidenceBadge(selectedCitation);
        const sourceBadge = getSourceBadge(selectedCitation);
        return (
          <div
            className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedCitation(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="citation-detail-title"
              className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl sm:max-w-xl sm:rounded-3xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[var(--brand-accent)]">
                    <ShieldCheck className="h-4 w-4" />
                    출처 상세 설명
                  </div>
                  <h2 id="citation-detail-title" className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                    {selectedCitation.sourceName}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCitation(null)}
                  className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
                  aria-label="출처 상세 설명 닫기"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">출처 유형</div>
                  <div className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{sourceBadge.label}</div>
                </div>
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">검증 상태</div>
                  <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                    {selectedBadge?.label === '검증됨' ? <CheckCircle2 className="h-4 w-4 text-[var(--status-pass)]" /> : <AlertCircle className="h-4 w-4 text-[var(--status-warn)]" />}
                    {selectedBadge?.label || '확인 필요'}
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--brand-tint)] p-4">
                <div className="text-xs font-bold text-[var(--text-primary)]">이 상태의 의미</div>
                <p className="mt-1.5 text-sm leading-6 text-[var(--text-secondary)]">{getSourceExplanation(selectedCitation, selectedBadge?.label || null)}</p>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div>
                  <div className="text-xs font-semibold text-[var(--text-muted)]">등록된 기준 요약</div>
                  <p className="mt-1 leading-6 text-[var(--text-primary)]">{selectedCitation.standardTitle}</p>
                </div>
                <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-2">
                  <div><span className="text-xs text-[var(--text-muted)]">시행일</span><div className="mt-0.5 font-medium">{selectedCitation.effectiveDate || '별도 표기 없음'}</div></div>
                  <div><span className="text-xs text-[var(--text-muted)]">확인일</span><div className="mt-0.5 font-medium">{selectedCitation.verifiedDate}</div></div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {selectedCitation.url && <a href={selectedCitation.url} target="_blank" rel="noopener noreferrer" onClick={() => onSourceClick?.(selectedCitation.sourceName, selectedCitation.url)} className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3 py-2 text-xs font-bold text-white hover:bg-[var(--brand-primary-hover)]">원문 열기 <ExternalLink className="h-3.5 w-3.5" /></a>}
                {selectedCitation.extraLinks?.map((extra) => <a key={extra.url} href={extra.url} target="_blank" rel="noopener noreferrer" onClick={() => onSourceClick?.(`${selectedCitation.sourceName} - ${extra.label}`, extra.url)} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--bg-subtle)]">{extra.label} <ExternalLink className="h-3.5 w-3.5" /></a>)}
              </div>
              <p className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-xs leading-5 text-[var(--text-muted)]">{selectedCitation.advisoryText}</p>
            </section>
          </div>
        );
      })()}
    </div>
  );
};
