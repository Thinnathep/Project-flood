import { api } from './api';
import { getConsentStatus, getEmergencyProfile } from './consent';
import { enqueueSos } from './offlineQueue';
import type { HelpRequest, SosTriggerSource, User } from '../types';

export interface GpsSnapshot {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  cached: boolean;
}

export interface DeviceTelemetry {
  battery_level: number | null;
  network_type: string;
  device_info: string;
  consent_given: boolean;
}

export interface RapidSosOutcome {
  mode: 'online_sent' | 'offline_queued';
  request?: HelpRequest;
  gps: GpsSnapshot;
  telemetry: DeviceTelemetry;
  smsUri: string;
  smsBody: string;
  errorMessage?: string;
}

const LAST_GPS_KEY = 'pf_last_gps_v2';

function readCachedGps(): GpsSnapshot | null {
  try {
    const raw = localStorage.getItem(LAST_GPS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat: number; lng: number; acc: number | null };
    if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
      return { latitude: parsed.lat, longitude: parsed.lng, accuracy: parsed.acc, cached: true };
    }
  } catch {
    // ignore
  }
  return null;
}

function saveCachedGps(lat: number, lng: number, acc: number | null) {
  try {
    localStorage.setItem(LAST_GPS_KEY, JSON.stringify({ lat, lng, acc, ts: Date.now() }));
  } catch {
    // ignore
  }
}

export async function captureGpsOfflineFriendly(): Promise<GpsSnapshot> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return readCachedGps() || { latitude: null, longitude: null, accuracy: null, cached: false };
  }

  const getPos = (highAccuracy: boolean, timeoutMs: number, maxAgeMs: number) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: highAccuracy,
        timeout: timeoutMs,
        maximumAge: maxAgeMs,
      });
    });

  try {
    // First attempt: high-accuracy GPS chip lock (works even without mobile internet!)
    const pos = await getPos(true, 6500, 15000);
    saveCachedGps(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
    return {
      latitude: Number(pos.coords.latitude.toFixed(6)),
      longitude: Number(pos.coords.longitude.toFixed(6)),
      accuracy: Math.round(pos.coords.accuracy),
      cached: false,
    };
  } catch {
    try {
      // Fallback for low-spec / indoor devices: coarse & cached position
      const pos = await getPos(false, 4000, 600000);
      saveCachedGps(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
      return {
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Math.round(pos.coords.accuracy),
        cached: false,
      };
    } catch {
      return readCachedGps() || { latitude: null, longitude: null, accuracy: null, cached: false };
    }
  }
}

export async function collectLawfulTelemetry(): Promise<DeviceTelemetry> {
  const consent = getConsentStatus();
  const consentGiven = consent === 'accepted';

  const nav = navigator as Navigator & {
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
    connection?: { effectiveType?: string; type?: string; saveData?: boolean };
  };

  let batteryLevel: number | null = null;
  let networkType = navigator.onLine ? 'online' : 'offline';
  let deviceInfo = 'consent-minimal';

  if (consentGiven) {
    try {
      if (typeof nav.getBattery === 'function') {
        const b = await nav.getBattery();
        batteryLevel = Math.round(b.level * 100);
      }
    } catch {
      batteryLevel = null;
    }

    if (!navigator.onLine) {
      networkType = 'offline';
    } else if (nav.connection?.effectiveType) {
      networkType = nav.connection.effectiveType + (nav.connection.saveData ? ' (save-data)' : '');
    }

    const ua = navigator.userAgent || '';
    const os = /Android/i.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
      ? 'Windows'
      : /Mac/i.test(ua)
      ? 'macOS'
      : 'Web';
    deviceInfo = `${os} • ${window.innerWidth}x${window.innerHeight} • lang:${navigator.language || 'th'}`;
  }

  return {
    battery_level: batteryLevel,
    network_type: networkType,
    device_info: deviceInfo,
    consent_given: consentGiven,
  };
}

export function buildEmergencySms(params: {
  gps: GpsSnapshot;
  telemetry: DeviceTelemetry;
  name?: string;
  phone?: string;
  district?: string;
  medicalNote?: string;
  targetNumber?: string;
}): { smsUri: string; smsBody: string } {
  const coordText =
    params.gps.latitude !== null && params.gps.longitude !== null
      ? `GPS: ${params.gps.latitude},${params.gps.longitude}${
          params.gps.accuracy ? ` (±${params.gps.accuracy}m)` : ''
        }\nMap: https://maps.google.com/?q=${params.gps.latitude},${params.gps.longitude}`
      : 'GPS: รอสัญญาณดาวเทียม';

  const parts = [
    '[SOS น้ำท่วมเชียงราย]',
    params.name ? `ชื่อ: ${params.name}` : null,
    params.phone ? `โทร: ${params.phone}` : null,
    params.district ? `พื้นที่: อ.${params.district}` : null,
    coordText,
    params.telemetry.battery_level !== null ? `แบต: ${params.telemetry.battery_level}%` : null,
    params.medicalNote ? `ข้อมูลสำคัญ: ${params.medicalNote}` : null,
    `เวลา: ${new Date().toLocaleTimeString('th-TH')}`,
  ].filter(Boolean);

  const smsBody = parts.join('\n');
  const target = (params.targetNumber || '1784').replace(/[^0-9+]/g, '') || '1784';
  const isIos = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const sep = isIos ? '&' : '?';
  const smsUri = `sms:${target}${sep}body=${encodeURIComponent(smsBody)}`;
  return { smsUri, smsBody };
}

export async function dispatchRapidSos(
  triggerSource: SosTriggerSource,
  user: User | null
): Promise<RapidSosOutcome> {
  const profile = getEmergencyProfile();
  const [gps, telemetry] = await Promise.all([
    captureGpsOfflineFriendly(),
    collectLawfulTelemetry(),
  ]);

  const reporterName = profile.name.trim() || user?.name || 'ผู้ประสบภัย (SOS ฉุกเฉิน)';
  const reporterPhone = profile.phone.trim() || 'ไม่ได้ระบุเบอร์ (SOS ด่วน)';
  const district = profile.district || 'เมืองเชียงราย';

  const locationText =
    gps.latitude !== null && gps.longitude !== null
      ? `พิกัด GPS ฉุกเฉิน (${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)})${
          gps.cached ? ' [พิกัดล่าสุดในเครื่อง]' : ''
        }`
      : 'ส่งสัญญาณ SOS ด่วน (ไม่สามารถจับ GPS ได้)';

  const descriptionParts = [
    'ขอความช่วยเหลือฉุกเฉินเร่งด่วน (ส่งผ่านระบบ Rapid SOS)',
    profile.medical_note.trim() ? `หมายเหตุผู้ประสบภัย: ${profile.medical_note.trim()}` : null,
  ].filter(Boolean);

  const payload: Record<string, unknown> = {
    reporter_name: reporterName,
    reporter_phone: reporterPhone,
    emergency_type: 'evacuation',
    urgency_level: 5,
    people_count: 1,
    district,
    location_text: locationText,
    latitude: gps.latitude,
    longitude: gps.longitude,
    description: descriptionParts.join(' • '),
    gps_accuracy: gps.accuracy,
    battery_level: telemetry.battery_level,
    network_type: telemetry.network_type,
    device_info: telemetry.device_info,
    trigger_source: triggerSource,
    offline_captured_at: new Date().toISOString(),
    consent_given: telemetry.consent_given,
  };

  const { smsUri, smsBody } = buildEmergencySms({
    gps,
    telemetry,
    name: reporterName,
    phone: profile.phone.trim() || undefined,
    district,
    medicalNote: profile.medical_note.trim() || undefined,
    targetNumber: profile.emergency_sms_to || '1784',
  });

  // Attempt online transmission with strict timeout so weak-signal phones don't hang forever
  if (navigator.onLine) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 7500);
      const res = await fetch('/api/help-requests', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { request: HelpRequest };
        return {
          mode: 'online_sent',
          request: data.request,
          gps,
          telemetry,
          smsUri,
          smsBody,
        };
      }
    } catch {
      // Fall through cleanly to offline queue + SMS fallback
    }
  }

  // Offline or weak network: persist in IndexedDB queue for automatic retry
  await enqueueSos(payload);
  return {
    mode: 'offline_queued',
    gps,
    telemetry,
    smsUri,
    smsBody,
    errorMessage: 'สัญญาณอินเทอร์เน็ตไม่พร้อม ระบบบันทึกพิกัดไว้ในเครื่องแล้วและจะส่งอัตโนมัติทันทีที่มีสัญญาณ',
  };
}

// Re-export helper to allow manual form offline fallback too
export async function submitFormOrQueue(payload: Record<string, unknown>): Promise<{
  mode: 'online_sent' | 'offline_queued';
  request?: HelpRequest;
}> {
  if (navigator.onLine) {
    try {
      const res = await api.createHelpRequest(payload);
      return { mode: 'online_sent', request: res.request };
    } catch (err) {
      // Only queue on network failure, rethrow validation 4xx errors
      if (err instanceof TypeError) {
        await enqueueSos({ ...payload, trigger_source: 'offline_sync' });
        return { mode: 'offline_queued' };
      }
      throw err;
    }
  }
  await enqueueSos({ ...payload, trigger_source: 'offline_sync' });
  return { mode: 'offline_queued' };
}
