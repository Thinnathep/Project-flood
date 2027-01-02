import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { HelpRequest, LiveWaterStation, SafeZone } from '../types';
import { SAFE_ZONE_TYPE_LABELS, WATER_STATUS_META } from '../types';

interface ChiangRaiMapProps {
  safeZones: SafeZone[];
  helpRequests?: HelpRequest[];
  waterStations?: LiveWaterStation[];
  heightClass?: string;
  showLayerControls?: boolean;
}

export function ChiangRaiMap({
  safeZones,
  helpRequests = [],
  waterStations = [],
  heightClass = 'h-[420px]',
  showLayerControls = true,
}: ChiangRaiMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [showSafeZones, setShowSafeZones] = useState(true);
  const [showWater, setShowWater] = useState(waterStations.length > 0);
  const [showSos, setShowSos] = useState(true);

  useEffect(() => {
    if (waterStations.length > 0) {
      setShowWater(true);
    }
  }, [waterStations.length]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [20.02, 99.85],
      zoom: 10,
      scrollWheelZoom: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (showSafeZones) {
      for (const z of safeZones) {
        const color =
          z.status === 'inactive'
            ? '#64748b'
            : z.type === 'hospital'
            ? '#e11d48'
            : z.type === 'supply_hub'
            ? '#d97706'
            : '#059669';

        const marker = L.circleMarker([z.latitude, z.longitude], {
          radius: 9,
          fillColor: color,
          color: '#ffffff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.92,
        });

        const available = Math.max(0, z.capacity - z.occupied);
        marker.bindPopup(`
          <div style="min-width:210px;font-size:13px;line-height:1.45">
            <strong>${z.name}</strong><br/>
            <span style="color:#475569">${SAFE_ZONE_TYPE_LABELS[z.type]} • อ.${z.district}</span><br/>
            <span>รองรับได้อีก: <b>${available}</b> / ${z.capacity} คน</span><br/>
            ${z.contact_phone ? `<span>โทร: <a href="tel:${z.contact_phone}">${z.contact_phone}</a></span><br/>` : ''}
            <a href="https://www.google.com/maps/search/?api=1&query=${z.latitude},${z.longitude}" target="_blank" rel="noreferrer" style="color:#0284c7;font-weight:600">เปิดนำทาง Google Maps ↗</a>
          </div>
        `);
        marker.addTo(group);
      }
    }

    if (showWater) {
      for (const st of waterStations) {
        const meta = WATER_STATUS_META[st.status];
        const marker = L.circleMarker([st.latitude, st.longitude], {
          radius: 7,
          fillColor: meta.dotColor,
          color: '#0f172a',
          weight: 1.5,
          opacity: 1,
          fillOpacity: 0.9,
        });

        marker.bindPopup(`
          <div style="min-width:210px;font-size:12.5px;line-height:1.45">
            <strong style="color:#0369a1">สถานีน้ำ: ${st.station_name}</strong><br/>
            <span>${st.river_name} • อ.${st.district}</span><br/>
            <span>สถานะ: <b>${meta.label}</b>${st.storage_percent !== null ? ` (${st.storage_percent.toFixed(1)}%)` : ''}</span><br/>
            ${st.waterlevel_msl !== null ? `<span>ระดับน้ำ: ${st.waterlevel_msl.toFixed(2)} ม.รทก.</span><br/>` : ''}
            ${st.diff_wl_bank ? `<span>${st.diff_wl_bank_text || 'ห่างตลิ่ง'}: ${st.diff_wl_bank}</span>` : ''}
          </div>
        `);
        marker.addTo(group);
      }
    }

    if (showSos) {
      for (const r of helpRequests) {
        if (r.latitude == null || r.longitude == null || r.status === 'resolved' || r.status === 'canceled') {
          continue;
        }
        const marker = L.circleMarker([r.latitude, r.longitude], {
          radius: 8,
          fillColor: r.urgency_level >= 4 ? '#dc2626' : '#f97316',
          color: '#fef2f2',
          weight: 2.5,
          opacity: 1,
          fillOpacity: 0.96,
        });
        marker.bindPopup(`
          <div style="min-width:200px;font-size:13px;line-height:1.45">
            <strong style="color:#b91c1c">SOS: ${r.tracking_code}</strong><br/>
            <span>อ.${r.district} • เร่งด่วน ${r.urgency_level}/5 (${r.people_count} คน)</span><br/>
            <span style="color:#334155">${r.location_text}</span>
          </div>
        `);
        marker.addTo(group);
      }
    }
  }, [safeZones, helpRequests, waterStations, showSafeZones, showWater, showSos]);

  const activeSosCount = helpRequests.filter(
    (r) => r.latitude != null && r.longitude != null && r.status !== 'resolved' && r.status !== 'canceled'
  ).length;

  return (
    <div className="relative isolate z-0 overflow-hidden rounded-xl border border-[#EAEAEA] bg-white">
      {showLayerControls && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2 text-xs">
          <span className="font-semibold text-slate-700">ชั้นข้อมูลแผนที่ (Layers):</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSafeZones((v) => !v)}
              className={`rounded-full border px-2.5 py-1 font-medium transition ${
                showSafeZones
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-400'
              }`}
            >
              จุดปลอดภัย ({safeZones.length})
            </button>
            {waterStations.length > 0 && (
              <button
                type="button"
                onClick={() => setShowWater((v) => !v)}
                className={`rounded-full border px-2.5 py-1 font-medium transition ${
                  showWater
                    ? 'border-sky-600 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                สถานีน้ำจริง ({waterStations.length})
              </button>
            )}
            {helpRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSos((v) => !v)}
                className={`rounded-full border px-2.5 py-1 font-medium transition ${
                  showSos
                    ? 'border-rose-600 bg-rose-50 text-rose-800'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                จุดแจ้งเหตุ SOS ({activeSosCount})
              </button>
            )}
          </div>
        </div>
      )}

      <div ref={containerRef} className={`w-full ${heightClass}`} />

      <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> ศูนย์พักพิง
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> โรงพยาบาล
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> ศูนย์รวมสิ่งของ
        </span>
        {waterStations.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-slate-900 bg-sky-500" /> สถานีวัดระดับน้ำ (สีตามสถานการณ์)
          </span>
        )}
        {helpRequests.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> จุดรอความช่วยเหลือ (SOS)
          </span>
        )}
      </div>
    </div>
  );
}
