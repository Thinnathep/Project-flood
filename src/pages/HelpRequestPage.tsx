import { useRef, useState } from 'react';
import { LocateFixed, CheckCircle2, AlertTriangle, WifiOff, MessageSquareText } from 'lucide-react';
import { CHIANG_RAI_DISTRICTS, EMERGENCY_TYPE_LABELS } from '../types';
import type { HelpRequest, User } from '../types';
import { ImagePicker } from '../components/ImagePicker';
import {
  buildEmergencySms,
  captureGpsOfflineFriendly,
  collectLawfulTelemetry,
  submitFormOrQueue,
} from '../lib/sosEngine';
import { getEmergencyProfile } from '../lib/consent';

interface HelpRequestPageProps {
  user: User | null;
  onCreated: () => void;
}

export function HelpRequestPage({ user, onCreated }: HelpRequestPageProps) {
  const savedProfile = getEmergencyProfile();
  const formStartedAt = useRef(Date.now());
  const [honeypot, setHoneypot] = useState('');
  const [reporterName, setReporterName] = useState(user?.name || savedProfile.name || '');
  const [reporterPhone, setReporterPhone] = useState(savedProfile.phone || '');
  const [emergencyType, setEmergencyType] = useState<HelpRequest['emergency_type']>('flood');
  const [urgencyLevel, setUrgencyLevel] = useState(4);
  const [peopleCount, setPeopleCount] = useState(2);
  const [district, setDistrict] = useState<string>(savedProfile.district || 'เมืองเชียงราย');
  const [subdistrict, setSubdistrict] = useState('');
  const [locationText, setLocationText] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdRequest, setCreatedRequest] = useState<HelpRequest | null>(null);
  const [queuedOfflineSms, setQueuedOfflineSms] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  async function handleGetGPS() {
    setLocating(true);
    setError('');
    try {
      const snap = await captureGpsOfflineFriendly();
      if (snap.latitude !== null && snap.longitude !== null) {
        setLatitude(snap.latitude.toFixed(6));
        setLongitude(snap.longitude.toFixed(6));
        setGpsAccuracy(snap.accuracy);
      } else {
        setError('ดึงพิกัด GPS ไม่ได้ กรุณากรอกจุดสังเกตแทน');
      }
    } finally {
      setLocating(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    setQueuedOfflineSms(null);
    try {
      const telemetry = await collectLawfulTelemetry();
      const latNum = latitude ? Number(latitude) : null;
      const lngNum = longitude ? Number(longitude) : null;
      const payload = {
        reporter_name: reporterName,
        reporter_phone: reporterPhone,
        emergency_type: emergencyType,
        urgency_level: urgencyLevel,
        people_count: peopleCount,
        district,
        subdistrict,
        location_text: locationText,
        latitude: latNum,
        longitude: lngNum,
        gps_accuracy: gpsAccuracy,
        battery_level: telemetry.battery_level,
        network_type: telemetry.network_type,
        device_info: telemetry.device_info,
        consent_given: telemetry.consent_given,
        trigger_source: 'manual_form',
        description,
        image_url: imageUrl || null,
        _hp: honeypot,
        _form_started_at: formStartedAt.current,
      };

      const outcome = await submitFormOrQueue(payload);
      if (outcome.mode === 'online_sent' && outcome.request) {
        setCreatedRequest(outcome.request);
        onCreated();
      } else {
        const { smsUri } = buildEmergencySms({
          gps: { latitude: latNum, longitude: lngNum, accuracy: gpsAccuracy, cached: false },
          telemetry,
          name: reporterName,
          phone: reporterPhone,
          district,
          medicalNote: description,
          targetNumber: savedProfile.emergency_sms_to || '1784',
        });
        setQueuedOfflineSms(smsUri);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งคำร้องไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  if (queuedOfflineSms) {
    return (
      <div className="pf-card mx-auto max-w-xl p-6 text-center sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FBF3DB] text-[#956400]">
          <WifiOff className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#1A1A1A]">บันทึกคำร้องในคิวออฟไลน์แล้ว</h1>
        <p className="mt-1 text-xs text-[#6B6B68]">
          ระบบจะส่งเข้าศูนย์อัตโนมัติทันทีที่สัญญาณอินเทอร์เน็ตกลับมา หรือกดส่งพิกัดผ่าน SMS ด้านล่างได้ทันที
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <a
            href={queuedOfflineSms}
            className="pf-btn-primary inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold"
          >
            <MessageSquareText className="h-4 w-4" />
            ส่งพิกัดผ่าน SMS ทันที (ไม่ต้องใช้เน็ต)
          </a>
          <button
            type="button"
            onClick={() => setQueuedOfflineSms(null)}
            className="rounded-md border border-[#EAEAEA] py-2.5 text-xs font-medium text-[#2F3437]"
          >
            กลับหน้าฟอร์ม
          </button>
        </div>
      </div>
    );
  }

  if (createdRequest) {
    return (
      <div className="pf-card mx-auto max-w-xl p-6 text-center sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EDF3EC] text-[#346538]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#1A1A1A]">ส่งคำร้องเรียบร้อยแล้ว</h1>
        <p className="mt-1 text-xs text-[#6B6B68]">เก็บรหัสติดตามนี้ไว้เช็กสถานะความช่วยเหลือ</p>

        <div className="mt-4 rounded-lg bg-[#1A1A1A] px-6 py-4 text-white">
          <div className="text-[11px] text-white/60">รหัสติดตาม</div>
          <div className="mt-1 font-mono text-2xl font-bold tracking-wider">
            {createdRequest.tracking_code}
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-3.5 text-left text-xs text-[#2F3437]">
          <div>
            <strong>พื้นที่:</strong> อ.{createdRequest.district} — {createdRequest.location_text}
          </div>
          <div className="mt-1">
            <strong>จำนวนผู้ประสบภัย:</strong> {createdRequest.people_count} คน • ด่วน {createdRequest.urgency_level}/5
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreatedRequest(null);
            setDescription('');
            setLocationText('');
            setImageUrl('');
          }}
          className="pf-btn-primary mt-5 px-5 py-2.5 text-xs font-semibold"
        >
          แจ้งเหตุเพิ่มเติม
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="pf-card p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#FDEBEC] text-[#9F2F2D]">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-[#1A1A1A]">แจ้งขอความช่วยเหลือฉุกเฉิน</h1>
            <p className="mt-0.5 text-xs text-[#6B6B68]">
              ไม่ต้องเข้าสู่ระบบ • ซ่อนเบอร์โทรบนหน้าสาธารณะ • หากไม่มีเน็ตจะบันทึกคิวและสร้าง SMS ให้อัตโนมัติ
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Invisible anti-bot honeypot */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            aria-hidden="true"
            className="hidden"
          />
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#2F3437]">ชื่อผู้แจ้ง *</label>
              <input
                required
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="ชื่อ-นามสกุล หรือชื่อเล่น"
                className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2F3437]">เบอร์โทรติดต่อ *</label>
              <input
                required
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                placeholder="08x-xxx-xxxx"
                className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#2F3437]">ประเภทเหตุ</label>
              <select
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value as HelpRequest['emergency_type'])}
                className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
              >
                {Object.entries(EMERGENCY_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#2F3437]">ความเร่งด่วน</label>
              <select
                value={urgencyLevel}
                onChange={(e) => setUrgencyLevel(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
              >
                <option value={5}>5 — วิกฤต</option>
                <option value={4}>4 — ด่วนมาก</option>
                <option value={3}>3 — ปานกลาง</option>
                <option value={2}>2 — เฝ้าระวัง</option>
                <option value={1}>1 — ทั่วไป</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#2F3437]">จำนวนคน</label>
              <input
                type="number"
                min={1}
                value={peopleCount}
                onChange={(e) => setPeopleCount(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#2F3437]">อำเภอ *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
              >
                {CHIANG_RAI_DISTRICTS.map((d) => (
                  <option key={d} value={d}>อ.{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2F3437]">ตำบล / หมู่บ้าน</label>
              <input
                value={subdistrict}
                onChange={(e) => setSubdistrict(e.target.value)}
                placeholder="เช่น ต.เวียงพางคำ หมู่ 4"
                className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#2F3437]">ที่อยู่ / จุดสังเกต *</label>
            <input
              required
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder="เช่น บ้าน 2 ชั้นหลังคาสีฟ้า ซอยตรงข้ามวัด..."
              className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />
          </div>

          <div className="rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#2F3437]">
                พิกัด GPS (จับพิกัดได้แม้ไม่มีอินเทอร์เน็ต)
              </span>
              <button
                type="button"
                onClick={handleGetGPS}
                disabled={locating}
                className="pf-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {locating ? 'กำลังจับพิกัด...' : 'ดึงพิกัดปัจจุบัน'}
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <input
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="Latitude"
                className="rounded-md border border-[#EAEAEA] bg-white px-2.5 py-1.5 font-mono text-xs"
              />
              <input
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="Longitude"
                className="rounded-md border border-[#EAEAEA] bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#2F3437]">รายละเอียดสถานการณ์ *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ระดับน้ำ จำนวนผู้สูงอายุ/เด็ก หรือสิ่งที่ต้องการด่วน..."
              className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />
          </div>

          <ImagePicker value={imageUrl} onChange={setImageUrl} label="แนบภาพสถานการณ์ (ไม่บังคับ)" />

          {error && (
            <div className="rounded-md bg-[#FDEBEC] px-3 py-2 text-xs text-[#9F2F2D]">{error}</div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-[#B4232A] py-3 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-[#9F2F2D] disabled:opacity-50"
          >
            {submitting ? 'กำลังส่งคำร้อง...' : 'ส่งคำร้องขอความช่วยเหลือ'}
          </button>
        </form>
      </div>
    </div>
  );
}
