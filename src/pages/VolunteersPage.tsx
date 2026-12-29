import { useState } from 'react';
import {
  Users,
  CheckCircle2,
  Ship,
  Truck,
  MapPin,
  HeartHandshake,
  ShieldCheck,
} from 'lucide-react';
import type { User, VolunteerSummary } from '../types';
import { CHIANG_RAI_DISTRICTS } from '../types';
import { api } from '../lib/api';

interface VolunteersPageProps {
  summary: VolunteerSummary | null;
  user: User | null;
  onRegistered: () => Promise<void> | void;
}

const SKILL_PRESETS = [
  'กู้ภัยทางน้ำ/ขับเรือ',
  'ปฐมพยาบาล/พยาบาลอาสา',
  'ขนส่งสิ่งของ/รถยกสูง 4x4',
  'ทำอาหาร/ครัวกลาง',
  'ประสานงานศูนย์พักพิง',
  'ช่างไฟฟ้า/ซ่อมแซมหลังน้ำลด',
];

export function VolunteersPage({ summary, user, onRegistered }: VolunteersPageProps) {
  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [district, setDistrict] = useState<string>('เมืองเชียงราย');
  const [selectedSkills, setSelectedSkills] = useState<string[]>(['ประสานงานศูนย์พักพิง']);
  const [customSkill, setCustomSkill] = useState('');
  const [availability, setAvailability] = useState('พร้อมออกเหตุช่วงเย็น / เสาร์-อาทิตย์');
  const [hasBoat, setHasBoat] = useState(false);
  const [hasVehicle, setHasVehicle] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [err, setErr] = useState('');

  function toggleSkill(skill: string) {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const allSkills = [...selectedSkills, customSkill.trim()].filter(Boolean).join(', ');
    if (!allSkills) {
      setErr('กรุณาเลือกหรือระบุทักษะอย่างน้อย 1 อย่าง');
      return;
    }

    setSubmitting(true);
    setErr('');
    setSuccess(false);
    try {
      await api.createVolunteer({
        full_name: fullName,
        phone,
        email,
        district,
        skills: allSkills,
        availability,
        has_boat: hasBoat,
        has_vehicle: hasVehicle,
        note,
      });
      setSuccess(true);
      setPhone('');
      setCustomSkill('');
      setNote('');
      await onRegistered();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'ไม่สามารถลงทะเบียนอาสาสมัครได้');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-emerald-900 via-teal-900 to-sky-950 p-6 text-white shadow-md">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
          <HeartHandshake className="h-3.5 w-3.5" /> เครือข่ายอาสาสมัครเชียงราย
        </span>
        <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
          ลงทะเบียนอาสาสมัครช่วยเหลือผู้ประสบภัย
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-emerald-100">
          สมัครได้ทันทีไม่ต้องล็อกอิน ข้อมูลเบอร์ติดต่อจะถูกเก็บรักษาให้เฉพาะศูนย์บัญชาการแอดมินใช้ประสานงานเท่านั้น
        </p>
      </div>

      {/* Readiness KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">อาสาสมัครทั้งหมด</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">{summary?.total ?? '—'}</div>
          <div className="text-[11px] text-emerald-700">ยืนยันพร้อมงาน {summary?.active ?? 0} คน</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">กำลังลงพื้นที่</div>
          <div className="mt-1 text-2xl font-extrabold text-sky-600">{summary?.deployed ?? '—'}</div>
          <div className="text-[11px] text-slate-500">ปฏิบัติภารกิจอยู่ขณะนี้</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1 text-xs text-slate-500">
            <Ship className="h-3.5 w-3.5 text-sky-600" /> ทีมมีเรือท้องแบน/เรือยาง
          </div>
          <div className="mt-1 text-2xl font-extrabold text-teal-700">{summary?.boats ?? '—'}</div>
          <div className="text-[11px] text-slate-500">ชุดกู้ภัยทางน้ำ</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1 text-xs text-slate-500">
            <Truck className="h-3.5 w-3.5 text-amber-600" /> ทีมรถยกสูง / ขนส่ง
          </div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">{summary?.vehicles ?? '—'}</div>
          <div className="text-[11px] text-slate-500">ช่วยลำเลียงสิ่งของ</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Registration Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3"
        >
          <h2 className="text-base font-bold text-slate-900">แบบฟอร์มสมัครอาสาสมัคร</h2>

          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              ลงทะเบียนอาสาสมัครเรียบร้อยแล้ว! ทีมศูนย์บัญชาการจะตรวจสอบและติดต่อกลับเมื่อมีภารกิจในพื้นที่ของคุณ
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">ชื่อ-นามสกุล *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="ชื่อ-นามสกุล หรือชื่อทีมอาสา"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">เบอร์โทรติดต่อ *</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08x-xxx-xxxx"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">อำเภอที่สะดวกปฏิบัติงาน *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {CHIANG_RAI_DISTRICTS.map((d) => (
                  <option key={d} value={d}>อ.{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">อีเมล (ไม่บังคับ)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">ทักษะ / งานที่ช่วยได้ *</label>
            <div className="flex flex-wrap gap-2">
              {SKILL_PRESETS.map((skill) => {
                const active = selectedSkills.includes(skill);
                return (
                  <button
                    type="button"
                    key={skill}
                    onClick={() => toggleSkill(skill)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {skill}
                  </button>
                );
              })}
            </div>
            <input
              value={customSkill}
              onChange={(e) => setCustomSkill(e.target.value)}
              placeholder="ทักษะอื่นๆ เพิ่มเติม (ถ้ามี)"
              className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">ช่วงเวลาที่สะดวก *</label>
              <input
                required
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                placeholder="เช่น พร้อม 24 ชม. / เฉพาะเสาร์-อาทิตย์"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={hasBoat}
                  onChange={(e) => setHasBoat(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                มีเรือท้องแบน / เรือยาง / เจ็ตสกี
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={hasVehicle}
                  onChange={(e) => setHasVehicle(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                มีรถกระบะยกสูง / 4x4 สำหรับขนส่ง
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">อุปกรณ์ที่มีหรือหมายเหตุเพิ่มเติม</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น มีเสื้อชูชีพ 5 ตัว, วิทยุสื่อสาร, ยาเบื้องต้น..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {err && <p className="text-xs font-medium text-rose-600">{err}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? 'กำลังบันทึกข้อมูล...' : 'ยืนยันลงทะเบียนอาสาสมัคร'}
          </button>
        </form>

        {/* District Breakdown */}
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Users className="h-4 w-4 text-emerald-600" />
              กำลังพลอาสาสมัครแยกตามอำเภอ
            </h3>
            <div className="mt-3 space-y-2">
              {summary?.byDistrict?.length ? (
                summary.byDistrict.map((row) => (
                  <div
                    key={row.district}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600" /> อ.{row.district}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                      {row.count} คน
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">ยังไม่มีข้อมูลกำลังพลในระบบ</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-xs text-sky-950">
            <div className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="h-4 w-4 text-sky-700" />
              ความปลอดภัยและจรรยาบรรณอาสาสมัคร
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sky-900">
              <li>เบอร์โทรศัพท์ของคุณจะถูกซ่อนจากสาธารณะ เห็นเฉพาะผู้ประสานงานศูนย์บัญชาการ</li>
              <li>ทุกภารกิจเข้าพื้นที่น้ำเชี่ยวต้องสวมเสื้อชูชีพและปฏิบัติงานเป็นทีมอย่างน้อย 2 คน</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
