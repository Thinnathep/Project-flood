import { useMemo, useState } from 'react';
import { MapPin, Phone, ExternalLink, Images, X } from 'lucide-react';
import type { SafeZone, SafeZoneImage } from '../types';
import { CHIANG_RAI_DISTRICTS, SAFE_ZONE_TYPE_LABELS } from '../types';
import { ChiangRaiMap } from '../components/ChiangRaiMap';
import { DemoBadge } from '../components/DemoBadge';
import { api } from '../lib/api';

interface SafeZonesPageProps {
  safeZones: SafeZone[];
}

export function SafeZonesPage({ safeZones }: SafeZonesPageProps) {
  const [district, setDistrict] = useState('');
  const [type, setType] = useState('');
  const [galleryZone, setGalleryZone] = useState<SafeZone | null>(null);
  const [galleryImages, setGalleryImages] = useState<SafeZoneImage[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(false);

  const filtered = useMemo(
    () =>
      safeZones.filter(
        (z) => (!district || z.district === district) && (!type || z.type === type)
      ),
    [safeZones, district, type]
  );

  async function openGallery(zone: SafeZone) {
    setGalleryZone(zone);
    setGalleryImages([]);
    setLoadingGallery(true);
    try {
      const res = await api.getSafeZoneImages(zone.id);
      setGalleryImages(res.images);
    } finally {
      setLoadingGallery(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">จุดปลอดภัยและศูนย์พักพิง จ.เชียงราย</h1>
          <p className="mt-1 text-sm text-slate-600">
            ตรวจสอบศูนย์พักพิง โรงพยาบาล และจุดกระจายสิ่งของที่เปิดให้บริการพร้อมความจุปัจจุบันและภาพสถานที่จริง
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
          >
            <option value="">ทุกอำเภอ</option>
            {CHIANG_RAI_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                อ.{d}
              </option>
            ))}
          </select>

          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
          >
            <option value="">ทุกประเภท</option>
            <option value="shelter">ศูนย์พักพิง</option>
            <option value="hospital">โรงพยาบาล/จุดแพทย์</option>
            <option value="supply_hub">ศูนย์รวมสิ่งของ/กู้ภัย</option>
          </select>
        </div>
      </div>

      <ChiangRaiMap safeZones={filtered} heightClass="h-[400px]" showLayerControls={false} />

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((z) => {
          const pct = z.capacity > 0 ? Math.min(100, Math.round((z.occupied / z.capacity) * 100)) : 0;
          const available = Math.max(0, z.capacity - z.occupied);
          return (
            <div
              key={z.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
            >
              {z.cover_image && (
                <button
                  type="button"
                  onClick={() => openGallery(z)}
                  className="relative block h-40 w-full overflow-hidden bg-slate-100 text-left"
                >
                  <img
                    src={z.cover_image}
                    alt={z.name}
                    className="h-full w-full object-cover transition hover:scale-105"
                  />
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                    <Images className="h-3 w-3" /> {z.image_count || 1} รูปภาพ
                  </span>
                </button>
              )}

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="inline-block rounded-md bg-[#F3F2EE] px-2 py-0.5 text-[11px] font-medium text-[#2F3437]">
                          {SAFE_ZONE_TYPE_LABELS[z.type]}
                        </span>
                        <DemoBadge show={z.is_demo} />
                      </div>
                      <h3 className="mt-1.5 text-base font-bold text-slate-900">{z.name}</h3>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        z.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : z.status === 'full'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {z.status === 'active' ? 'เปิดรับอยู่' : z.status === 'full' ? 'เต็มแล้ว' : 'ปิดชั่วคราว'}
                    </span>
                  </div>

                  <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{z.address}</span>
                  </p>

                  {z.details && <p className="mt-2 text-xs text-slate-600">{z.details}</p>}

                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">ความจุที่ใช้ไป</span>
                      <span className="font-semibold text-slate-800">
                        ว่างอีก {available} / {z.capacity} คน ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  {z.contact_phone ? (
                    <a
                      href={`tel:${z.contact_phone}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-sky-600"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {z.contact_name ? `${z.contact_name} • ` : ''}
                      {z.contact_phone}
                    </a>
                  ) : (
                    <span className="text-slate-400">ไม่มีเบอร์ติดต่อ</span>
                  )}

                  <div className="flex items-center gap-1.5">
                    {(z.image_count ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => openGallery(z)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Images className="h-3.5 w-3.5" /> ดูรูป ({z.image_count})
                      </button>
                    )}
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${z.latitude},${z.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-3 py-1.5 font-semibold text-sky-700 hover:bg-sky-100"
                    >
                      นำทาง Google Maps
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Multi-Image Lightbox Modal */}
      {galleryZone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{galleryZone.name}</h3>
                <p className="text-xs text-slate-500">ภาพสถานที่จริง • อ.{galleryZone.district}</p>
              </div>
              <button
                onClick={() => setGalleryZone(null)}
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingGallery ? (
              <p className="py-10 text-center text-sm text-slate-500">กำลังโหลดรูปภาพ...</p>
            ) : galleryImages.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">ยังไม่มีรูปภาพสำหรับจุดปลอดภัยนี้</p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {galleryImages.map((img) => (
                  <figure
                    key={img.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
                  >
                    <img
                      src={img.image_url}
                      alt={img.caption || galleryZone.name}
                      className="h-52 w-full object-cover"
                    />
                    {img.caption && (
                      <figcaption className="px-3 py-2 text-xs text-slate-700">
                        {img.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
