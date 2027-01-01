import { useRef, useState } from 'react';
import {
  Waves,
  RefreshCw,
  MapPin,
  PlusCircle,
  Search,
  CheckCircle2,
  CloudRain,
  Droplets,
  LocateFixed,
  Thermometer,
  Wind,
} from 'lucide-react';
import type {
  LiveRainSummary,
  LiveWaterStation,
  LiveWeatherFlood,
  User,
  WaterReport,
} from '../types';
import { CHIANG_RAI_DISTRICTS, WATER_STATUS_META } from '../types';
import { api } from '../lib/api';
import { ImagePicker } from '../components/ImagePicker';
import { DemoBadge } from '../components/DemoBadge';

interface WaterLevelsPageProps {
  stations: LiveWaterStation[];
  rain: LiveRainSummary | null;
  weather: LiveWeatherFlood | null;
  reports: WaterReport[];
  source: string;
  fetchedAt: string;
  user: User | null;
  onRefresh: () => Promise<void> | void;
}

const RAIN_LEVEL_META: Record<string, { label: string; cls: string }> = {
  very_heavy: { label: 'ฝนหนักมาก', cls: 'bg-[#FDEBEC] text-[#9F2F2D]' },
  heavy: { label: 'ฝนหนัก', cls: 'bg-[#FDF0E6] text-[#9A4414]' },
  moderate: { label: 'ฝนปานกลาง', cls: 'bg-[#FBF3DB] text-[#956400]' },
  light: { label: 'ฝนเล็กน้อย', cls: 'bg-[#E1F3FE] text-[#1F6C9F]' },
  none: { label: 'ไม่มีฝน', cls: 'bg-[#F3F2EE] text-[#6B6B68]' },
};

export function WaterLevelsPage({
  stations,
  rain,
  weather,
  reports,
  source,
  fetchedAt,
  user,
  onRefresh,
}: WaterLevelsPageProps) {
  const [viewMode, setViewMode] = useState<'water' | 'rain' | 'reports'>('water');
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'normal' | 'warning' | 'danger'>('');
  const [refreshing, setRefreshing] = useState(false);

  // Community report form
  const formStartedAt = useRef(Date.now());
  const [honeypot, setHoneypot] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [reporterName, setReporterName] = useState(user?.name || '');
  const [district, setDistrict] = useState<string>('เมืองเชียงราย');
  const [location, setLocation] = useState('');
  const [sourceType, setSourceType] = useState<'river' | 'flood_area'>('river');
  const [sourceName, setSourceName] = useState('แม่น้ำกก');
  const [waterLevel, setWaterLevel] = useState('3.20');
  const [status, setStatus] = useState<'normal' | 'warning' | 'danger'>('warning');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const dangerCount = stations.filter((s) => s.status === 'danger').length;
  const warningCount = stations.filter((s) => s.status === 'warning').length;

  const filteredStations = stations.filter((s) => {
    if (districtFilter && !s.district.includes(districtFilter)) return false;
    if (statusFilter && s.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        s.station_name.toLowerCase().includes(q) ||
        s.river_name.toLowerCase().includes(q) ||
        s.district.toLowerCase().includes(q) ||
        s.station_code.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredRainStations = (rain?.top_stations || []).filter((rs) => {
    if (districtFilter && !rs.district.includes(districtFilter)) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        rs.station_name.toLowerCase().includes(q) ||
        rs.district.toLowerCase().includes(q) ||
        rs.subdistrict.toLowerCase().includes(q) ||
        rs.agency_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredReports = reports.filter((r) => {
    if (districtFilter && !r.district.includes(districtFilter)) return false;
    if (statusFilter && r.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        r.location.toLowerCase().includes(q) ||
        r.water_source_name.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q) ||
        r.reporter_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  function handleUseGps() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setLat(pos.coords.latitude.toFixed(5));
      setLng(pos.coords.longitude.toFixed(5));
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErr('');
    setMsg('');
    try {
      await api.createWaterReport({
        reporter_name: reporterName,
        district,
        location,
        water_source_type: sourceType,
        water_source_name: sourceName,
        water_level: Number(waterLevel),
        status,
        latitude: lat ? Number(lat) : null,
        longitude: lng ? Number(lng) : null,
        description,
        image_url: imageUrl || null,
        _hp: honeypot,
        _form_started_at: formStartedAt.current,
      });
      setMsg('บันทึกรายงานระดับน้ำจากพื้นที่แล้ว');
      setLocation('');
      setDescription('');
      setImageUrl('');
      setShowForm(false);
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#1A1A1A]">ระดับน้ำ ปริมาณฝน & พยากรณ์เชียงราย</h1>
          <p className="mt-0.5 text-xs text-[#6B6B68]">
            ข้อมูลสดจาก {source || 'ThaiWater HII'}
            {fetchedAt ? ` • อัปเดต ${new Date(fetchedAt).toLocaleTimeString('th-TH')}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs font-medium text-[#1A1A1A] hover:bg-[#F7F6F3]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            รีเฟรช
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="pf-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            รายงานจากพื้นที่
          </button>
        </div>
      </div>

      {/* Live Weather + GloFAS River Forecast Strip */}
      {weather && (
        <section className="pf-card grid gap-4 p-4 sm:grid-cols-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B6B68]">
              <Thermometer className="h-3.5 w-3.5" /> สภาพอากาศสด อ.เมืองเชียงราย
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-[#1A1A1A]">
                {weather.temperature_c ?? '—'}°C
              </span>
              <span className="text-xs text-[#6B6B68]">
                ความชื้น {weather.humidity_pct ?? '—'}% •{' '}
                <Wind className="inline h-3 w-3" /> {weather.wind_kmh ?? '—'} กม./ชม.
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#6B6B68]">{weather.source}</div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-[#6B6B68]">พยากรณ์ฝน 3 วัน</div>
            <div className="mt-1.5 flex gap-2">
              {weather.daily_forecast.map((d) => (
                <div key={d.date} className="flex-1 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-2 text-center">
                  <div className="font-mono text-[10px] text-[#6B6B68]">{d.date.slice(5)}</div>
                  <div className="font-mono text-xs font-bold text-[#1F6C9F]">
                    {d.precipitation_sum.toFixed(1)} มม.
                  </div>
                  <div className="text-[10px] text-[#6B6B68]">{d.precipitation_prob}%</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-[#6B6B68]">
              คาดการณ์อัตราไหลแม่น้ำกก (GloFAS)
            </div>
            <div className="mt-1.5 flex gap-2">
              {weather.river_discharge.map((r) => (
                <div key={r.date} className="flex-1 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-2 text-center">
                  <div className="font-mono text-[10px] text-[#6B6B68]">{r.date.slice(5)}</div>
                  <div className="font-mono text-xs font-bold text-[#1A1A1A]">
                    {r.discharge_m3s != null ? `${r.discharge_m3s.toFixed(0)}` : '—'}
                  </div>
                  <div className="text-[10px] text-[#6B6B68]">ลบ.ม./วิ</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="pf-card p-3.5">
          <div className="text-[11px] text-[#6B6B68]">สถานีน้ำ สสน.</div>
          <div className="mt-0.5 font-mono text-2xl font-bold text-[#1A1A1A]">{stations.length}</div>
          <div className="text-[11px] text-[#6B6B68]">
            วิกฤต {dangerCount} • เฝ้าระวัง {warningCount}
          </div>
        </div>
        <div className="pf-card p-3.5">
          <div className="text-[11px] text-[#6B6B68]">สถานีฝน 24 ชม.</div>
          <div className="mt-0.5 font-mono text-2xl font-bold text-[#1F6C9F]">
            {rain?.total_stations ?? '—'}
          </div>
          <div className="text-[11px] text-[#6B6B68]">
            มีฝน {rain?.raining_stations ?? 0} • หนัก {rain?.heavy_rain_stations ?? 0}
          </div>
        </div>
        <div className="pf-card p-3.5">
          <div className="text-[11px] text-[#6B6B68]">ฝนสูงสุด 24 ชม.</div>
          <div className="mt-0.5 font-mono text-2xl font-bold text-[#1A1A1A]">
            {rain ? `${rain.max_rain_24h.toFixed(1)} มม.` : '—'}
          </div>
          <div className="truncate text-[11px] text-[#6B6B68]">
            {rain?.max_station_name || 'ไม่มีฝนสะสม'}
          </div>
        </div>
        <div className="pf-card p-3.5">
          <div className="text-[11px] text-[#6B6B68]">รายงานจากชุมชน</div>
          <div className="mt-0.5 font-mono text-2xl font-bold text-[#346538]">{reports.length}</div>
          <div className="text-[11px] text-[#6B6B68]">รายงานพื้นที่จริง</div>
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-md border border-[#CDE0CA] bg-[#EDF3EC] px-3.5 py-2.5 text-xs font-medium text-[#346538]">
          <CheckCircle2 className="h-4 w-4" /> {msg}
        </div>
      )}

      {/* Community Report Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="pf-card pf-animate-page space-y-3.5 p-5">
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            aria-hidden="true"
            className="hidden"
          />
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1A1A1A]">รายงานระดับน้ำจากพื้นที่จริง</h2>
            <button
              type="button"
              onClick={handleUseGps}
              className="inline-flex items-center gap-1 rounded-md border border-[#EAEAEA] bg-[#F7F6F3] px-2.5 py-1.5 text-xs font-medium text-[#1A1A1A]"
            >
              <LocateFixed className="h-3.5 w-3.5" /> ดึงพิกัด GPS
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              value={reporterName}
              onChange={(e) => setReporterName(e.target.value)}
              placeholder="ชื่อผู้รายงาน *"
              className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
            >
              {CHIANG_RAI_DISTRICTS.map((d) => (
                <option key={d} value={d}>อ.{d}</option>
              ))}
            </select>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as 'river' | 'flood_area')}
              className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
            >
              <option value="river">แม่น้ำ / ลำน้ำ</option>
              <option value="flood_area">น้ำท่วมขัง / ถนน</option>
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <input
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="จุดสำรวจ เช่น สะพานแม่ฟ้าหลวง *"
              className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm sm:col-span-2"
            />
            <input
              required
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="ชื่อแหล่งน้ำ *"
              className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />
            <input
              required
              type="number"
              step="0.05"
              min="0"
              value={waterLevel}
              onChange={(e) => setWaterLevel(e.target.value)}
              placeholder="ระดับน้ำ (ม.)"
              className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'normal' | 'warning' | 'danger')}
              className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
            >
              <option value="normal">ปกติ</option>
              <option value="warning">เฝ้าระวัง</option>
              <option value="danger">วิกฤต / ล้นตลิ่ง</option>
            </select>
            <input
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="ละติจูด (ถ้ามี)"
              className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />
            <input
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="ลองจิจูด (ถ้ามี)"
              className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />
          </div>

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="รายละเอียดสถานการณ์..."
            className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
          />

          <ImagePicker value={imageUrl} onChange={setImageUrl} label="แนบภาพถ่าย (ไม่บังคับ)" />
          {err && <p className="text-xs text-[#9F2F2D]">{err}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-md border border-[#EAEAEA] px-4 py-2 text-xs font-medium"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="pf-btn-primary px-5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? 'กำลังบันทึก...' : 'ส่งรายงาน'}
            </button>
          </div>
        </form>
      )}

      {/* Segmented View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEAEA] pb-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('water')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold ${
              viewMode === 'water'
                ? 'bg-[#1A1A1A] text-white'
                : 'border border-[#EAEAEA] bg-white text-[#2F3437]'
            }`}
          >
            <Waves className="h-3.5 w-3.5" /> ระดับน้ำ ({stations.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('rain')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold ${
              viewMode === 'rain'
                ? 'bg-[#1A1A1A] text-white'
                : 'border border-[#EAEAEA] bg-white text-[#2F3437]'
            }`}
          >
            <CloudRain className="h-3.5 w-3.5" /> ปริมาณฝน 24 ชม. ({rain?.total_stations ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('reports')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold ${
              viewMode === 'reports'
                ? 'bg-[#1A1A1A] text-white'
                : 'border border-[#EAEAEA] bg-white text-[#2F3437]'
            }`}
          >
            <Droplets className="h-3.5 w-3.5" /> ชุมชน ({reports.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6B6B68]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                viewMode === 'water'
                  ? 'ค้นหาสถานีน้ำ...'
                  : viewMode === 'rain'
                  ? 'ค้นหาสถานีฝน...'
                  : 'ค้นหาจุดรายงาน...'
              }
              className="rounded-md border border-[#EAEAEA] bg-white py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="rounded-md border border-[#EAEAEA] bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">ทุกอำเภอ</option>
            {CHIANG_RAI_DISTRICTS.map((d) => (
              <option key={d} value={d}>อ.{d}</option>
            ))}
          </select>
          {viewMode !== 'rain' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | 'normal' | 'warning' | 'danger')}
              className="rounded-md border border-[#EAEAEA] bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">ทุกสถานะ</option>
              <option value="danger">วิกฤต</option>
              <option value="warning">เฝ้าระวัง</option>
              <option value="normal">ปกติ</option>
            </select>
          )}
        </div>
      </div>

      {/* View 1: Live River Stations */}
      {viewMode === 'water' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredStations.map((st) => {
            const meta = WATER_STATUS_META[st.status];
            const pct = st.storage_percent !== null ? Math.min(100, Math.max(0, st.storage_percent)) : 0;
            return (
              <div key={`${st.id}-${st.station_code}`} className="pf-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[#1A1A1A]">{st.station_name}</div>
                    <div className="text-xs text-[#6B6B68]">
                      {st.river_name} • อ.{st.district}
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-[#6B6B68]">ระดับน้ำ (ม.รทก.)</div>
                    <div className="font-mono font-bold text-[#1A1A1A]">
                      {st.waterlevel_msl !== null ? `${st.waterlevel_msl.toFixed(2)} ม.` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6B6B68]">ความจุลำน้ำ</div>
                    <div className="font-mono font-bold text-[#1F6C9F]">
                      {st.storage_percent !== null ? `${st.storage_percent.toFixed(1)}%` : '—'}
                    </div>
                  </div>
                </div>

                {st.storage_percent !== null && (
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#ECEBE6]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: meta.dotColor }}
                    />
                  </div>
                )}

                <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#6B6B68]">
                  <span>
                    {st.diff_wl_bank ? `${st.diff_wl_bank_text || 'ห่างตลิ่ง'}: ${st.diff_wl_bank}` : st.agency_name}
                  </span>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${st.latitude},${st.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-medium text-[#1F6C9F] hover:underline"
                  >
                    <MapPin className="h-3 w-3" /> พิกัด
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View 2: Live 24h Rainfall Stations */}
      {viewMode === 'rain' && (
        <div className="space-y-3">
          <div className="text-xs text-[#6B6B68]">
            แหล่งข้อมูล: {rain?.source || 'ThaiWater 24h Rain API'} — แสดง 18 สถานีที่มีปริมาณฝนสะสมสูงสุดจากทั้งหมด{' '}
            {rain?.total_stations ?? 0} สถานีในจังหวัดเชียงราย
          </div>
          {!rain || rain.top_stations.length === 0 ? (
            <div className="pf-card p-8 text-center text-sm text-[#6B6B68]">
              ไม่สามารถดึงข้อมูลสถานีฝนได้ชั่วคราว
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRainStations.map((rs) => {
                const badge = RAIN_LEVEL_META[rs.level] || RAIN_LEVEL_META.none;
                return (
                  <div key={rs.id} className="pf-card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#1A1A1A]">{rs.station_name}</div>
                        <div className="text-xs text-[#6B6B68]">
                          อ.{rs.district} {rs.subdistrict ? `ต.${rs.subdistrict}` : ''} • {rs.agency_name}
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="mt-3 flex items-baseline justify-between border-t border-[#EAEAEA] pt-2.5">
                      <div>
                        <span className="font-mono text-xl font-bold text-[#1A1A1A]">
                          {rs.rain_24h.toFixed(1)}
                        </span>
                        <span className="ml-1 text-xs text-[#6B6B68]">มม./24 ชม.</span>
                      </div>
                      <span className="font-mono text-xs text-[#6B6B68]">
                        1 ชม.: {rs.rain_1h.toFixed(1)} มม.
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* View 3: Community Reports */}
      {viewMode === 'reports' && (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredReports.map((r) => {
            const meta = WATER_STATUS_META[r.status];
            return (
              <div key={r.id} className="pf-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-[#1A1A1A]">{r.location}</span>
                        <DemoBadge show={r.is_demo} />
                      </div>
                      <div className="text-xs text-[#6B6B68]">
                        {r.water_source_name} • อ.{r.district} • โดย {r.reporter_name}
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                  </div>

                  <div className="mt-2 inline-block rounded bg-[#E1F3FE] px-2.5 py-1 font-mono text-xs font-semibold text-[#1F6C9F]">
                    ระดับน้ำ {r.water_level} ม. ({r.water_source_type === 'river' ? 'ลำน้ำ' : 'น้ำท่วมขัง'})
                  </div>

                  {r.description && <p className="mt-2 text-xs text-[#2F3437]">{r.description}</p>}
                  {r.image_url && (
                    <img src={r.image_url} alt={r.location} className="mt-3 h-40 w-full rounded-lg object-cover" />
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#EAEAEA] pt-2 text-[11px] text-[#6B6B68]">
                  <span>{new Date(r.created_at).toLocaleString('th-TH')}</span>
                  {r.latitude != null && r.longitude != null && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${r.latitude},${r.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#1F6C9F] hover:underline"
                    >
                      ดูพิกัด
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
