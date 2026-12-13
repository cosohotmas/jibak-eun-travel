import React from 'react';
import type {
  LocalConversionNode,
  PackingMetrics,
  StrictestConstraints,
  TransportModeId,
} from '../types/domain';
import { RouteMapPanel } from './RouteMapPanel';

interface RouteMapModalProps {
  open: boolean;
  onClose: () => void;
  focusRequest?: { legId: string; seq: number } | null;
  destination: string;
  duration: string;
  selectedModes: TransportModeId[];
  constraints: StrictestConstraints | null;
  packMetrics: PackingMetrics;
  localConversions: LocalConversionNode[];
  localItems: string[];
  onApplyLocalConversion: (node: LocalConversionNode) => void;
}

export const RouteMapModal: React.FC<RouteMapModalProps> = ({
  open,
  onClose,
  focusRequest,
  destination,
  duration,
  selectedModes,
  constraints,
  packMetrics,
  localConversions,
  localItems,
  onApplyLocalConversion,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="이동경로 및 구간별 규정 하이브리드 맵"
    >
      <div className="relative w-full max-w-6xl max-h-[92vh] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl flex flex-col overflow-hidden">
        <RouteMapPanel
          active={open}
          embedded={false}
          onClose={onClose}
          focusRequest={focusRequest}
          destination={destination}
          duration={duration}
          selectedModes={selectedModes}
          constraints={constraints}
          packMetrics={packMetrics}
          localConversions={localConversions}
          localItems={localItems}
          onApplyLocalConversion={onApplyLocalConversion}
        />
      </div>
    </div>
  );
};
