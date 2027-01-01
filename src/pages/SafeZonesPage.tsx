import { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Phone,
  ExternalLink,
  Images,
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Search,
  Package,
} from 'lucide-react';
import type { SafeZone, SafeZoneImage } from '../types';
import { CHIANG_RAI_DISTRICTS, SAFE_ZONE_TYPE_LABELS } from '../types';
import { ChiangRaiMap } from '../components/ChiangRaiMap';
import { DemoBadge } from '../components/DemoBadge';
import { api } from '../lib/api';

interface SafeZonesPageProps {
  safeZones: SafeZone[];
}

export function SafeZonesPage({ safeZones }: SafeZonesPageProps) {
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('');
  const [type, setType] = useState('');
  const [statusChip, setStatusChip] = useState<'all' | 'active' | 'full' | 'has_images'>('all');
  const [galleryZone, setGalleryZone] = useState<SafeZone | null>(null);
  const [galleryImages, setGalleryImages] = useState<SafeZoneImage[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeZones.filter((z) => {
      if (district && z.district !== district) return false;
      if (type && z.type !== type) return false;
      if (statusChip === 'active' && z.status !== 'active') return false;
      if (statusChip === 'full' && z.status !== 'full') return false;
      if (statusChip === 'has_images' && (z.image_count ?? 0) === 0) return false;
      if (q) {
        return (
          z.name.toLowerCase().includes(q) ||
          z.address.toLowerCase().includes(q) ||
          z.district.toLowerCase().includes(q) ||
          (z.details || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [safeZones, search, district, type, statusChip]);

  async function openGallery(zone: SafeZone) {
    setGalleryZone(zone);
    setGalleryImages([]);
    setLightboxIdx(null);
    setLoadingGallery(true);
    try {
      const res = await api.getSafeZoneImages(zone.id);
      setGalleryImages(res.images);
    } finally {
      setLoadingGallery(false);
    }
  }

  function closeGallery() {
    setGalleryZone(null);
    setLightboxIdx(null);
  }

  useEffect(() => {
    if (!galleryZone) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxIdx !== null) {
          setLightboxIdx(null);
        } else {
          setGalleryZone(null);
        }
      } else if (lightboxIdx !== null && galleryImages.length > 1) {
        if (e.key === 'ArrowRight') {
          setLightboxIdx((prev) => (prev === null ? 0 : (prev + 1) % galleryImages.length));
        } else if (e.key === 'ArrowLeft') {
          setLightboxIdx((prev) =>
            prev === null ? 0 : (prev - 1 + galleryImages.length) % galleryImages.length
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [galleryZone, lightboxIdx, galleryImages.length]);

  const activeLightboxImage =
    lightboxIdx !== null && galleryImages[lightboxIdx] ? galleryImages[lightboxIdx] : null;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="space-y-3">
        <div>
          <h1 className="text-xl font-bold text-[#1A1A1A] sm:text-2xl">
            จุดปลอดภัยและศูนย์พักพิง จ.เชียงราย
          </h1>
          <p className="mt-1 text-xs text-[#6B6B68] sm:text-sm">
            ตรวจสอบศูนย์พักพิง โรงพยาบาล และจุดกระจายสิ่งของที่เปิดให้บริการพร้อมความจุและภาพสถานที่จริง
          </p>
        </div>

        <div className="pf-card space-y-2.5 p-3.5">
          <div className="grid gap-2 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B6B68]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อศูนย์ ที่อยู่ หรืออำเภอ..."
                className="min-h-[40px] w-full rounded-md border border-[#EAEAEA] bg-white py-2 pl-9 pr-3 text-xs focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>

            <select
              aria-label="กรองตามอำเภอ"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="min-h-[40px] rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs text-[#1A1A1A] focus:border-[#1A1A1A] focus:outline-none"
            >
              <option value="">ทุกอำเภอ</option>
              {CHIANG_RAI_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  อ.{d}
                </option>
              ))}
            </select>

            <select
              aria-label="กรองตามประเภท"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="min-h-[40px] rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs text-[#1A1A1A] focus:border-[#1A1A1A] focus:outline-none"
            >
              <option value="">ทุกประเภท</option>
              <option value="shelter">ศูนย์พักพิง</option>
              <option value="hospital">โรงพยาบาล/จุดแพทย์</option>
              <option value="supply_hub">ศูนย์รวมสิ่งของ/กู้ภัย</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `ทั้งหมด (${safeZones.length})` },
              { id: 'active', label: 'เปิดรับอยู่' },
              { id: 'full', label: 'เต็มแล้ว' },
              { id: 'has_images', label: 'มีภาพสถานที่' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusChip(chip.id as typeof statusChip)}
                className={`pf-chip ${statusChip === chip.id ? 'pf-chip-active' : ''}`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ChiangRaiMap
        safeZones={filtered}
        heightClass="h-[300px] sm:h-[400px]"
        showLayerControls={false}
      />

      {filtered.length === 0 ? (
        <div className="pf-card p-8 text-center text-sm text-[#6B6B68]">
          ไม่พบจุดปลอดภัยที่ตรงกับเงื่อนไขที่เลือก
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((z) => {
            const pct = z.capacity > 0 ? Math.min(100, Math.round((z.occupied / z.capacity) * 100)) : 0;
            const available = Math.max(0, z.capacity - z.occupied);
            return (
              <article
                key={z.id}
                className="pf-card-interactive flex flex-col justify-between overflow-hidden"
              >
                {z.cover_image && (
                  <button
                    type="button"
                    onClick={() => openGallery(z)}
                    className="group relative block h-44 w-full overflow-hidden bg-[#F3F2EE] text-left sm:h-48"
                  >
                    <img
                      src={z.cover_image}
                      alt={z.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#1A1A1A]/80 px-2.5 py-1 text-[11px] font-medium text-white">
                      <Images className="h-3.5 w-3.5" /> {z.image_count || 1} รูปภาพ
                    </span>
                  </button>
                )}

                <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-block rounded-md bg-[#F3F2EE] px-2 py-0.5 text-[11px] font-medium text-[#2F3437]">
                            {SAFE_ZONE_TYPE_LABELS[z.type]}
                          </span>
                          <DemoBadge show={z.is_demo} />
                        </div>
                        <h3 className="mt-1.5 text-base font-bold leading-snug text-[#1A1A1A]">
                          {z.name}
                        </h3>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          z.status === 'active'
                            ? 'bg-[#EDF3EC] text-[#346538]'
                            : z.status === 'full'
                            ? 'bg-[#FBF3DB] text-[#956400]'
                            : 'bg-[#F3F2EE] text-[#6B6B68]'
                        }`}
                      >
                        {z.status === 'active'
                          ? 'เปิดรับอยู่'
                          : z.status === 'full'
                          ? 'เต็มแล้ว'
                          : 'ปิดชั่วคราว'}
                      </span>
                    </div>

                    <p className="mt-2 flex items-start gap-1.5 text-xs text-[#6B6B68]">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6B6B68]" />
                      <span>{z.address}</span>
                    </p>

                    {z.details && <p className="mt-2 text-xs text-[#2F3437]">{z.details}</p>}

                    {(z.dispatched_units ?? 0) > 0 && (
                      <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#EDF3EC] px-2 py-0.5 text-[11px] font-medium text-[#346538]">
                        <Package className="h-3 w-3" /> ได้รับจัดส่งสิ่งของจากคลังกลางแล้ว {z.dispatched_units} ชิ้น
                      </div>
                    )}

                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#6B6B68]">ความจุที่ใช้ไป</span>
                        <span className="font-mono font-semibold text-[#1A1A1A]">
                          ว่าง {available} / {z.capacity} คน ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F3F2EE]">
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${
                            pct >= 90 ? 'bg-[#B4232A]' : pct >= 70 ? 'bg-[#956400]' : 'bg-[#346538]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-2.5 border-t border-[#EAEAEA] pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    {z.contact_phone ? (
                      <a
                        href={`tel:${z.contact_phone}`}
                        className="inline-flex min-h-[36px] items-center gap-1.5 font-medium text-[#2F3437] hover:text-[#1F6C9F]"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {z.contact_name ? `${z.contact_name} • ` : ''}
                          {z.contact_phone}
                        </span>
                      </a>
                    ) : (
                      <span className="text-[#6B6B68]">ไม่มีเบอร์ติดต่อ</span>
                    )}

                    <div className="flex items-center gap-2">
                      {(z.image_count ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => openGallery(z)}
                          className="pf-btn-secondary inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 px-3 py-2 font-medium sm:flex-none"
                        >
                          <Images className="h-3.5 w-3.5" /> แกลเลอรี ({z.image_count})
                        </button>
                      )}
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${z.latitude},${z.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="pf-btn-primary inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 px-3 py-2 font-medium sm:flex-none"
                      >
                        นำทาง
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Multi-Image Gallery Sheet / Modal */}
      {galleryZone && (
        <div
          className="pf-animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
          onClick={closeGallery}
        >
          <div
            className="pf-animate-sheet max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-[#EAEAEA] bg-white p-4 sm:rounded-xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#EAEAEA] bg-white pb-3">
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-[#1A1A1A] sm:text-lg">
                  {galleryZone.name}
                </h3>
                <p className="text-xs text-[#6B6B68]">
                  ภาพสถานที่จริง • อ.{galleryZone.district}
                  {galleryImages.length > 0 ? ` • แตะรูปเพื่อขยายเต็มจอ` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeGallery}
                aria-label="ปิดแกลเลอรี"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#EAEAEA] text-[#6B6B68] hover:bg-[#F7F6F3] hover:text-[#1A1A1A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingGallery ? (
              <div className="grid grid-cols-2 gap-3 py-5 sm:gap-4">
                {[1, 2].map((i) => (
                  <div key={i} className="h-40 animate-pulse rounded-xl bg-[#F3F2EE] sm:h-52" />
                ))}
              </div>
            ) : galleryImages.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#6B6B68]">
                ยังไม่มีรูปภาพสำหรับจุดปลอดภัยนี้
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                {galleryImages.map((img, idx) => (
                  <figure
                    key={img.id}
                    className="group overflow-hidden rounded-xl border border-[#EAEAEA] bg-[#FBFBFA]"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(idx)}
                      className="relative block h-48 w-full overflow-hidden bg-[#F3F2EE] text-left sm:h-52"
                    >
                      <img
                        src={img.image_url}
                        alt={img.caption || galleryZone.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-[11px] font-medium text-white opacity-90 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                        <ZoomIn className="h-3 w-3" /> ขยาย
                      </span>
                    </button>
                    {img.caption && (
                      <figcaption className="px-3 py-2 text-xs text-[#2F3437]">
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

      {/* Fullscreen Lightbox Viewer */}
      {activeLightboxImage && galleryZone && (
        <div
          className="pf-animate-backdrop fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/90 p-3 sm:p-6"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="pf-animate-popup relative flex max-h-full w-full max-w-4xl flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex w-full items-center justify-between text-xs text-white/90">
              <span className="truncate font-medium">
                {galleryZone.name} ({(lightboxIdx ?? 0) + 1} / {galleryImages.length})
              </span>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="ปิดภาพขยาย"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative flex w-full items-center justify-center">
              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((prev) =>
                      prev === null ? 0 : (prev - 1 + galleryImages.length) % galleryImages.length
                    )
                  }
                  aria-label="รูปก่อนหน้า"
                  className="absolute left-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              <img
                src={activeLightboxImage.image_url}
                alt={activeLightboxImage.caption || galleryZone.name}
                className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
              />

              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((prev) => (prev === null ? 0 : (prev + 1) % galleryImages.length))
                  }
                  aria-label="รูปถัดไป"
                  className="absolute right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>

            {activeLightboxImage.caption && (
              <p className="mt-3 rounded-lg bg-black/60 px-4 py-2 text-center text-xs text-white/95 sm:text-sm">
                {activeLightboxImage.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
