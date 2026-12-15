import React from 'react';
import { ExternalLink, ShieldCheck, AlertCircle } from 'lucide-react';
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

export const FactCitationFooter: React.FC<FactCitationFooterProps> = ({
  citations,
  uncertaintyNotice,
  onSourceClick,
}) => {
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
    </div>
  );
};
