import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  WifiOff,
  RefreshCw,
  MessageSquareText,
  Copy,
  Check,
  X,
  SlidersHorizontal,
  Volume2,
  MapPin,
} from 'lucide-react';
import type { SosTriggerSource, User } from '../types';
import { dispatchRapidSos, type RapidSosOutcome } from '../lib/sosEngine';
import { flushSosQueue, listQueuedSos } from '../lib/offlineQueue';
import { getEmergencyProfile } from '../lib/consent';

interface EmergencySosWidgetProps {
  user: User | null;
  onSynced?: () => void;
  onOpenSettings: () => void;
}

const TAP_WINDOW_MS = 4000;
const REQUIRED_TAPS = 5;

export function EmergencySosWidget({ user, onSynced, onOpenSettings }: EmergencySosWidgetProps) {
  const [tapCount, setTapCount] = useState(0);
  const [volumeCount, setVolumeCount] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [pendingTrigger, setPendingTrigger] = useState<SosTriggerSource>('rapid_tap_sos');
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<RapidSosOutcome | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [syncedBanner, setSyncedBanner] = useState('');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const tapTimestamps = useRef<number[]>([]);
  const volTimestamps = useRef<number[]>([]);
  const shakeTimestamps = useRef<number[]>([]);
  const countdownTimer = useRef<number | null>(null);

  const refreshQueueCount = useCallback(async () => {
    const list = await listQueuedSos();
    setQueuedCount(list.length);
  }, []);

  const attemptSyncQueue = useCallback(async () => {
    if (!navigator.onLine) return;
    const list = await listQueuedSos();
    if (list.length === 0) return;
    setSyncingQueue(true);
    try {
      const res = await flushSosQueue();
      setQueuedCount(res.remaining);
      if (res.synced.length > 0) {
        const codes = res.synced.map((r) => r.tracking_code).join(', ');
        setSyncedBanner(`ส่งคำร้อง SOS ที่ค้างไว้สำเร็จแล้ว: ${codes}`);
        onSynced?.();
        window.setTimeout(() => setSyncedBanner(''), 8000);
      }
    } finally {
      setSyncingQueue(false);
    }
  }, [onSynced]);

  const startCountdown = useCallback(
    (source: SosTriggerSource) => {
      if (countdown !== null || sending) return;
      setPendingTrigger(source);
      setOutcome(null);
      setInfoOpen(false);
      setCountdown(3);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([120, 80, 120]);
      }
    },
    [countdown, sending]
  );

  const cancelCountdown = useCallback(() => {
    if (countdownTimer.current) {
      window.clearTimeout(countdownTimer.current);
      countdownTimer.current = null;
    }
    setCountdown(null);
    setTapCount(0);
    setVolumeCount(0);
    tapTimestamps.current = [];
    volTimestamps.current = [];
  }, []);

  const executeSos = useCallback(
    async (source: SosTriggerSource) => {
      setCountdown(null);
      setSending(true);
      try {
        const result = await dispatchRapidSos(source, user);
        setOutcome(result);
        await refreshQueueCount();
        if (result.mode === 'online_sent') {
          onSynced?.();
        }
      } finally {
        setSending(false);
        setTapCount(0);
        setVolumeCount(0);
        tapTimestamps.current = [];
        volTimestamps.current = [];
      }
    },
    [user, onSynced, refreshQueueCount]
  );

  // Countdown tick
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      executeSos(pendingTrigger);
      return;
    }
    countdownTimer.current = window.setTimeout(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => {
      if (countdownTimer.current) window.clearTimeout(countdownTimer.current);
    };
  }, [countdown, pendingTrigger, executeSos]);

  // Network listeners + offline queue auto-sync
  useEffect(() => {
    refreshQueueCount();
    if (navigator.onLine) {
      attemptSyncQueue();
    }

    const onOnline = () => {
      setIsOnline(true);
      attemptSyncQueue();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const interval = window.setInterval(() => {
      if (navigator.onLine) attemptSyncQueue();
    }, 30000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(interval);
    };
  }, [refreshQueueCount, attemptSyncQueue]);

  // Volume-Down x5 hardware/keyboard listener (fires where OS/browser exposes AudioVolumeDown)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'AudioVolumeDown' || e.key === 'VolumeDown' || e.code === 'VolumeDown') {
        const now = Date.now();
        volTimestamps.current = volTimestamps.current.filter((t) => now - t < TAP_WINDOW_MS);
        volTimestamps.current.push(now);
        setVolumeCount(volTimestamps.current.length);
        if (volTimestamps.current.length >= REQUIRED_TAPS) {
          volTimestamps.current = [];
          setVolumeCount(0);
          startCountdown('volume_key_sos');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startCountdown]);

  // Optional Shake-to-SOS listener (when enabled in Emergency Profile)
  useEffect(() => {
    const onMotion = (e: DeviceMotionEvent) => {
      const profile = getEmergencyProfile();
      if (!profile.shake_sos_enabled) return;
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      if (magnitude > 24) {
        const now = Date.now();
        const last = shakeTimestamps.current[shakeTimestamps.current.length - 1] || 0;
        if (now - last > 350) {
          shakeTimestamps.current = shakeTimestamps.current.filter((t) => now - t < 2500);
          shakeTimestamps.current.push(now);
          if (shakeTimestamps.current.length >= 4) {
            shakeTimestamps.current = [];
            startCountdown('shake_sos');
          }
        }
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [startCountdown]);

  function handleRapidTap() {
    const now = Date.now();
    tapTimestamps.current = tapTimestamps.current.filter((t) => now - t < TAP_WINDOW_MS);
    tapTimestamps.current.push(now);
    const count = tapTimestamps.current.length;
    setTapCount(count);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(35);
    }
    if (count >= REQUIRED_TAPS) {
      tapTimestamps.current = [];
      setTapCount(0);
      startCountdown('rapid_tap_sos');
    } else {
      window.setTimeout(() => {
        const latest = tapTimestamps.current.filter((t) => Date.now() - t < TAP_WINDOW_MS);
        setTapCount(latest.length);
      }, TAP_WINDOW_MS + 50);
    }
  }

  async function handleCopySms() {
    if (!outcome) return;
    try {
      await navigator.clipboard.writeText(outcome.smsBody);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <>
      {/* Offline / Pending Sync Top Status Strip */}
      {(!isOnline || queuedCount > 0 || syncedBanner) && (
        <div className="pointer-events-none fixed inset-x-0 top-14 z-30 mx-auto max-w-5xl px-3">
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-[#1A1A1A] px-3.5 py-2 text-xs text-white">
            <div className="flex items-center gap-2">
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#FBF3DB]" />
              <span>
                {syncedBanner
                  ? syncedBanner
                  : !isOnline
                  ? `โหมดออฟไลน์ — แตะปุ่ม SOS 5 ครั้งเพื่อจับพิกัด GPS และส่งผ่าน SMS ได้ทันที${
                      queuedCount > 0 ? ` (รอซิงก์ ${queuedCount} รายการ)` : ''
                    }`
                  : `มีสัญญาณ SOS ออฟไลน์รอส่ง ${queuedCount} รายการ`}
              </span>
            </div>
            {isOnline && queuedCount > 0 && (
              <button
                type="button"
                onClick={attemptSyncQueue}
                disabled={syncingQueue}
                className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/25"
              >
                <RefreshCw className={`h-3 w-3 ${syncingQueue ? 'animate-spin' : ''}`} />
                ส่งทันที
              </button>
            )}
          </div>
        </div>
      )}

      {/* Floating Compact 5-Tap SOS Trigger */}
      <div className="pointer-events-none fixed right-3 bottom-[76px] z-30 flex flex-col items-end gap-2 lg:right-5 lg:bottom-5">
        {(tapCount > 0 || volumeCount > 0) && countdown === null && (
          <div className="pointer-events-auto pf-animate-page rounded-md border border-[#F6C8CB] bg-[#FDEBEC] px-2.5 py-1 text-[11px] font-semibold text-[#9F2F2D]">
            {volumeCount > 0
              ? `ปุ่มลดเสียง ${volumeCount}/${REQUIRED_TAPS} — กดซ้ำเพื่อส่ง SOS`
              : `แตะอีก ${REQUIRED_TAPS - tapCount} ครั้ง เพื่อส่ง SOS`}
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            aria-label="วิธีใช้และตั้งค่า SOS ฉุกเฉิน"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#EAEAEA] bg-white text-[#2F3437] shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:bg-[#F7F6F3]"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleRapidTap}
            aria-label="ปุ่มฉุกเฉิน SOS แตะรัว 5 ครั้ง"
            className="flex h-11 items-center gap-1.5 rounded-lg border border-[#9F2F2D] bg-[#B4232A] px-3.5 text-xs font-bold text-white shadow-[0_2px_8px_rgba(180,35,42,0.2)] active:scale-95"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>SOS {tapCount > 0 ? `${tapCount}/5` : '×5'}</span>
          </button>
        </div>
      </div>

      {/* Quick Info / Trigger Sheet */}
      {infoOpen && (
        <div
          className="pf-animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={() => setInfoOpen(false)}
        >
          <div
            className="pf-animate-sheet w-full max-w-md rounded-t-2xl border border-[#EAEAEA] bg-white p-5 sm:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A1A1A]">
                <AlertTriangle className="h-4 w-4 text-[#B4232A]" />
                ระบบส่งสัญญาณ SOS ฉุกเฉิน (รองรับออฟไลน์)
              </div>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                className="rounded p-1 text-[#6B6B68] hover:bg-[#F7F6F3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#2F3437]">
              <div className="rounded-lg border border-[#EAEAEA] bg-[#F7F6F3] p-3">
                <div className="font-semibold text-[#1A1A1A]">ช่องทางเรียก SOS ด่วน 3 วิธี</div>
                <ul className="mt-1.5 space-y-1 text-[#6B6B68]">
                  <li>1. แตะปุ่มสีแดง <strong>SOS ×5</strong> มุมขวาล่าง 5 ครั้งภายใน 4 วินาที</li>
                  <li>
                    2. กดปุ่มลดเสียง <kbd className="rounded border border-[#EAEAEA] bg-white px-1 font-mono">Vol -</kbd> 5 ครั้ง
                    (รองรับเฉพาะอุปกรณ์/เบราว์เซอร์ที่เปิดสิทธิ์ปุ่มลดเสียง)
                  </li>
                  <li>3. โหมดเขย่ามือถือ (เปิดได้ที่ตั้งค่าโปรไฟล์ SOS)</li>
                </ul>
              </div>

              <div className="rounded-lg border border-[#EAEAEA] p-3">
                <div className="flex items-center gap-1.5 font-semibold text-[#1A1A1A]">
                  <Volume2 className="h-3.5 w-3.5 text-[#1F6C9F]" />
                  เมื่อไม่มีอินเทอร์เน็ตหรือสัญญาณอ่อน
                </div>
                <p className="mt-1 text-[#6B6B68]">
                  ชิป GPS ในมือถือยังจับพิกัดได้แม้ไม่มีเน็ต ระบบจะเก็บคำร้องไว้ในเครื่องเพื่อส่งอัตโนมัติทันทีที่มีสัญญาณ
                  และสร้างข้อความ <strong>SMS พิกัดฉุกเฉิน</strong> ให้กดส่งผ่านสัญญาณมือถือปกติได้ทันที
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setInfoOpen(false);
                  onOpenSettings();
                }}
                className="flex-1 rounded-md border border-[#EAEAEA] bg-white px-3 py-2.5 text-xs font-semibold text-[#1A1A1A] hover:bg-[#F7F6F3]"
              >
                ตั้งค่าโปรไฟล์ / เขย่าเครื่อง
              </button>
              <button
                type="button"
                onClick={() => startCountdown('rapid_tap_sos')}
                className="flex-1 rounded-md bg-[#B4232A] px-3 py-2.5 text-xs font-bold text-white hover:bg-[#9F2F2D]"
              >
                ส่งสัญญาณ SOS ทันที
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3-Second Cancelable Countdown Modal */}
      {(countdown !== null || sending) && (
        <div className="pf-animate-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="pf-animate-popup w-full max-w-sm rounded-xl border border-[#F6C8CB] bg-white p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FDEBEC] font-mono text-2xl font-bold text-[#9F2F2D]">
              {sending ? '...' : countdown}
            </div>
            <h2 className="mt-3 text-base font-bold text-[#1A1A1A]">
              {sending ? 'กำลังดึงพิกัด GPS และส่ง SOS...' : 'กำลังส่งสัญญาณขอความช่วยเหลือ'}
            </h2>
            <p className="mt-1 text-xs text-[#6B6B68]">
              ระบบจะแนบพิกัด GPS และข้อมูลเครื่องที่ได้รับอนุญาต หากไม่มีเน็ตจะสลับเป็นคิวออฟไลน์และ SMS อัตโนมัติ
            </p>
            {!sending && (
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={cancelCountdown}
                  className="flex-1 rounded-md border border-[#EAEAEA] bg-[#F7F6F3] py-2.5 text-xs font-semibold text-[#1A1A1A]"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => executeSos(pendingTrigger)}
                  className="flex-1 rounded-md bg-[#B4232A] py-2.5 text-xs font-bold text-white"
                >
                  ส่งทันที
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Result & Offline SMS Fallback Modal */}
      {outcome && (
        <div
          className="pf-animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setOutcome(null)}
        >
          <div
            className="pf-animate-sheet w-full max-w-md rounded-t-2xl border border-[#EAEAEA] bg-white p-5 sm:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span
                  className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    outcome.mode === 'online_sent'
                      ? 'bg-[#EDF3EC] text-[#346538]'
                      : 'bg-[#FBF3DB] text-[#956400]'
                  }`}
                >
                  {outcome.mode === 'online_sent'
                    ? 'ส่งสัญญาณเข้าศูนย์แล้ว'
                    : 'บันทึกคิวออฟไลน์แล้ว (รอสัญญาณเน็ต)'}
                </span>
                <h2 className="mt-1.5 text-base font-bold text-[#1A1A1A]">
                  {outcome.mode === 'online_sent' && outcome.request
                    ? `รหัสติดตาม: ${outcome.request.tracking_code}`
                    : 'พร้อมส่งพิกัดผ่าน SMS แบบไม่ใช้เน็ต'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOutcome(null)}
                className="rounded p-1 text-[#6B6B68] hover:bg-[#F7F6F3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {outcome.errorMessage && (
              <p className="mt-2 rounded-lg bg-[#FBF3DB] p-2.5 text-xs text-[#956400]">
                {outcome.errorMessage}
              </p>
            )}

            <div className="mt-3 rounded-lg border border-[#EAEAEA] bg-[#F7F6F3] p-3 font-mono text-xs text-[#2F3437]">
              <div className="flex items-center gap-1.5 font-sans font-semibold text-[#1A1A1A]">
                <MapPin className="h-3.5 w-3.5 text-[#B4232A]" />
                {outcome.gps.latitude !== null && outcome.gps.longitude !== null
                  ? `${outcome.gps.latitude}, ${outcome.gps.longitude} ${
                      outcome.gps.accuracy ? `(±${outcome.gps.accuracy}m)` : ''
                    }`
                  : 'ไม่พบสัญญาณ GPS'}
              </div>
              <div className="mt-1.5 font-sans text-[11px] text-[#6B6B68]">
                แบตเตอรี่: {outcome.telemetry.battery_level !== null ? `${outcome.telemetry.battery_level}%` : '—'} •
                เครือข่าย: {outcome.telemetry.network_type}
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <a
                href={outcome.smsUri}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#1A1A1A] px-4 py-3 text-xs font-semibold text-white hover:bg-[#333333]"
              >
                <MessageSquareText className="h-4 w-4" />
                ส่งพิกัดผ่าน SMS ทันที (ไม่ต้องใช้อินเทอร์เน็ต)
              </a>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopySms}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs font-medium text-[#2F3437] hover:bg-[#F7F6F3]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#346538]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'คัดลอกแล้ว' : 'คัดลอกข้อความพิกัด'}
                </button>
                <button
                  type="button"
                  onClick={() => setOutcome(null)}
                  className="rounded-md border border-[#EAEAEA] bg-[#F7F6F3] px-3 py-2 text-xs font-medium text-[#2F3437]"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
