import { useState } from 'react';
import {
  AlertTriangle,
  ShieldCheck,
  HeartHandshake,
  Search,
  MapPin,
  Users,
  ArrowRight,
  Droplets,
  Megaphone,
  CloudRain,
  Thermometer,
} from 'lucide-react';
import type {
  ForumPost,
  HelpRequest,
  LiveRainSummary,
  LiveWaterStation,
  LiveWeatherFlood,
  SafeZone,
  SiteSettings,
  SummaryStats,
  TraceResult,
} from '../types';
import { EMERGENCY_TYPE_LABELS, HELP_STATUS_META } from '../types';
import { api } from '../lib/api';
import { ChiangRaiMap } from '../components/ChiangRaiMap';
import { DemoBadge } from '../components/DemoBadge';
import type { NavTab } from '../components/Navbar';

interface HomePageProps {
  summary: SummaryStats | null;
  safeZones: SafeZone[];
  helpRequests: HelpRequest[];
  waterStations: LiveWaterStation[];
  rainSummary: LiveRainSummary | null;
  weatherFlood: LiveWeatherFlood | null;
  latestPosts: ForumPost[];
  settings: SiteSettings | null;
  onNavigate: (tab: NavTab) => void;
}

export function HomePage({
  summary,
  safeZones,
  helpRequests,
  waterStations,
  rainSummary,
  weatherFlood,
  latestPosts,
  settings,
  onNavigate,
}: HomePageProps) {
  const [code, setCode] = useState('');
  const [traceResult, setTraceResult] = useState<TraceResult | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [searching, setSearching] = useState(false);

  const warningStations = waterStations.filter(
    (s) => s.status === 'danger' || s.status === 'warning'
  ).length;

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setSearching(true);
    setLookupError('');
    setTraceResult(null);
    try {
      const res = await api.traceCode(code.trim());
      setTraceResult(res);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'ไม่พบรหัสติดตามนี้ในระบบ');
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Alert Banner */}
      {settings?.alert_banner_active === 'true' && settings.alert_banner_text && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium ${
            settings.alert_banner_level === 'danger'
              ? 'border-[#F6C8CB] bg-[#FDEBEC] text-[#9F2F2D]'
              : settings.alert_banner_level === 'info'
              ? 'border-[#BDE0F8] bg-[#E1F3FE] text-[#1F6C9F]'
              : 'border-[#EEDFA8] bg-[#FBF3DB] text-[#956400]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
            <span>{settings.alert_banner_text}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('water')}
            className="shrink-0 font-semibold underline"
          >
            ดูระดับน้ำสด
          </button>
        </div>
      )}

      {/* Minimalist Editorial Hero */}
      <section className="pf-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF3EC] px-2.5 py-0.5 text-[#346538]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#346538]" />
            ข้อมูลสด สสน. (HII)
          </span>
          <span className="font-mono text-[#6B6B68]">
            {waterStations.length} สถานีน้ำ • {rainSummary?.total_stations ?? 0} สถานีฝน
          </span>
          {weatherFlood?.temperature_c != null && (
            <span className="inline-flex items-center gap-1 font-mono text-[#6B6B68]">
              • <Thermometer className="h-3 w-3" /> {weatherFlood.temperature_c}°C
            </span>
          )}
        </div>

        <h1 className="mt-3 max-w-3xl text-2xl font-bold leading-snug text-[#1A1A1A] sm:text-3xl">
          ศูนย์แจ้งเหตุฉุกเฉิน ระดับน้ำ และจุดปลอดภัยจังหวัดเชียงราย
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#6B6B68]">
          แจ้งขอความช่วยเหลือได้ทันทีโดยไม่ต้องสมัครสมาชิก เชื่อมข้อมูลโทรมาตรจริงจากภาครัฐ
          และรองรับปุ่ม SOS แตะรัว 5 ครั้งเมื่อสัญญาณอ่อนหรือไม่มีอินเทอร์เน็ต
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('help')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#B4232A] px-4 py-2.5 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-[#9F2F2D]"
          >
            <AlertTriangle className="h-4 w-4" />
            แจ้งขอความช่วยเหลือด่วน
          </button>
          <button
            type="button"
            onClick={() => onNavigate('water')}
            className="pf-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium"
          >
            <Droplets className="h-4 w-4" />
            ระดับน้ำ & ฝนสด
          </button>
          <button
            type="button"
            onClick={() => onNavigate('safe-zones')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#EAEAEA] bg-white px-4 py-2.5 text-sm font-medium text-[#1A1A1A] hover:bg-[#F7F6F3]"
          >
            <ShieldCheck className="h-4 w-4" />
            จุดปลอดภัย
          </button>
          <button
            type="button"
            onClick={() => onNavigate('volunteers')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#EAEAEA] bg-white px-4 py-2.5 text-sm font-medium text-[#1A1A1A] hover:bg-[#F7F6F3]"
          >
            <Users className="h-4 w-4" />
            สมัครอาสา
          </button>
        </div>

        {settings?.hotline_numbers && (
          <div className="mt-4 border-t border-[#EAEAEA] pt-3 text-xs text-[#6B6B68]">
            สายด่วน: <span className="font-mono text-[#2F3437]">{settings.hotline_numbers}</span>
          </div>
        )}
      </section>

      {/* Bento KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="pf-card p-4">
          <div className="text-[11px] font-medium text-[#6B6B68]">เคสรอช่วย</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#9F2F2D]">
            {summary ? summary.help.waiting : '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-[#6B6B68]">
            กำลังช่วย {summary?.help.in_progress ?? 0}
          </div>
        </div>

        <div className="pf-card p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#6B6B68]">
            <span>สถานีน้ำเฝ้าระวัง</span>
            <span className="rounded bg-[#EDF3EC] px-1 text-[9px] text-[#346538]">สด</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1F6C9F]">{warningStations}</div>
          <div className="mt-0.5 text-[11px] text-[#6B6B68]">
            จาก {waterStations.length} สถานี
          </div>
        </div>

        <div className="pf-card p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#6B6B68]">
            <span className="inline-flex items-center gap-1">
              <CloudRain className="h-3 w-3" /> ฝน 24 ชม.
            </span>
            <span className="rounded bg-[#EDF3EC] px-1 text-[9px] text-[#346538]">สด</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1A1A1A]">
            {rainSummary ? `${rainSummary.max_rain_24h.toFixed(1)}` : '—'}
            <span className="ml-0.5 text-xs font-normal text-[#6B6B68]">มม.</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#6B6B68]">
            ฝนตก {rainSummary?.raining_stations ?? 0}/{rainSummary?.total_stations ?? 0} จุด
          </div>
        </div>

        <div className="pf-card p-4">
          <div className="text-[11px] font-medium text-[#6B6B68]">จุดปลอดภัยเปิดรับ</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#346538]">
            {summary ? summary.safeZones.active_zones : '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-[#6B6B68]">
            ว่าง ~{summary?.safeZones.available_slots ?? 0} คน
          </div>
        </div>

        <div className="pf-card p-4">
          <div className="text-[11px] font-medium text-[#6B6B68]">อาสาพร้อมงาน</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1A1A1A]">
            {summary?.volunteers?.active ?? '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-[#6B6B68]">
            มีเรือ {summary?.volunteers?.boats ?? 0} ทีม
          </div>
        </div>

        <div className="pf-card p-4">
          <div className="text-[11px] font-medium text-[#6B6B68]">คลังสิ่งของ</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1A1A1A]">
            {summary?.inventory?.total_units ?? '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-[#6B6B68]">
            ใกล้หมด {summary?.inventory?.low_stock ?? 0} รายการ
          </div>
        </div>
      </section>

      {/* Universal 2-Tier Traceability Lookup (CR / DON / LOT / DSP) */}
      <section className="pf-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#1A1A1A]">
              ตรวจสอบสถานะและตามรอยสิ่งของโปร่งใส (SOS / บริจาค / คลัง Lot)
            </h2>
            <p className="text-xs text-[#6B6B68]">
              รองรับรหัส <span className="font-mono">CR-</span> (แจ้งเหตุ),{' '}
              <span className="font-mono">DON-</span> (บริจาค),{' '}
              <span className="font-mono">LOT-</span> (ล็อตคลัง),{' '}
              <span className="font-mono">DSP-</span> (ใบจ่ายของ) เช่น{' '}
              <button
                type="button"
                onClick={() => setCode('CR-2027-M101')}
                className="font-mono font-medium text-[#1F6C9F] underline"
              >
                CR-2027-M101
              </button>
              {' หรือ '}
              <button
                type="button"
                onClick={() => setCode('LOT-INIT-0001')}
                className="font-mono font-medium text-[#1F6C9F] underline"
              >
                LOT-INIT-0001
              </button>
            </p>
          </div>
          <form onSubmit={handleLookup} className="flex w-full max-w-md gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="กรอกรหัส CR / DON / LOT / DSP..."
              className="min-h-[42px] flex-1 rounded-md border border-[#EAEAEA] bg-white px-3 py-2 font-mono text-sm uppercase focus:border-[#1A1A1A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching}
              className="pf-btn-primary inline-flex min-h-[42px] items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              ตามรอย
            </button>
          </form>
        </div>

        {lookupError && (
          <div className="pf-animate-page mt-3 rounded-md bg-[#FDEBEC] px-3 py-2 text-xs text-[#9F2F2D]">
            {lookupError}
          </div>
        )}

        {traceResult && (
          <div className="pf-animate-page mt-4 rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEAEA] pb-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#1A1A1A] px-2 py-0.5 font-mono text-xs font-bold text-white">
                  {traceResult.code}
                </span>
                <span className="text-xs font-semibold text-[#2F3437]">
                  {traceResult.kind === 'help_request'
                    ? 'เคสขอความช่วยเหลือ SOS'
                    : traceResult.kind === 'donation'
                    ? 'รายการบริจาค (คลังตัวกลาง -> ปลายทาง)'
                    : traceResult.kind === 'lot'
                    ? 'ล็อตสินค้าในคลังกลาง'
                    : 'ใบส่งมอบ/เบิกจ่ายสิ่งของ'}
                </span>
                <DemoBadge show={Boolean(traceResult.record.is_demo)} />
              </div>
              {typeof traceResult.record.status === 'string' && (
                <span className="rounded-full bg-[#EDF3EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#346538]">
                  สถานะ: {traceResult.record.status}
                </span>
              )}
            </div>

            {traceResult.timeline.length > 0 && (
              <ol className="mt-3 space-y-2.5 border-l-2 border-[#EAEAEA] pl-4">
                {traceResult.timeline.map((step, i) => (
                  <li key={`${step.step}-${i}`} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#1A1A1A]" />
                    <div className="text-xs font-bold text-[#1A1A1A]">{step.title}</div>
                    <div className="text-xs text-[#2F3437]">{step.detail}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#6B6B68]">
                      {new Date(step.at).toLocaleString('th-TH')}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </section>

      {/* Command Map + Recent Requests */}
      <section className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1A1A1A]">
              แผนที่สถานการณ์ จ.เชียงราย
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('safe-zones')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6C9F] hover:underline"
            >
              จุดปลอดภัยทั้งหมด <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <ChiangRaiMap
            safeZones={safeZones}
            helpRequests={helpRequests}
            waterStations={waterStations}
            heightClass="h-[360px]"
          />
        </div>

        <div className="lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1A1A1A]">เคสขอความช่วยเหลือล่าสุด</h2>
            <button
              type="button"
              onClick={() => onNavigate('donations')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#956400] hover:underline"
            >
              <HeartHandshake className="h-3.5 w-3.5" /> บริจาค
            </button>
          </div>
          <div className="space-y-2.5">
            {helpRequests.length === 0 ? (
              <div className="pf-card p-6 text-center text-xs text-[#6B6B68]">
                ยังไม่มีเคสแจ้งเหตุในขณะนี้
              </div>
            ) : (
              helpRequests.slice(0, 4).map((r) => (
                <div key={r.id} className="pf-card p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-[#1A1A1A]">
                        {r.tracking_code}
                      </span>
                      <DemoBadge show={r.is_demo} />
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${HELP_STATUS_META[r.status].badgeClass}`}
                    >
                      {HELP_STATUS_META[r.status].label}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B6B68]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> อ.{r.district}
                    </span>
                    <span>•</span>
                    <span>{r.people_count} คน</span>
                    <span>•</span>
                    <span className="font-medium text-[#9F2F2D]">ด่วน {r.urgency_level}/5</span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs text-[#2F3437]">
                    [{EMERGENCY_TYPE_LABELS[r.emergency_type]}] {r.description}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Latest News & Alerts */}
      {latestPosts.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1A1A1A]">ประกาศและข่าวสารล่าสุด</h2>
            <button
              type="button"
              onClick={() => onNavigate('forum')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6C9F] hover:underline"
            >
              ดูทั้งหมด <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {latestPosts.slice(0, 3).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onNavigate('forum')}
                className="pf-card p-4 text-left transition hover:border-[#1A1A1A]"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      p.post_type === 'alert'
                        ? 'bg-[#FDEBEC] text-[#9F2F2D]'
                        : p.post_type === 'news'
                        ? 'bg-[#E1F3FE] text-[#1F6C9F]'
                        : 'bg-[#F3F2EE] text-[#6B6B68]'
                    }`}
                  >
                    {p.post_type === 'alert'
                      ? 'เตือนภัย'
                      : p.post_type === 'news'
                      ? 'ข่าวสาร'
                      : 'ฟอรั่ม'}
                  </span>
                  <DemoBadge show={p.is_demo} />
                </div>
                <div className="mt-2 line-clamp-2 text-sm font-bold text-[#1A1A1A]">{p.title}</div>
                <p className="mt-1 line-clamp-2 text-xs text-[#6B6B68]">{p.content}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
