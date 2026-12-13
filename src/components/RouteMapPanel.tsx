import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Navigation,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  Scale,
  Move,
  Maximize2,
  X,
} from 'lucide-react';
import type {
  LocalConversionNode,
  PackingMetrics,
  StrictestConstraints,
  TransportModeId,
} from '../types/domain';
import {
  buildRouteMapPlan,
  type RouteLeg,
  type RouteWaypoint,
} from '../lib/routeMapEngine';

/* Minimal Kakao Maps JS SDK type definitions */
interface KakaoLatLng {
  getLat: () => number;
  getLng: () => number;
}
interface KakaoLatLngBounds {
  extend: (latlng: KakaoLatLng) => void;
}
interface KakaoMapInstance {
  setBounds: (
    bounds: KakaoLatLngBounds,
    paddingTop?: number,
    paddingRight?: number,
    paddingBottom?: number,
    paddingLeft?: number
  ) => void;
  panTo: (latlng: KakaoLatLng) => void;
  getLevel: () => number;
  setLevel: (level: number, options?: { animate?: boolean }) => void;
  relayout: () => void;
}
interface KakaoOverlayInstance {
  setMap: (map: KakaoMapInstance | null) => void;
}
interface KakaoNamespace {
  maps: {
    load: (cb: () => void) => void;
    LatLng: new (lat: number, lng: number) => KakaoLatLng;
    LatLngBounds: new () => KakaoLatLngBounds;
    Map: new (
      container: HTMLElement,
      options: { center: KakaoLatLng; level: number }
    ) => KakaoMapInstance;
    Polyline: new (options: {
      path: KakaoLatLng[];
      strokeWeight: number;
      strokeColor: string;
      strokeOpacity: number;
      strokeStyle: string;
    }) => KakaoOverlayInstance;
    CustomOverlay: new (options: {
      position: KakaoLatLng;
      content: HTMLElement | string;
      yAnchor?: number;
      xAnchor?: number;
      zIndex?: number;
    }) => KakaoOverlayInstance;
    event?: {
      addListener: (target: unknown, type: string, handler: () => void) => void;
    };
  };
}

declare global {
  interface Window {
    kakao?: KakaoNamespace;
  }
}

let kakaoSdkLoadPromise: Promise<KakaoNamespace> | null = null;

function loadKakaoMapsSdk(appKey: string): Promise<KakaoNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('브라우저 환경이 아닙니다.'));
  }
  if (window.kakao?.maps) {
    return new Promise((resolve) => {
      window.kakao!.maps.load(() => resolve(window.kakao!));
    });
  }
  if (kakaoSdkLoadPromise) return kakaoSdkLoadPromise;

  kakaoSdkLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`;
    script.async = true;

    const timer = window.setTimeout(() => {
      kakaoSdkLoadPromise = null;
      reject(new Error('카카오맵 SDK 로드 시간 초과'));
    }, 6500);

    script.onload = () => {
      if (!window.kakao?.maps) {
        window.clearTimeout(timer);
        kakaoSdkLoadPromise = null;
        reject(new Error('카카오맵 객체를 초기화할 수 없습니다.'));
        return;
      }
      window.kakao.maps.load(() => {
        window.clearTimeout(timer);
        resolve(window.kakao!);
      });
    };

    script.onerror = () => {
      window.clearTimeout(timer);
      kakaoSdkLoadPromise = null;
      reject(new Error('카카오맵 스크립트 로드 실패'));
    };

    document.head.appendChild(script);
  });

  return kakaoSdkLoadPromise;
}

function buildArcLatLngs(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  curved: boolean,
  steps = 24
): [number, number][] {
  if (!curved) {
    return [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ];
  }
  const midLat = (from.lat + to.lat) / 2;
  const midLng = (from.lng + to.lng) / 2;
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  const dist = Math.hypot(dLat, dLng);
  if (dist < 0.001) {
    return [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ];
  }
  const offset = dist * 0.16;
  const ctrlLat = midLat + (-dLng / dist) * offset;
  const ctrlLng = midLng + (dLat / dist) * offset;

  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const lat = inv * inv * from.lat + 2 * inv * t * ctrlLat + t * t * to.lat;
    const lng = inv * inv * from.lng + 2 * inv * t * ctrlLng + t * t * to.lng;
    pts.push([lat, lng]);
  }
  return pts;
}

function getWaypointColor(kind: RouteWaypoint['kind']): string {
  if (kind === 'origin') return '#0f172a';
  if (kind === 'destination') return '#0f766e';
  if (kind === 'local') return '#10b981';
  return '#0284c7';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface RouteMapPanelProps {
  active: boolean;
  embedded?: boolean;
  onClose?: () => void;
  onExpandModal?: () => void;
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

export const RouteMapPanel: React.FC<RouteMapPanelProps> = ({
  active,
  embedded = false,
  onClose,
  onExpandModal,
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
  const kakaoAppKey = ((import.meta.env.VITE_KAKAO_MAP_APP_KEY as string | undefined) || '').trim();

  const routePlan = useMemo(
    () =>
      buildRouteMapPlan({
        destination,
        selectedModes,
        constraints,
        localConversions,
      }),
    [destination, selectedModes, constraints, localConversions]
  );

  const [selectedLegId, setSelectedLegId] = useState<string | null>(null);
  const [selectedWpId, setSelectedWpId] = useState<string | null>(null);
  const [isZoomedIn, setIsZoomedIn] = useState(false);
  const [mapEngine, setMapEngine] = useState<'kakao' | 'leaflet'>('leaflet');
  const [kakaoReady, setKakaoReady] = useState(false);
  const [kakaoStatusNote, setKakaoStatusNote] = useState<string>('');

  const kakaoContainerRef = useRef<HTMLDivElement | null>(null);
  const kakaoMapRef = useRef<KakaoMapInstance | null>(null);
  const kakaoOverlaysRef = useRef<KakaoOverlayInstance[]>([]);

  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletLayerGroupRef = useRef<L.LayerGroup | null>(null);

  const lastFocusSeqRef = useRef<number>(0);

  // Initialize default focus & preferred map engine when activated or destination changes
  useEffect(() => {
    if (!active) return;
    const bottleneckLeg = routePlan.legs.find((l) => l.isBottleneck) || routePlan.legs[0];
    setSelectedLegId(bottleneckLeg?.id || null);
    setSelectedWpId(null);
    setIsZoomedIn(false);

    if (!routePlan.isOverseas && kakaoAppKey) {
      setMapEngine('kakao');
    } else {
      setMapEngine('leaflet');
    }
  }, [active, routePlan.destinationLabel, routePlan.isOverseas, kakaoAppKey]);

  // --- KAKAO MAP ENGINE ---
  useEffect(() => {
    if (!active || mapEngine !== 'kakao' || routePlan.isOverseas || !kakaoAppKey) {
      return;
    }

    let cancelled = false;
    setKakaoReady(false);

    loadKakaoMapsSdk(kakaoAppKey)
      .then((kakao) => {
        if (cancelled || !kakaoContainerRef.current) return;
        try {
          const firstWp = routePlan.waypoints[0];
          const center = new kakao.maps.LatLng(firstWp.lat, firstWp.lng);
          const map = new kakao.maps.Map(kakaoContainerRef.current, {
            center,
            level: 11,
          });
          kakaoMapRef.current = map;

          kakao.maps.event?.addListener?.(map, 'zoom_changed', () => {
            if (!cancelled) {
              setIsZoomedIn(map.getLevel() <= 7);
            }
          });

          const bounds = new kakao.maps.LatLngBounds();
          routePlan.waypoints.forEach((wp) => {
            bounds.extend(new kakao.maps.LatLng(wp.lat, wp.lng));
          });
          window.setTimeout(() => {
            if (cancelled) return;
            map.relayout();
            map.setBounds(bounds, 64, 64, 96, 64);
            setIsZoomedIn(map.getLevel() <= 7);
          }, 90);

          setKakaoReady(true);
          setKakaoStatusNote('');
        } catch {
          if (!cancelled) {
            setMapEngine('leaflet');
            setKakaoReady(false);
            setKakaoStatusNote('카카오맵 도메인 승인 전 환경으로 OpenStreetMap 실지도를 표시합니다.');
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMapEngine('leaflet');
          setKakaoReady(false);
          setKakaoStatusNote('미리보기 환경으로 OpenStreetMap 실지도를 자동 표시합니다.');
        }
      });

    return () => {
      cancelled = true;
      kakaoOverlaysRef.current.forEach((ov) => ov.setMap(null));
      kakaoOverlaysRef.current = [];
      kakaoMapRef.current = null;
    };
  }, [active, mapEngine, routePlan, kakaoAppKey]);

  // Render Kakao overlays
  useEffect(() => {
    const map = kakaoMapRef.current;
    const kakao = window.kakao;
    if (!active || mapEngine !== 'kakao' || !kakaoReady || !map || !kakao?.maps) return;

    kakaoOverlaysRef.current.forEach((ov) => ov.setMap(null));
    kakaoOverlaysRef.current = [];

    routePlan.legs.forEach((leg) => {
      const isSelected = leg.id === selectedLegId;
      const arc = buildArcLatLngs(
        leg.from,
        leg.to,
        leg.mode === 'flight' || leg.mode === 'ship' || leg.mode === 'train',
        18
      );
      const path = arc.map(([lat, lng]) => new kakao.maps.LatLng(lat, lng));
      const polyline = new kakao.maps.Polyline({
        path,
        strokeWeight: isSelected ? 6 : 4,
        strokeColor: leg.colorHex,
        strokeOpacity: isSelected ? 0.95 : 0.65,
        strokeStyle: leg.dashed ? 'shortdash' : 'solid',
      });
      polyline.setMap(map);
      kakaoOverlaysRef.current.push(polyline);
    });

    routePlan.waypoints.forEach((wp) => {
      const badgeBg = getWaypointColor(wp.kind);
      const activeLegObj = routePlan.legs.find((l) => l.id === selectedLegId);
      const isFrom = activeLegObj?.from.id === wp.id;
      const isTo = activeLegObj?.to.id === wp.id;
      const isSelectedPin = wp.id === selectedWpId;
      const showPill = isSelectedPin || (isZoomedIn ? isFrom || isTo : isTo);
      const isEmphasized = isSelectedPin || isFrom || isTo;

      const wrapper = document.createElement('button');
      wrapper.type = 'button';
      wrapper.title = wp.name;
      const shortName = wp.name.length > 16 ? `${wp.name.slice(0, 15)}…` : wp.name;
      if (showPill) {
        wrapper.style.cssText =
          `display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:9999px;background:#ffffff;color:#0f172a;border:2.5px solid ${badgeBg};box-shadow:0 6px 16px rgba(15,23,42,0.22);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;`;
        wrapper.innerHTML = `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:${badgeBg};color:#fff;font-size:10px;font-weight:800;">${wp.order}</span><span>${escapeHtml(shortName)}</span>`;
      } else {
        const ring = isEmphasized
          ? 'box-shadow:0 0 0 4px rgba(20,184,166,0.45), 0 4px 10px rgba(15,23,42,0.3);'
          : 'box-shadow:0 4px 10px rgba(15,23,42,0.28);';
        wrapper.style.cssText =
          `display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:${badgeBg};color:#ffffff;border:2px solid #ffffff;${ring}font-size:11px;font-weight:800;cursor:pointer;`;
        wrapper.textContent = String(wp.order);
      }

      wrapper.onclick = () => {
        setSelectedWpId(wp.id);
        const match = routePlan.legs.find((l) => l.to.id === wp.id || l.from.id === wp.id) || null;
        if (match) setSelectedLegId(match.id);
        map.panTo(new kakao.maps.LatLng(wp.lat, wp.lng));
      };

      const overlay = new kakao.maps.CustomOverlay({
        position: new kakao.maps.LatLng(wp.lat, wp.lng),
        content: wrapper,
        yAnchor: showPill && isFrom && !isTo ? -0.15 : 1.15,
        zIndex: showPill ? 14 : isEmphasized ? 8 : 4,
      });
      overlay.setMap(map);
      kakaoOverlaysRef.current.push(overlay);
    });
  }, [active, mapEngine, kakaoReady, routePlan, selectedLegId, selectedWpId, isZoomedIn]);

  // --- LEAFLET REAL GEOGRAPHIC MAP ENGINE ---
  useEffect(() => {
    if (!active || mapEngine !== 'leaflet' || !leafletContainerRef.current) return;

    const map = L.map(leafletContainerRef.current, {
      zoomControl: false,
      attributionControl: true,
    });
    leafletMapRef.current = map;

    const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });

    let switchedToEsri = false;
    osmLayer.on('tileerror', () => {
      if (switchedToEsri) return;
      switchedToEsri = true;
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '&copy; Esri &amp; OpenStreetMap',
          maxZoom: 19,
        }
      ).addTo(map);
    });
    osmLayer.addTo(map);

    map.on('zoomend', () => {
      setIsZoomedIn(map.getZoom() >= 10);
    });

    const layerGroup = L.layerGroup().addTo(map);
    leafletLayerGroupRef.current = layerGroup;

    const allBounds = L.latLngBounds(
      routePlan.waypoints.map((wp) => [wp.lat, wp.lng] as [number, number])
    );
    if (allBounds.isValid()) {
      map.fitBounds(allBounds, { padding: [52, 52], maxZoom: 13 });
      setIsZoomedIn(map.getZoom() >= 10);
    }

    window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      layerGroup.clearLayers();
      map.remove();
      leafletMapRef.current = null;
      leafletLayerGroupRef.current = null;
    };
  }, [active, mapEngine, routePlan]);

  // Update Leaflet polylines & zoom-aware pins
  useEffect(() => {
    const map = leafletMapRef.current;
    const layerGroup = leafletLayerGroupRef.current;
    if (!active || mapEngine !== 'leaflet' || !map || !layerGroup) return;

    layerGroup.clearLayers();

    const activeLegObj = routePlan.legs.find((l) => l.id === selectedLegId);

    routePlan.legs.forEach((leg) => {
      const isSelected = leg.id === selectedLegId;
      const isCurved = leg.mode === 'flight' || leg.mode === 'ship' || leg.mode === 'train';
      const pts = buildArcLatLngs(leg.from, leg.to, isCurved, 24);

      const line = L.polyline(pts, {
        color: leg.colorHex,
        weight: isSelected ? 6 : 4,
        opacity: isSelected ? 0.96 : 0.62,
        dashArray: leg.dashed ? '8 7' : undefined,
        lineJoin: 'round',
      });
      line.on('click', () => {
        focusCameraOnLeg(leg);
      });
      line.addTo(layerGroup);

      if (isSelected) {
        const midPt = pts[Math.floor(pts.length / 2)];
        const midLabel = escapeHtml(leg.modeLabel.split('(')[0]);
        const midBadge = escapeHtml(leg.strictLimitBadge);
        const midIcon = L.divIcon({
          className: 'jibak-route-mid-badge',
          html: `<div style="transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:9999px;background:${leg.colorHex};color:#ffffff;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(15,23,42,0.28);border:1.5px solid #ffffff;">${leg.order}. ${midLabel} · ${midBadge}</div>`,
          iconSize: [0, 0],
        });
        L.marker(midPt, { icon: midIcon, interactive: false, zIndexOffset: 200 }).addTo(layerGroup);
      }
    });

    routePlan.waypoints.forEach((wp) => {
      const badgeBg = getWaypointColor(wp.kind);
      const isFrom = activeLegObj?.from.id === wp.id;
      const isTo = activeLegObj?.to.id === wp.id;
      const isSelectedPin = wp.id === selectedWpId;
      const showPill = isSelectedPin || (isZoomedIn ? isFrom || isTo : isTo);
      const isEmphasized = isSelectedPin || isFrom || isTo;

      const shortName = wp.name.length > 16 ? `${wp.name.slice(0, 15)}…` : wp.name;
      const pillTransform = isFrom && !isTo ? 'translate(-50%,12px)' : 'translate(-50%,-108%)';
      const ringShadow = isEmphasized
        ? 'box-shadow:0 0 0 4px rgba(20,184,166,0.45), 0 4px 10px rgba(15,23,42,0.3);'
        : 'box-shadow:0 4px 10px rgba(15,23,42,0.28);';

      const html = showPill
        ? `<div style="transform:${pillTransform};display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:9999px;background:#ffffff;color:#0f172a;border:2.5px solid ${badgeBg};box-shadow:0 6px 16px rgba(15,23,42,0.28);font-size:11px;font-weight:700;white-space:nowrap;cursor:pointer;"><span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:${badgeBg};color:#ffffff;font-size:10px;font-weight:800;">${wp.order}</span><span>${escapeHtml(shortName)}</span></div>`
        : `<div style="transform:translate(-50%,-50%);display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:${badgeBg};color:#ffffff;border:2px solid #ffffff;${ringShadow}font-size:11px;font-weight:800;cursor:pointer;">${wp.order}</div>`;

      const marker = L.marker([wp.lat, wp.lng], {
        icon: L.divIcon({
          className: 'jibak-waypoint-pin',
          html,
          iconSize: [0, 0],
        }),
        zIndexOffset: showPill ? 550 : isEmphasized ? 300 : 100,
      });

      marker.on('click', () => {
        focusCameraOnWaypoint(wp);
      });
      marker.addTo(layerGroup);
    });
  }, [active, mapEngine, routePlan, selectedLegId, selectedWpId, isZoomedIn]);

  // Handle external leg focus requests (e.g. clicking a leg inside the Side Panel mini-card)
  useEffect(() => {
    if (!active || !focusRequest || focusRequest.seq === lastFocusSeqRef.current) return;
    const match = routePlan.legs.find((l) => l.id === focusRequest.legId);
    if (!match) return;
    lastFocusSeqRef.current = focusRequest.seq;

    const timer = window.setTimeout(() => {
      focusCameraOnLeg(match);
    }, 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, focusRequest, routePlan, mapEngine, kakaoReady]);

  if (!active) return null;

  const activeLeg: RouteLeg | undefined =
    routePlan.legs.find((l) => l.id === selectedLegId) || routePlan.legs[0];
  const activeWaypoint: RouteWaypoint | undefined =
    routePlan.waypoints.find((w) => w.id === selectedWpId);

  function focusCameraOnLeg(leg: RouteLeg) {
    setSelectedWpId(null);
    setSelectedLegId(leg.id);

    if (mapEngine === 'kakao' && kakaoReady && kakaoMapRef.current && window.kakao?.maps) {
      const bounds = new window.kakao.maps.LatLngBounds();
      bounds.extend(new window.kakao.maps.LatLng(leg.from.lat, leg.from.lng));
      bounds.extend(new window.kakao.maps.LatLng(leg.to.lat, leg.to.lng));
      kakaoMapRef.current.setBounds(bounds, 72, 72, 108, 72);
      setIsZoomedIn(kakaoMapRef.current.getLevel() <= 7);
      return;
    }

    if (mapEngine === 'leaflet' && leafletMapRef.current) {
      const bounds = L.latLngBounds([
        [leg.from.lat, leg.from.lng],
        [leg.to.lat, leg.to.lng],
      ]);
      leafletMapRef.current.flyToBounds(bounds, {
        paddingTopLeft: [64, 64],
        paddingBottomRight: [64, 104],
        maxZoom: 15,
        duration: 0.65,
      });
    }
  }

  function focusCameraOnWaypoint(wp: RouteWaypoint) {
    setSelectedWpId(wp.id);
    const match = routePlan.legs.find((l) => l.to.id === wp.id || l.from.id === wp.id);
    if (match) setSelectedLegId(match.id);

    if (mapEngine === 'kakao' && kakaoReady && kakaoMapRef.current && window.kakao?.maps) {
      kakaoMapRef.current.panTo(new window.kakao.maps.LatLng(wp.lat, wp.lng));
      return;
    }

    if (mapEngine === 'leaflet' && leafletMapRef.current) {
      const currentZoom = leafletMapRef.current.getZoom();
      leafletMapRef.current.flyTo([wp.lat, wp.lng], Math.max(currentZoom, 13), {
        duration: 0.6,
      });
    }
  }

  const handleZoomIn = () => {
    if (mapEngine === 'kakao' && kakaoReady && kakaoMapRef.current) {
      const next = Math.max(1, kakaoMapRef.current.getLevel() - 1);
      kakaoMapRef.current.setLevel(next, { animate: true });
      setIsZoomedIn(next <= 7);
      return;
    }
    leafletMapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    if (mapEngine === 'kakao' && kakaoReady && kakaoMapRef.current) {
      const next = Math.min(14, kakaoMapRef.current.getLevel() + 1);
      kakaoMapRef.current.setLevel(next, { animate: true });
      setIsZoomedIn(next <= 7);
      return;
    }
    leafletMapRef.current?.zoomOut();
  };

  const handleResetMapFocus = () => {
    setSelectedWpId(null);
    const bottleneck = routePlan.legs.find((l) => l.isBottleneck) || routePlan.legs[0];
    setSelectedLegId(bottleneck?.id || null);

    if (mapEngine === 'kakao' && kakaoReady && kakaoMapRef.current && window.kakao?.maps) {
      const bounds = new window.kakao.maps.LatLngBounds();
      routePlan.waypoints.forEach((wp) => {
        bounds.extend(new window.kakao!.maps.LatLng(wp.lat, wp.lng));
      });
      kakaoMapRef.current.setBounds(bounds, 64, 64, 96, 64);
      setIsZoomedIn(kakaoMapRef.current.getLevel() <= 7);
      return;
    }

    if (mapEngine === 'leaflet' && leafletMapRef.current) {
      const allBounds = L.latLngBounds(
        routePlan.waypoints.map((wp) => [wp.lat, wp.lng] as [number, number])
      );
      if (allBounds.isValid()) {
        leafletMapRef.current.flyToBounds(allBounds, {
          paddingTopLeft: [52, 52],
          paddingBottomRight: [52, 92],
          maxZoom: 13,
          duration: 0.65,
        });
      }
    }
  };

  const engineLabel =
    mapEngine === 'kakao' && kakaoReady
      ? '카카오맵 실지도'
      : routePlan.isOverseas
        ? '글로벌 실지도 · OSM'
        : 'OpenStreetMap 실지도';

  const mapMinHeightClass = embedded
    ? 'min-h-[340px] sm:min-h-[420px] lg:min-h-[540px]'
    : 'min-h-[380px] sm:min-h-[480px] lg:min-h-[560px]';

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Header Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-white shrink-0">
            <Navigation className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                {routePlan.destinationLabel} ({duration}) 이동경로 · 병목 규정 실지도
              </h2>
              <span className="text-[11px] font-semibold text-[var(--status-pass)]">
                {engineLabel}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] truncate">
              드래그·휠 확대 및 우측 구간 클릭으로 도시·역·숙소 동선과 최소규정을 확인하세요.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!routePlan.isOverseas && kakaoAppKey && (
            <button
              type="button"
              onClick={() => setMapEngine((e) => (e === 'kakao' ? 'leaflet' : 'kakao'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
              <span>{mapEngine === 'kakao' ? 'OSM 지도로 보기' : '카카오맵으로 보기'}</span>
            </button>
          )}
          {embedded && onExpandModal && (
            <button
              type="button"
              onClick={onExpandModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
              <span>크게 보기</span>
            </button>
          )}
          {!embedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="이동경로 맵 닫기"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Split Map + Leg Rules */}
      <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left: Real Map Canvas */}
        <div
          className={`${embedded ? 'lg:col-span-7' : 'lg:col-span-7'} relative ${mapMinHeightClass} bg-slate-100 dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] overflow-hidden`}
        >
          {mapEngine === 'kakao' ? (
            <>
              <div ref={kakaoContainerRef} className={`w-full h-full ${mapMinHeightClass}`} />
              {!kakaoReady && (
                <div className="absolute inset-0 z-[500] flex items-center justify-center bg-slate-950/55 text-white text-xs font-medium">
                  카카오맵 실지도를 불러오는 중입니다...
                </div>
              )}
            </>
          ) : (
            <div ref={leafletContainerRef} className={`w-full h-full ${mapMinHeightClass}`} />
          )}

          {/* Top-Left Hint */}
          <div className="pointer-events-none absolute top-3 left-3 z-[500] inline-flex items-center gap-1.5 rounded-lg bg-slate-900/85 backdrop-blur border border-white/15 px-2.5 py-1.5 text-[11px] text-white shadow">
            <Move className="w-3.5 h-3.5 text-teal-400" />
            <span>드래그 이동 · 휠 확대 · 구간 클릭 포커스</span>
          </div>

          {kakaoStatusNote && mapEngine === 'leaflet' && (
            <div className="pointer-events-none absolute top-12 left-3 z-[500] hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-slate-900/80 backdrop-blur border border-white/10 px-2.5 py-1 text-[10.5px] text-slate-200 max-w-[320px]">
              <MapPin className="w-3 h-3 text-teal-400 shrink-0" />
              <span className="truncate">{kakaoStatusNote}</span>
            </div>
          )}

          {/* Top-Right Controls */}
          <div className="absolute top-3 right-3 z-[500] flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="지도 확대"
              className="h-8 w-8 rounded-lg bg-slate-900/88 border border-white/15 text-white flex items-center justify-center hover:bg-slate-800 cursor-pointer shadow"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="지도 축소"
              className="h-8 w-8 rounded-lg bg-slate-900/88 border border-white/15 text-white flex items-center justify-center hover:bg-slate-800 cursor-pointer shadow"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetMapFocus}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900/88 border border-white/15 px-2.5 h-8 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer shadow whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>전체 경로</span>
            </button>
          </div>

          {/* Bottom Caption */}
          {(activeWaypoint || activeLeg) && (
            <div className="absolute bottom-3 left-3 right-3 z-[500] pointer-events-none">
              <div className="pointer-events-auto rounded-xl border border-white/15 bg-slate-950/88 backdrop-blur px-3.5 py-2.5 text-white flex flex-wrap items-center justify-between gap-2 shadow-lg">
                <div className="min-w-0">
                  <div className="text-[11px] text-teal-300 font-semibold">
                    {activeWaypoint
                      ? `${activeWaypoint.order}번 거점 · ${activeWaypoint.roleLabel}`
                      : `${activeLeg?.order}구간 · ${activeLeg?.modeLabel} (${activeLeg?.durationHint})`}
                  </div>
                  <div className="text-xs font-bold truncate">
                    {activeWaypoint
                      ? activeWaypoint.name
                      : `${activeLeg?.from.name} → ${activeLeg?.to.name}`}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {activeWaypoint ? activeWaypoint.note : activeLeg?.ruleHeadline}
                  </div>
                </div>
                {activeLeg && (
                  <span
                    className="rounded-lg px-2 py-1 text-[11px] font-mono-num font-bold shrink-0"
                    style={{ backgroundColor: activeLeg.colorHex }}
                  >
                    {activeLeg.strictLimitBadge}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right: Leg Regulations + Local Conversion */}
        <div
          className={`${embedded ? 'lg:col-span-5 max-h-[540px]' : 'lg:col-span-5'} p-4 space-y-3.5 overflow-y-auto thin-scroll bg-[var(--bg-canvas)]`}
        >
          {/* Current Bag Summary */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                <Scale className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                <span>현재 가방 · 최소규정 연동</span>
              </div>
              <span
                className={`text-[11px] font-bold font-mono-num ${
                  packMetrics.carrierEval.status === 'exceeds'
                    ? 'text-[var(--status-danger)]'
                    : packMetrics.carrierEval.status === 'caution'
                      ? 'text-[var(--status-warn)]'
                      : 'text-[var(--status-pass)]'
                }`}
              >
                {packMetrics.carrierEval.badgeLabel} · 적재 {packMetrics.loadPercent}%
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>
                {packMetrics.carrierShortLabel} · 예상{' '}
                <strong className="font-mono-num text-[var(--text-primary)]">
                  {packMetrics.estimatedPackWeight}kg
                </strong>
              </span>
              <span className="font-mono-num font-semibold text-[var(--brand-primary)]">
                {constraints?.headlineSummary || '규정 계산중'}
              </span>
            </div>
          </div>

          {/* Leg Cards */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[var(--text-primary)]">
              구간별 이동 동선 & 병목 규정 (클릭 시 확대 이동)
            </h3>
            <div className="space-y-2">
              {routePlan.legs.map((leg) => {
                const isSelected = leg.id === selectedLegId;
                return (
                  <button
                    key={leg.id}
                    type="button"
                    onClick={() => focusCameraOnLeg(leg)}
                    className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)]/55 shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--brand-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: leg.colorHex }}
                        />
                        <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {leg.order}구간 · {leg.modeLabel}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                          {leg.durationHint}
                        </span>
                      </div>
                      {leg.isBottleneck ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--status-warn)] shrink-0">
                          <AlertTriangle className="w-3 h-3" />
                          병목 구간
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono-num font-semibold text-[var(--text-secondary)] shrink-0">
                          {leg.strictLimitBadge}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 text-[11px] font-medium text-[var(--text-secondary)]">
                      {leg.from.name} → {leg.to.name}
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--text-muted)] leading-relaxed">
                      {leg.legalNote}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                      <span className="truncate">근거: {leg.sourceName}</span>
                      <span className="font-mono-num font-semibold text-[var(--brand-primary)] shrink-0 ml-2">
                        {leg.strictLimitBadge}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Local Procurement Simulator */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>현지 조달 거점 경량화 ({routePlan.localSpotName})</span>
            </div>
            <div className="space-y-1.5">
              {localConversions.slice(0, 3).map((node) => {
                const alreadyApplied = localItems.some((item) =>
                  item.includes(node.title.slice(0, 10))
                );
                return (
                  <div
                    key={node.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {node.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {node.channelType} · -{node.weightSavedKg}kg / 부피 -{node.volumeSavedUnits}
                      </div>
                    </div>
                    {alreadyApplied ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--status-pass)] shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        적용됨
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onApplyLocalConversion(node)}
                        className="rounded-lg bg-[var(--brand-primary)] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[var(--brand-primary-hover)] transition cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        전환 (-{node.weightSavedKg}kg)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* External Deep Links */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {!routePlan.isOverseas && (
              <a
                href={routePlan.kakaoDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-amber-400/25 transition whitespace-nowrap"
              >
                <span>카카오맵 길찾기</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <a
              href={routePlan.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition whitespace-nowrap"
            >
              <span>Google 지도 경로</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
