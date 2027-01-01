export interface AntiFraudAssessment {
  blocked: boolean;
  blockReason?: string;
  riskScore: number;
  riskFlags: string[];
}

// Chiang Rai approximate bounding box + Thailand bounding box
const CHIANG_RAI_BOUNDS = { minLat: 18.95, maxLat: 20.6, minLng: 99.1, maxLng: 100.7 };
const THAILAND_BOUNDS = { minLat: 5.5, maxLat: 20.6, minLng: 97.3, maxLng: 105.7 };

const SPAM_URL_REGEX = /(https?:\/\/|www\.|bit\.ly|line\.me\/ti|casino|slot|bet|พนัน|สล็อต|แทงบอล|เว็บตรง)/i;

export function isSuspiciousPhone(rawPhone: string): boolean {
  const cleaned = rawPhone.replace(/[\s\-().]/g, '');
  if (!cleaned) return true;
  if (cleaned.includes('SOS')) return false; // rapid SOS fallback placeholder
  // Accept Thai 9-10 digits starting with 0, or international +... 8-15 digits
  const validFormat = /^(0[2-9]\d{7,8}|\+\d{8,15})$/.test(cleaned);
  if (!validFormat) return true;
  // Detect repeated single digit or obvious fake sequences
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (/^(\d)\1{6,}$/.test(digitsOnly)) return true;
  if (
    digitsOnly.includes('12345678') ||
    digitsOnly.includes('98765432') ||
    digitsOnly === '0800000000' ||
    digitsOnly === '0811111111' ||
    digitsOnly === '0899999999'
  ) {
    return true;
  }
  return false;
}

export function checkHoneypotAndTiming(
  body: Record<string, unknown>,
  skipTiming = false
): { blocked: boolean; blockReason?: string; fastSubmit: boolean } {
  const hp = String(body._hp ?? body.website_url ?? '').trim();
  if (hp.length > 0) {
    return {
      blocked: true,
      blockReason: 'ระบบตรวจพบการส่งข้อมูลผิดปกติ (Anti-Bot Trap)',
      fastSubmit: true,
    };
  }

  let fastSubmit = false;
  if (!skipTiming && body._form_started_at) {
    const started = Number(body._form_started_at);
    if (Number.isFinite(started) && started > 0) {
      const elapsedMs = Date.now() - started;
      if (elapsedMs >= 0 && elapsedMs < 1100) {
        fastSubmit = true;
      }
    }
  }
  return { blocked: false, fastSubmit };
}

export function assessSubmissionRisk(params: {
  body: Record<string, unknown>;
  phone?: string;
  textToScan?: string;
  latitude?: number | null;
  longitude?: number | null;
  quantity?: number | null;
  isAuthenticated?: boolean;
  isRapidSos?: boolean;
  recentDuplicateCount?: number;
}): AntiFraudAssessment {
  const flags: string[] = [];
  let score = 0;

  // 1. Invisible Honeypot & Fast-Bot Timing
  const trap = checkHoneypotAndTiming(params.body, Boolean(params.isRapidSos));
  if (trap.blocked) {
    return { blocked: true, blockReason: trap.blockReason, riskScore: 100, riskFlags: ['honeypot_triggered'] };
  }
  if (trap.fastSubmit) {
    score += 45;
    flags.push('fast_bot_submit');
  }

  // 2. Phone Sanity
  if (params.phone && !params.isRapidSos && isSuspiciousPhone(params.phone)) {
    score += 30;
    flags.push('invalid_phone_pattern');
  }

  // 3. Spam links / gibberish
  const text = (params.textToScan || '').trim();
  if (text && SPAM_URL_REGEX.test(text)) {
    score += 45;
    flags.push('spam_link_detected');
  }
  if (text.length >= 6 && /(.)\1{9,}/.test(text)) {
    score += 25;
    flags.push('repeated_characters');
  }

  // 4. GPS Geofence check
  if (
    params.latitude !== null &&
    params.latitude !== undefined &&
    params.longitude !== null &&
    params.longitude !== undefined &&
    Number.isFinite(params.latitude) &&
    Number.isFinite(params.longitude)
  ) {
    const lat = params.latitude;
    const lng = params.longitude;
    const inChiangRai =
      lat >= CHIANG_RAI_BOUNDS.minLat &&
      lat <= CHIANG_RAI_BOUNDS.maxLat &&
      lng >= CHIANG_RAI_BOUNDS.minLng &&
      lng <= CHIANG_RAI_BOUNDS.maxLng;
    const inThailand =
      lat >= THAILAND_BOUNDS.minLat &&
      lat <= THAILAND_BOUNDS.maxLat &&
      lng >= THAILAND_BOUNDS.minLng &&
      lng <= THAILAND_BOUNDS.maxLng;

    if (!inThailand) {
      score += 40;
      flags.push('outside_thailand_gps');
    } else if (!inChiangRai) {
      score += 15;
      flags.push('outside_chiangrai_gps');
    }
  }

  // 5. Recent duplicate submission from same phone or IP hash
  if ((params.recentDuplicateCount ?? 0) >= 3) {
    score += 45;
    flags.push('high_frequency_duplicate');
  } else if ((params.recentDuplicateCount ?? 0) >= 1) {
    score += 25;
    flags.push('duplicate_recent_15m');
  }

  // 6. Unusual donation quantity for unauthenticated guest
  if (
    params.quantity !== null &&
    params.quantity !== undefined &&
    params.quantity > 10000 &&
    !params.isAuthenticated
  ) {
    score += 30;
    flags.push('unusually_high_quantity');
  }

  return {
    blocked: false,
    riskScore: Math.min(100, score),
    riskFlags: flags,
  };
}
