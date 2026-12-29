export type ConsentStatus = 'unset' | 'accepted' | 'minimal';

export interface EmergencyProfile {
  name: string;
  phone: string;
  district: string;
  emergency_sms_to: string;
  medical_note: string;
  shake_sos_enabled: boolean;
}

const CONSENT_COOKIE = 'pf_consent';
const CONSENT_STORAGE = 'pf_consent_v2';
const PROFILE_STORAGE = 'pf_emergency_profile_v2';

export const DEFAULT_EMERGENCY_PROFILE: EmergencyProfile = {
  name: '',
  phone: '',
  district: 'เมืองเชียงราย',
  emergency_sms_to: '1784',
  medical_note: '',
  shake_sos_enabled: false,
};

export function getConsentStatus(): ConsentStatus {
  try {
    const ls = localStorage.getItem(CONSENT_STORAGE);
    if (ls === 'accepted' || ls === 'minimal') return ls;
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    const match = document.cookie
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${CONSENT_COOKIE}=`));
    if (match) {
      const val = match.slice(CONSENT_COOKIE.length + 1);
      if (val === 'accepted' || val === 'minimal') return val;
    }
  }
  return 'unset';
}

export function setConsentStatus(status: 'accepted' | 'minimal') {
  try {
    localStorage.setItem(CONSENT_STORAGE, status);
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    const maxAge = 60 * 60 * 24 * 180; // 180 days
    document.cookie = `${CONSENT_COOKIE}=${status}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
  }
}

export function getEmergencyProfile(): EmergencyProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE);
    if (!raw) return { ...DEFAULT_EMERGENCY_PROFILE };
    const parsed = JSON.parse(raw) as Partial<EmergencyProfile>;
    return {
      ...DEFAULT_EMERGENCY_PROFILE,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_EMERGENCY_PROFILE };
  }
}

export function saveEmergencyProfile(profile: EmergencyProfile) {
  try {
    localStorage.setItem(PROFILE_STORAGE, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors on low-spec devices
  }
}
