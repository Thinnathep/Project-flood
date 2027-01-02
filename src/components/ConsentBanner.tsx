import { useState } from 'react';
import { ShieldCheck, X, SlidersHorizontal, Check } from 'lucide-react';
import {
  getConsentStatus,
  setConsentStatus,
  getEmergencyProfile,
  saveEmergencyProfile,
  type ConsentStatus,
  type EmergencyProfile,
} from '../lib/consent';
import { CHIANG_RAI_DISTRICTS } from '../types';

interface ConsentBannerProps {
  profileModalOpen: boolean;
  onCloseProfileModal: () => void;
  onProfileSaved?: () => void;
}

export function ConsentBanner({
  profileModalOpen,
  onCloseProfileModal,
  onProfileSaved,
}: ConsentBannerProps) {
  const [status, setStatus] = useState<ConsentStatus>(() => getConsentStatus());
  const [profile, setProfile] = useState<EmergencyProfile>(() => getEmergencyProfile());
  const [savedNotice, setSavedNotice] = useState(false);

  function handleAccept() {
    setConsentStatus('accepted');
    setStatus('accepted');
    // Request geolocation warm-up gently if user clicked accept
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(() => {}, () => {}, {
        enableHighAccuracy: false,
        timeout: 4000,
        maximumAge: 600000,
      });
    }
  }

  function handleMinimal() {
    setConsentStatus('minimal');
    setStatus('minimal');
  }

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    saveEmergencyProfile(profile);
    if (status === 'unset') {
      setConsentStatus('accepted');
      setStatus('accepted');
    }
    setSavedNotice(true);
    onProfileSaved?.();
    window.setTimeout(() => {
      setSavedNotice(false);
      onCloseProfileModal();
    }, 900);
  }

  return (
    <>
      {status === 'unset' && (
        <div
          role="dialog"
          aria-label="ความยินยอมข้อมูลฉุกเฉินและคุกกี้"
          className="pf-animate-sheet fixed inset-x-3 bottom-[132px] z-40 mx-auto max-w-2xl rounded-xl border border-[#EAEAEA] bg-white p-3.5 shadow-[0_2px_12px_rgba(0,0,0,0.08)] lg:bottom-4 lg:left-5 lg:right-auto lg:mx-0"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 pr-6 sm:pr-0">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1F6C9F]" />
              <div className="text-xs leading-relaxed text-[#2F3437]">
                <strong className="font-semibold text-[#1A1A1A]">
                  ความยินยอมคุกกี้และข้อมูลพิกัดฉุกเฉิน (PDPA)
                </strong>
                <p className="mt-0.5 text-[#6B6B68]">
                  ขออนุญาตบันทึกคุกกี้และข้อมูลเครื่องที่ถูกกฎหมาย (พิกัด GPS, แบตเตอรี่, เครือข่าย)
                  เพื่อส่งให้ทีมกู้ภัยอัตโนมัติเมื่อคุณกด SOS ฉุกเฉิน
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleMinimal}
                className="rounded-md border border-[#EAEAEA] bg-[#F7F6F3] px-3 py-2 text-xs font-medium text-[#2F3437] hover:bg-[#ECEBE6]"
              >
                เฉพาะจำเป็น
              </button>
              <button
                type="button"
                onClick={handleAccept}
                className="rounded-md bg-[#1A1A1A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#333333]"
              >
                ยินยอมเพื่อความปลอดภัย
              </button>
            </div>

            <button
              type="button"
              onClick={handleMinimal}
              aria-label="ปิดแถบความยินยอม"
              className="absolute right-2.5 top-2.5 rounded-md p-1 text-[#6B6B68] hover:bg-[#F7F6F3] sm:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {profileModalOpen && (
        <div
          className="pf-animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={onCloseProfileModal}
        >
          <div
            className="pf-animate-sheet max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-[#EAEAEA] bg-white p-5 sm:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#1A1A1A]" />
                <h2 className="text-sm font-bold text-[#1A1A1A]">ตั้งค่าโปรไฟล์ SOS & ความเป็นส่วนตัว</h2>
              </div>
              <button
                type="button"
                onClick={onCloseProfileModal}
                aria-label="ปิดหน้าต่าง"
                className="rounded-md p-1.5 text-[#6B6B68] hover:bg-[#F7F6F3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-4 space-y-3.5 text-xs">
              <p className="rounded-lg border border-[#EAEAEA] bg-[#F7F6F3] p-3 text-[#6B6B68]">
                ข้อมูลด้านล่างเก็บไว้ <strong>เฉพาะในเครื่องของคุณ</strong> และจะถูกส่งแนบพร้อมพิกัด GPS
                เฉพาะตอนคุณกดสัญญาณ SOS ฉุกเฉินเท่านั้น
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-[#2F3437]">ชื่อ-สกุล (แนบกับ SOS)</label>
                  <input
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                    placeholder="ชื่อของคุณ"
                    className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#2F3437]">เบอร์โทรติดต่อกลับ</label>
                  <input
                    value={profile.phone}
                    onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                    placeholder="08x-xxx-xxxx"
                    className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-[#2F3437]">อำเภอหลักที่พักอาศัย</label>
                  <select
                    value={profile.district}
                    onChange={(e) => setProfile({ ...profile, district: e.target.value })}
                    className="w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
                  >
                    {CHIANG_RAI_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        อ.{d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#2F3437]">
                    เบอร์ปลายทาง SMS ฉุกเฉิน (กรณีไม่มีเน็ต)
                  </label>
                  <input
                    value={profile.emergency_sms_to}
                    onChange={(e) => setProfile({ ...profile, emergency_sms_to: e.target.value })}
                    placeholder="1784 หรือเบอร์ญาติ"
                    className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#2F3437]">
                  โรคประจำตัว / กรุ๊ปเลือด / ผู้สูงอายุในบ้าน (ถ้ามี)
                </label>
                <input
                  value={profile.medical_note}
                  onChange={(e) => setProfile({ ...profile, medical_note: e.target.value })}
                  placeholder="เช่น กรุ๊ป O มีผู้สูงอายุติดเตียง 1 ท่าน"
                  className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#EAEAEA] p-3">
                <input
                  type="checkbox"
                  checked={profile.shake_sos_enabled}
                  onChange={(e) => setProfile({ ...profile, shake_sos_enabled: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block text-[#1A1A1A]">เปิดโหมดเขย่ามือถือเพื่อส่ง SOS (Shake-to-SOS)</strong>
                  <span className="text-[#6B6B68]">
                    ช่วยเสริมเมื่อไม่สามารถแตะหน้าจอหรือปุ่มลดเสียงบนเว็บมือถือได้
                  </span>
                </span>
              </label>

              <div className="flex items-center justify-between border-t border-[#EAEAEA] pt-3">
                <span className="text-[#6B6B68]">
                  สถานะสิทธิ์ Telemetry:{' '}
                  <strong className="text-[#1A1A1A]">
                    {status === 'accepted' ? 'อนุญาตแล้ว' : 'เฉพาะจำเป็น'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => (status === 'accepted' ? handleMinimal() : handleAccept())}
                  className="font-medium text-[#1F6C9F] underline"
                >
                  {status === 'accepted' ? 'เปลี่ยนเป็นเฉพาะจำเป็น' : 'อนุญาต Telemetry'}
                </button>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCloseProfileModal}
                  className="rounded-md border border-[#EAEAEA] px-4 py-2 text-xs font-medium text-[#2F3437]"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1A1A1A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#333333]"
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> บันทึกแล้ว
                    </>
                  ) : (
                    'บันทึกการตั้งค่า'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
