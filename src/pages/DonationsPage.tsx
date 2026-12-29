import { useState } from 'react';
import { HeartHandshake, CheckCircle2, MapPin, Package, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import type { DonationRequest, InventoryItem, User } from '../types';
import { ITEM_CATEGORY_LABELS, URGENCY_BADGE } from '../types';
import { DemoBadge } from '../components/DemoBadge';

interface DonationsPageProps {
  donationRequests: DonationRequest[];
  inventoryItems?: InventoryItem[];
  user: User | null;
  onDonated: () => void;
}

export function DonationsPage({
  donationRequests,
  inventoryItems = [],
  user,
  onDonated,
}: DonationsPageProps) {
  const [selectedReq, setSelectedReq] = useState<DonationRequest | null>(null);
  const [donorName, setDonorName] = useState(user?.name || '');
  const [donorPhone, setDonorPhone] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [quantity, setQuantity] = useState(10);
  const [deliveryMethod, setDeliveryMethod] = useState<'dropoff' | 'pickup' | 'shipping'>('dropoff');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      await api.createDonation({
        donation_request_id: selectedReq?.id ?? null,
        donor_name: donorName,
        donor_phone: donorPhone,
        items_summary: itemsSummary || selectedReq?.title || '',
        quantity,
        delivery_method: deliveryMethod,
        note,
      });
      setSuccessMsg('บันทึกความประสงค์บริจาคเรียบร้อยแล้ว ขอบคุณที่ร่วมช่วยเหลือผู้ประสบภัยครับ');
      setSelectedReq(null);
      setItemsSummary('');
      setNote('');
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
        <h1 className="text-2xl font-extrabold text-slate-900">กระดานความต้องการสิ่งของ & แจ้งบริจาค</h1>
        <p className="mt-1 text-sm text-slate-600">
          ดูรายการสิ่งของที่แต่ละศูนย์ในเชียงรายกำลังขาดแคลน และแจ้งความประสงค์บริจาคเพื่อลดการส่งของซ้ำซ้อน
        </p>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          {successMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Needs list */}
        <div className="space-y-3 lg:col-span-2">
          {donationRequests.map((item) => {
            const pct = Math.min(100, Math.round((item.received_qty / item.target_qty) * 100));
            const u = URGENCY_BADGE[item.urgency];
            const isSelected = selectedReq?.id === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-2xl border bg-white p-5 shadow-xs transition ${
                  isSelected ? 'border-sky-500 ring-2 ring-sky-100' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${u.cls}`}>
                        {u.label}
                      </span>
                      <DemoBadge show={item.is_demo} />
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{item.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReq(item);
                      setItemsSummary(item.title);
                      setSuccessMsg('');
                    }}
                    className="rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    ร่วมบริจาครายการนี้
                  </button>
                </div>

                <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5" />
                  {item.location_name} (อ.{item.district})
                </div>
                {item.description && <p className="mt-1.5 text-xs text-slate-600">{item.description}</p>}

                <div className="mt-4">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">ได้รับแล้ว</span>
                    <span className="font-semibold text-slate-800">
                      {item.received_qty} / {item.target_qty} {item.unit} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-600"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pledge form */}
        <div className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-5 w-5 text-sky-600" />
            <h2 className="text-base font-bold text-slate-900">แจ้งความประสงค์บริจาค</h2>
          </div>

          {selectedReq && (
            <div className="mt-3 rounded-xl bg-sky-50 p-3 text-xs text-sky-900">
              กำลังบริจาคให้: <strong>{selectedReq.title}</strong> ({selectedReq.location_name})
              <button
                type="button"
                onClick={() => setSelectedReq(null)}
                className="ml-2 underline"
              >
                เปลี่ยน
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">ชื่อผู้บริจาค / หน่วยงาน *</label>
              <input
                required
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="ชื่อ-นามสกุล หรือกลุ่มอาสา"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">เบอร์โทรติดต่อ *</label>
              <input
                required
                value={donorPhone}
                onChange={(e) => setDonorPhone(e.target.value)}
                placeholder="08x-xxx-xxxx"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">รายการสิ่งของ *</label>
              <input
                required
                value={itemsSummary}
                onChange={(e) => setItemsSummary(e.target.value)}
                placeholder="เช่น น้ำดื่มแพ็ค 12 ขวด"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">จำนวน</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">วิธีส่งมอบ</label>
                <select
                  value={deliveryMethod}
                  onChange={(e) =>
                    setDeliveryMethod(e.target.value as 'dropoff' | 'pickup' | 'shipping')
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
                >
                  <option value="dropoff">นำไปส่งที่ศูนย์เอง</option>
                  <option value="shipping">ส่งพัสดุ/ขนส่ง</option>
                  <option value="pickup">ให้ทีมอาสามารับ</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">หมายเหตุเพิ่มเติม</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เวลาที่สะดวกส่งมอบ หรือรายละเอียดเพิ่มเติม"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {submitting ? 'กำลังบันทึก...' : 'ยืนยันแจ้งความประสงค์บริจาค'}
            </button>
          </form>
        </div>
      </div>

      {/* Public Inventory Transparency */}
      {inventoryItems.length > 0 && (
        <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Package className="h-5 w-5 text-sky-600" />
                ยอดคลังสิ่งของบรรเทาทุกข์คงเหลือ (รายงานโปร่งใส)
              </h2>
              <p className="text-xs text-slate-500">
                อัปเดตอัตโนมัติตามการรับเข้าและตัดสต็อกกระจายของจริงจากศูนย์กลาง จ.เชียงราย
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {inventoryItems.map((item) => {
              const isLow = item.quantity <= item.min_threshold;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-4 ${
                    isLow ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {ITEM_CATEGORY_LABELS[item.category]}
                      </span>
                      <div className="text-sm font-bold text-slate-900">{item.name}</div>
                    </div>
                    {isLow && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <AlertCircle className="h-3 w-3" /> ใกล้หมด
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-xs text-slate-500">{item.storage_location}</span>
                    <span className="text-lg font-extrabold text-sky-700">
                      {item.quantity}{' '}
                      <span className="text-xs font-medium text-slate-600">{item.unit}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
