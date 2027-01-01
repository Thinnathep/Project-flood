import { useRef, useState } from 'react';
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
  const formStartedAt = useRef(Date.now());
  const [honeypot, setHoneypot] = useState('');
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
        _hp: honeypot,
        _form_started_at: formStartedAt.current,
      });
      setSuccess(true);
      setPhone('');
      setCustomSkill('');
      setNote('');
      formStartedAt.current = Date.now();
      await onRegistered();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'ไม่สามารถลงทะเบียนอาสาสมัครได้');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="pf-card p-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF3EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#346538]">
          <HeartHandshake className="h-3.5 w-3.5" /> เครือข่ายอาสาสมัครเชียงราย
        </span>
        <h1 className="mt-2 text-xl font-bold text-[#1A1A1A] sm:text-2xl">
          ลงทะเบียนอาสาสมัครช่วยเหลือผู้ประสบภัย
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-[#6B6B68] sm:text-sm">
          สมัครได้ทันทีไม่ต้องล็อกอิน ข้อมูลเบอร์ติดต่อถูกซ่อนจากสาธารณะและใช้เฉพาะศูนย์บัญชาการประสานงาน พร้อมระบบป้องกันการสมัครซ้ำ
        </p>
      </section>

      {/* Readiness KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="pf-card p-4">
          <div className="text-[11px] text-[#6B6B68]">อาสาสมัครทั้งหมด</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1A1A1A]">{summary?.total ?? '—'}</div>
          <div className="text-[11px] text-[#346538]">ยืนยันพร้อมงาน {summary?.active ?? 0} คน</div>
        </div>
        <div className="pf-card p-4">
          <div className="text-[11px] text-[#6B6B68]">กำลังลงพื้นที่</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1F6C9F]">{summary?.deployed ?? '—'}</div>
          <div className="text-[11px] text-[#6B6B68]">ปฏิบัติภารกิจอยู่ขณะนี้</div>
        </div>
        <div className="pf-card p-4">
          <div className="flex items-center gap-1 text-[11px] text-[#6B6B68]">
            <Ship className="h-3.5 w-3.5" /> ทีมมีเรือท้องแบน/เรือยาง
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1A1A1A]">{summary?.boats ?? '—'}</div>
          <div className="text-[11px] text-[#6B6B68]">ชุดกู้ภัยทางน้ำ</div>
        </div>
        <div className="pf-card p-4">
          <div className="flex items-center gap-1 text-[11px] text-[#6B6B68]">
            <Truck className="h-3.5 w-3.5" /> ทีมรถยกสูง / ขนส่ง
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#956400]">{summary?.vehicles ?? '—'}</div>
          <div className="text-[11px] text-[#6B6B68]">ช่วยลำเลียงสิ่งของ</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Registration Form */}
        <form onSubmit={handleSubmit} className="pf-card space-y-4 p-5 lg:col-span-3">
          <h2 className="text-base font-bold text-[#1A1A1A]">แบบฟอร์มสมัครอาสาสมัคร</h2>

          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            aria-hidden="true"
            className="hidden"
          />

          {success && (
            <div className="pf-animate-page flex items-center gap-2 rounded-lg border border-[#CDE0CA] bg-[#EDF3EC] px-4 py-3 text-xs font-semibold text-[#346538]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              ลงทะเบียนอาสาสมัครเรียบร้อยแล้ว ศูนย์บัญชาการจะตรวจสอบและติดต่อกลับเมื่อมีภารกิจในพื้นที่ของคุณ
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2F3437]">ชื่อ-นามสกุล *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="ชื่อ-นามสกุล หรือชื่อทีมอาสา"
                className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2F3437]">เบอร์โทรติดต่อ *</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08x-xxx-xxxx"
                className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2F3437]">อำเภอที่สะดวกปฏิบัติงาน *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
              >
                {CHIANG_RAI_DISTRICTS.map((d) => (
                  <option key={d} value={d}>อ.{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2F3437]">อีเมล (ไม่บังคับ)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#2F3437]">ทักษะ / งานที่ช่วยได้ *</label>
            <div className="flex flex-wrap gap-1.5">
              {SKILL_PRESETS.map((skill) => {
                const active = selectedSkills.includes(skill);
                return (
                  <button
                    type="button"
                    key={skill}
                    onClick={() => toggleSkill(skill)}
                    className={`pf-chip ${active ? 'pf-chip-active' : ''}`}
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
              className="mt-2 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2F3437]">ช่วงเวลาที่สะดวก *</label>
              <input
                required
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                placeholder="เช่น พร้อม 24 ชม. / เฉพาะเสาร์-อาทิตย์"
                className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#2F3437]">
                <input
                  type="checkbox"
                  checked={hasBoat}
                  onChange={(e) => setHasBoat(e.target.checked)}
                  className="h-4 w-4 rounded border-[#EAEAEA]"
                />
                มีเรือท้องแบน / เรือยาง / เจ็ตสกี
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#2F3437]">
                <input
                  type="checkbox"
                  checked={hasVehicle}
                  onChange={(e) => setHasVehicle(e.target.checked)}
                  className="h-4 w-4 rounded border-[#EAEAEA]"
                />
                มีรถกระบะยกสูง / 4x4 สำหรับขนส่ง
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#2F3437]">อุปกรณ์ที่มีหรือหมายเหตุเพิ่มเติม</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น มีเสื้อชูชีพ 5 ตัว, วิทยุสื่อสาร, ยาเบื้องต้น..."
              className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />
          </div>

          {err && <div className="rounded-md bg-[#FDEBEC] px-3 py-2 text-xs text-[#9F2F2D]">{err}</div>}

          <button
            type="submit"
            disabled={submitting}
            className="pf-btn-primary w-full py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'กำลังบันทึกข้อมูล...' : 'ยืนยันลงทะเบียนอาสาสมัคร'}
          </button>
        </form>

        {/* District Breakdown */}
        <div className="space-y-4 lg:col-span-2">
          <div className="pf-card p-5">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1A1A]">
              <Users className="h-4 w-4" />
              กำลังพลอาสาสมัครแยกตามอำเภอ
            </h3>
            <div className="mt-3 space-y-2">
              {summary?.byDistrict?.length ? (
                summary.byDistrict.map((row) => (
                  <div
                    key={row.district}
                    className="flex items-center justify-between rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#2F3437]">
                      <MapPin className="h-3.5 w-3.5 text-[#6B6B68]" /> อ.{row.district}
                    </span>
                    <span className="rounded-full bg-[#EDF3EC] px-2.5 py-0.5 font-mono font-semibold text-[#346538]">
                      {row.count} คน
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#6B6B68]">ยังไม่มีข้อมูลกำลังพลในระบบ</p>
              )}
            </div>
          </div>

          <div className="pf-card p-4 text-xs text-[#2F3437]">
            <div className="flex items-center gap-1.5 font-bold text-[#1A1A1A]">
              <ShieldCheck className="h-4 w-4 text-[#346538]" />
              ความปลอดภัยและจรรยาบรรณอาสาสมัคร
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[#6B6B68]">
              <li>เบอร์โทรศัพท์ของคุณถูกซ่อนจากสาธารณะ เห็นเฉพาะผู้ประสานงานศูนย์บัญชาการ</li>
              <li>ทุกภารกิจเข้าพื้นที่น้ำเชี่ยวต้องสวมเสื้อชูชีพและปฏิบัติงานเป็นทีมอย่างน้อย 2 คน</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
