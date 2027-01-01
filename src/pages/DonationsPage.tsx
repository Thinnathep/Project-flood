import { useMemo, useRef, useState } from 'react';
import {
  HeartHandshake,
  CheckCircle2,
  MapPin,
  Package,
  AlertCircle,
  Search,
  Globe2,
  CalendarClock,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  DEFAULT_TRANSIT_DAYS,
  ORIGIN_SCOPE_LABELS,
  PERISHABILITY_LABELS,
  validateDonationShippingAndExpiry,
  type OriginScope,
  type PerishabilityType,
} from '../lib/shippingRules';
import type { Donation, DonationRequest, InventoryItem, InventoryLot, ItemCategory, User } from '../types';
import { CHIANG_RAI_DISTRICTS, ITEM_CATEGORY_LABELS, URGENCY_BADGE } from '../types';
import { DemoBadge } from '../components/DemoBadge';

interface DonationsPageProps {
  donationRequests: DonationRequest[];
  inventoryItems?: InventoryItem[];
  inventoryLots?: InventoryLot[];
  user: User | null;
  onDonated: () => void;
}

export function DonationsPage({
  donationRequests,
  inventoryItems = [],
  inventoryLots = [],
  user,
  onDonated,
}: DonationsPageProps) {
  // Filters for Donation Needs
  const [needSearch, setNeedSearch] = useState('');
  const [needDistrict, setNeedDistrict] = useState('');
  const [needCategory, setNeedCategory] = useState<'' | ItemCategory>('');
  const [needUrgency, setNeedUrgency] = useState('');

  // Filters for Transparent Inventory
  const [invSearch, setInvSearch] = useState('');
  const [invFilter, setInvFilter] = useState<'all' | 'low' | 'expiring'>('all');

  // Pledge form
  const formStartedAt = useRef(Date.now());
  const [honeypot, setHoneypot] = useState('');
  const [selectedReq, setSelectedReq] = useState<DonationRequest | null>(null);
  const [donorName, setDonorName] = useState(user?.name || '');
  const [donorPhone, setDonorPhone] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [itemCategory, setItemCategory] = useState<ItemCategory>('food_water');
  const [perishability, setPerishability] = useState<PerishabilityType>('shelf_stable');
  const [originScope, setOriginScope] = useState<OriginScope>('chiang_rai');
  const [originCountry, setOriginCountry] = useState('Thailand');
  const [transitDays, setTransitDays] = useState(1);
  const [expiresAt, setExpiresAt] = useState('');
  const [quantity, setQuantity] = useState(10);
  const [deliveryMethod, setDeliveryMethod] = useState<'dropoff' | 'pickup' | 'shipping'>('dropoff');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdDonation, setCreatedDonation] = useState<Donation | null>(null);
  const [error, setError] = useState('');

  const shippingValidation = useMemo(
    () =>
      validateDonationShippingAndExpiry({
        perishability,
        originScope,
        estimatedTransitDays: transitDays,
        expiresAt: expiresAt || null,
      }),
    [perishability, originScope, transitDays, expiresAt]
  );

  const filteredNeeds = useMemo(() => {
    const q = needSearch.trim().toLowerCase();
    return donationRequests.filter((item) => {
      if (needDistrict && item.district !== needDistrict) return false;
      if (needCategory && item.category !== needCategory) return false;
      if (needUrgency && item.urgency !== needUrgency) return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.location_name.toLowerCase().includes(q) ||
          item.district.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [donationRequests, needSearch, needDistrict, needCategory, needUrgency]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return inventoryItems.filter((it) => {
      if (invFilter === 'low' && it.quantity > it.min_threshold) return false;
      if (
        invFilter === 'expiring' &&
        it.expiry_state !== 'expiring_7d' &&
        it.expiry_state !== 'expiring_30d' &&
        it.expiry_state !== 'expired'
      ) {
        return false;
      }
      if (q) {
        return (
          it.name.toLowerCase().includes(q) ||
          it.storage_location.toLowerCase().includes(q) ||
          ITEM_CATEGORY_LABELS[it.category].toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inventoryItems, invSearch, invFilter]);

  function handleOriginChange(next: OriginScope) {
    setOriginScope(next);
    setTransitDays(DEFAULT_TRANSIT_DAYS[next]);
    if (next === 'international') {
      setOriginCountry('');
      setDeliveryMethod('shipping');
    } else {
      setOriginCountry('Thailand');
      if (next === 'domestic_th') setDeliveryMethod('shipping');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!shippingValidation.allowed) {
      setError(shippingValidation.message);
      return;
    }
    setError('');
    setCreatedDonation(null);
    setSubmitting(true);
    try {
      const res = await api.createDonation({
        donation_request_id: selectedReq?.id ?? null,
        donor_name: donorName,
        donor_phone: donorPhone,
        items_summary: itemsSummary || selectedReq?.title || '',
        item_category: itemCategory,
        perishability,
        origin_scope: originScope,
        origin_country: originScope === 'international' ? originCountry || 'ต่างประเทศ' : 'Thailand',
        estimated_transit_days: transitDays,
        expires_at: expiresAt || null,
        quantity,
        delivery_method: deliveryMethod,
        note,
        _hp: honeypot,
        _form_started_at: formStartedAt.current,
      });
      setCreatedDonation(res.donation);
      setSelectedReq(null);
      setItemsSummary('');
      setExpiresAt('');
      setNote('');
      formStartedAt.current = Date.now();
      onDonated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#1A1A1A] sm:text-2xl">
          ศูนย์บริจาค คลังตัวกลาง & ตรวจสอบวันหมดอายุขนส่ง
        </h1>
        <p className="mt-1 text-xs text-[#6B6B68] sm:text-sm">
          ทุกชิ้นจะผ่านการตรวจรับเข้าคลังตัวกลาง สร้างรหัส Lot ตามวันหมดอายุ (FEFO) รองรับการจัดส่งทั้งในจังหวัด ในประเทศ และต่างประเทศ พร้อมรหัสตามรอยถึงปลายทาง
        </p>
      </div>

      {createdDonation && (
        <div className="pf-animate-page rounded-xl border border-[#CDE0CA] bg-[#EDF3EC] p-4 text-xs text-[#346538]">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <div className="text-sm font-bold text-[#1A1A1A]">
                บันทึกความประสงค์บริจาคเรียบร้อยแล้ว
              </div>
              <p className="mt-1">
                รหัสตามรอยของคุณคือ{' '}
                <strong className="rounded bg-[#1A1A1A] px-2 py-0.5 font-mono text-white">
                  {createdDonation.tracking_code || `DON-${createdDonation.id}`}
                </strong>{' '}
                — สามารถนำรหัสนี้ไปตรวจสอบที่หน้าแรกได้ทันทีว่าของเข้าคลังตัวกลางและถูกจ่ายไปพื้นที่ใดแล้ว
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Search & Multi-Facet Filter Bar for Needs */}
      <section className="pf-card space-y-3 p-4">
        <div className="grid gap-2.5 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B6B68]" />
            <input
              value={needSearch}
              onChange={(e) => setNeedSearch(e.target.value)}
              placeholder="ค้นหาสิ่งของที่ขาดแคลน ศูนย์รับของ หรืออำเภอ..."
              className="min-h-[40px] w-full rounded-md border border-[#EAEAEA] bg-white py-2 pl-9 pr-3 text-xs focus:border-[#1A1A1A] focus:outline-none"
            />
          </div>
          <select
            value={needDistrict}
            onChange={(e) => setNeedDistrict(e.target.value)}
            className="min-h-[40px] rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
          >
            <option value="">ทุกอำเภอ</option>
            {CHIANG_RAI_DISTRICTS.map((d) => (
              <option key={d} value={d}>อ.{d}</option>
            ))}
          </select>
          <select
            value={needUrgency}
            onChange={(e) => setNeedUrgency(e.target.value)}
            className="min-h-[40px] rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
          >
            <option value="">ทุกระดับความด่วน</option>
            <option value="critical">วิกฤต</option>
            <option value="high">ด่วนมาก</option>
            <option value="medium">ปานกลาง</option>
            <option value="low">ทั่วไป</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setNeedCategory('')}
            className={`pf-chip ${needCategory === '' ? 'pf-chip-active' : ''}`}
          >
            ทุกหมวดหมู่ ({donationRequests.length})
          </button>
          {(Object.entries(ITEM_CATEGORY_LABELS) as [ItemCategory, string][]).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setNeedCategory(k)}
              className={`pf-chip ${needCategory === k ? 'pf-chip-active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Needs list */}
        <div className="space-y-3 lg:col-span-2">
          {filteredNeeds.length === 0 ? (
            <div className="pf-card p-8 text-center text-sm text-[#6B6B68]">
              ไม่พบรายการความต้องการที่ตรงกับคำค้นหา
            </div>
          ) : (
            filteredNeeds.map((item) => {
              const pct = Math.min(100, Math.round((item.received_qty / item.target_qty) * 100));
              const u = URGENCY_BADGE[item.urgency];
              const isSelected = selectedReq?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`pf-card-interactive p-4 sm:p-5 ${
                    isSelected ? 'border-[#1A1A1A] ring-1 ring-[#1A1A1A]' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${u.cls}`}>
                          {u.label}
                        </span>
                        <span className="rounded bg-[#F3F2EE] px-2 py-0.5 text-[11px] text-[#2F3437]">
                          {ITEM_CATEGORY_LABELS[item.category]}
                        </span>
                        <DemoBadge show={item.is_demo} />
                      </div>
                      <h3 className="mt-1.5 text-base font-bold text-[#1A1A1A]">{item.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReq(item);
                        setItemsSummary(item.title);
                        setItemCategory(item.category);
                        setPerishability(
                          item.category === 'medicine'
                            ? 'medicine'
                            : item.category === 'food_water'
                            ? 'shelf_stable'
                            : 'non_perishable'
                        );
                        setCreatedDonation(null);
                      }}
                      className="pf-btn-primary min-h-[38px] px-3.5 py-1.5 text-xs font-semibold"
                    >
                      ร่วมบริจาครายการนี้
                    </button>
                  </div>

                  <div className="mt-2 flex items-center gap-1.5 text-xs text-[#6B6B68]">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {item.location_name} (อ.{item.district})
                  </div>
                  {item.description && <p className="mt-1.5 text-xs text-[#2F3437]">{item.description}</p>}

                  <div className="mt-4">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#6B6B68]">ยืนยันรับเข้าคลังแล้ว</span>
                      <span className="font-mono font-semibold text-[#1A1A1A]">
                        {item.received_qty} / {item.target_qty} {item.unit} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F3F2EE]">
                      <div
                        className="h-full rounded-full bg-[#1A1A1A] transition-[width] duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pledge Form with Shipping Origin & Expiry Validator */}
        <div className="pf-card h-fit p-5">
          <div className="flex items-center gap-2 border-b border-[#EAEAEA] pb-3">
            <HeartHandshake className="h-5 w-5 text-[#1A1A1A]" />
            <div>
              <h2 className="text-sm font-bold text-[#1A1A1A]">แจ้งบริจาคผ่านคลังตัวกลาง</h2>
              <p className="text-[11px] text-[#6B6B68]">ตรวจอายุสินค้าเทียบระยะขนส่งอัตโนมัติ</p>
            </div>
          </div>

          {selectedReq && (
            <div className="mt-3 rounded-lg border border-[#EAEAEA] bg-[#F7F6F3] p-3 text-xs text-[#2F3437]">
              บริจาคให้: <strong className="text-[#1A1A1A]">{selectedReq.title}</strong> ({selectedReq.location_name})
              <button
                type="button"
                onClick={() => setSelectedReq(null)}
                className="ml-2 font-medium text-[#1F6C9F] underline"
              >
                เปลี่ยน
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {/* Invisible Honeypot field */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              aria-hidden="true"
              className="hidden"
            />

            <div>
              <label className="block text-xs font-medium text-[#2F3437]">ชื่อผู้บริจาค / หน่วยงาน *</label>
              <input
                required
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="ชื่อ-นามสกุล หรือกลุ่มอาสา"
                className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#2F3437]">เบอร์โทรติดต่อ *</label>
              <input
                required
                value={donorPhone}
                onChange={(e) => setDonorPhone(e.target.value)}
                placeholder="08x-xxx-xxxx หรือ +66..."
                className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#2F3437]">รายการสิ่งของ *</label>
              <input
                required
                value={itemsSummary}
                onChange={(e) => setItemsSummary(e.target.value)}
                placeholder="เช่น น้ำดื่มแพ็ค 12 ขวด / ข้าวสาร"
                className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#2F3437]">หมวดหมู่</label>
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value as ItemCategory)}
                  className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-2.5 py-2 text-xs"
                >
                  {Object.entries(ITEM_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2F3437]">จำนวน</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Perishability + Origin Scope + Transit + Expiry */}
            <div className="space-y-2.5 rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1A1A1A]">
                <Globe2 className="h-3.5 w-3.5" /> เงื่อนไขขนส่งและวันหมดอายุ
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6B6B68]">ประเภทอายุสินค้า</label>
                <select
                  value={perishability}
                  onChange={(e) => setPerishability(e.target.value as PerishabilityType)}
                  className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-2.5 py-2 text-xs"
                >
                  {(Object.entries(PERISHABILITY_LABELS) as [PerishabilityType, string][]).map(
                    ([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6B6B68]">ต้นทางจัดส่ง</label>
                <select
                  value={originScope}
                  onChange={(e) => handleOriginChange(e.target.value as OriginScope)}
                  className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-2.5 py-2 text-xs"
                >
                  {(Object.entries(ORIGIN_SCOPE_LABELS) as [OriginScope, string][]).map(
                    ([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    )
                  )}
                </select>
              </div>

              {originScope === 'international' && (
                <div>
                  <label className="block text-[11px] font-medium text-[#6B6B68]">ประเทศต้นทาง *</label>
                  <input
                    required
                    value={originCountry}
                    onChange={(e) => setOriginCountry(e.target.value)}
                    placeholder="เช่น Japan, Singapore, USA"
                    className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B6B68]">คาดว่าขนส่ง (วัน)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={transitDays}
                    onChange={(e) => setTransitDays(Number(e.target.value))}
                    className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B6B68]">
                    วันหมดอายุ {perishability === 'non_perishable' ? '(ไม่บังคับ)' : ''}
                  </label>
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-2 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div
                className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-[11px] ${
                  shippingValidation.level === 'blocked'
                    ? 'border-[#F6C8CB] bg-[#FDEBEC] text-[#9F2F2D]'
                    : shippingValidation.level === 'warning'
                    ? 'border-[#EEDFA8] bg-[#FBF3DB] text-[#956400]'
                    : 'border-[#CDE0CA] bg-[#EDF3EC] text-[#346538]'
                }`}
              >
                {shippingValidation.level === 'blocked' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>{shippingValidation.message}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#2F3437]">วิธีส่งมอบ</label>
              <select
                value={deliveryMethod}
                onChange={(e) =>
                  setDeliveryMethod(e.target.value as 'dropoff' | 'pickup' | 'shipping')
                }
                className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-2.5 py-2 text-sm"
              >
                <option value="dropoff">นำไปส่งที่คลังกลางเอง</option>
                <option value="shipping">ส่งพัสดุ/ขนส่งเข้าคลังกลาง</option>
                <option value="pickup">ให้ทีมอาสามารับ</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#2F3437]">หมายเหตุเพิ่มเติม</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เวลาส่งมอบ หมายเลขพัสดุ หรือรายละเอียดเพิ่มเติม"
                className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-md bg-[#FDEBEC] px-3 py-2 text-xs text-[#9F2F2D]">{error}</div>
            )}

            <button
              type="submit"
              disabled={submitting || !shippingValidation.allowed}
              className="pf-btn-primary w-full py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? 'กำลังบันทึก...' : 'ยืนยันแจ้งความประสงค์บริจาค'}
            </button>
          </form>
        </div>
      </div>

      {/* Public Inventory & Warehouse Lots Transparency */}
      {inventoryItems.length > 0 && (
        <section className="pf-card space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-[#1A1A1A]">
                <Package className="h-4 w-4" />
                ยอดคลังตัวกลางและล็อตวันหมดอายุ (รายงานโปร่งใส)
              </h2>
              <p className="text-xs text-[#6B6B68]">
                อัปเดตอัตโนมัติตามการรับเข้าและตัดจ่ายแบบ FEFO (ใกล้หมดอายุจ่ายก่อน) • นำรหัส Lot ไปตามรอยได้
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6B6B68]" />
                <input
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="ค้นหาในคลัง..."
                  className="rounded-md border border-[#EAEAEA] bg-white py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setInvFilter('all')}
                className={`pf-chip ${invFilter === 'all' ? 'pf-chip-active' : ''}`}
              >
                ทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => setInvFilter('low')}
                className={`pf-chip ${invFilter === 'low' ? 'pf-chip-active' : ''}`}
              >
                ใกล้หมด
              </button>
              <button
                type="button"
                onClick={() => setInvFilter('expiring')}
                className={`pf-chip ${invFilter === 'expiring' ? 'pf-chip-active' : ''}`}
              >
                <CalendarClock className="h-3 w-3" /> ใกล้หมดอายุ
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredInventory.map((item) => {
              const isLow = item.quantity <= item.min_threshold;
              const activeLots = inventoryLots.filter(
                (l) => l.inventory_item_id === item.id && l.status === 'in_warehouse' && l.remaining_qty > 0
              );
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 ${
                    isLow ? 'border-[#EEDFA8] bg-[#FBF3DB]/35' : 'border-[#EAEAEA] bg-[#FBFBFA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-medium text-[#6B6B68]">
                        {ITEM_CATEGORY_LABELS[item.category]}
                      </span>
                      <div className="text-sm font-bold text-[#1A1A1A]">{item.name}</div>
                    </div>
                    {isLow && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FBF3DB] px-2 py-0.5 text-[10px] font-semibold text-[#956400]">
                        <AlertCircle className="h-3 w-3" /> ใกล้หมด
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-xs text-[#6B6B68]">{item.storage_location}</span>
                    <span className="font-mono text-lg font-bold text-[#1A1A1A]">
                      {item.quantity}{' '}
                      <span className="font-sans text-xs font-normal text-[#6B6B68]">{item.unit}</span>
                    </span>
                  </div>

                  {item.earliest_expiry && (
                    <div className="mt-2 flex items-center justify-between border-t border-[#EAEAEA] pt-2 text-[11px]">
                      <span className="text-[#6B6B68]">หมดอายุเร็วสุด:</span>
                      <span
                        className={`font-mono font-semibold ${
                          item.expiry_state === 'expired' || item.expiry_state === 'expiring_7d'
                            ? 'text-[#9F2F2D]'
                            : item.expiry_state === 'expiring_30d'
                            ? 'text-[#956400]'
                            : 'text-[#346538]'
                        }`}
                      >
                        {item.earliest_expiry}
                      </span>
                    </div>
                  )}

                  {activeLots.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {activeLots.slice(0, 2).map((l) => (
                        <span
                          key={l.id}
                          className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#6B6B68] ring-1 ring-[#EAEAEA]"
                        >
                          {l.lot_code} ({l.remaining_qty})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
