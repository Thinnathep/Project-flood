export type PerishabilityType =
  | 'fresh_cooked'
  | 'perishable_short'
  | 'shelf_stable'
  | 'medicine'
  | 'non_perishable';

export type OriginScope = 'chiang_rai' | 'domestic_th' | 'international';

export type ExpiryState = 'expired' | 'expiring_7d' | 'expiring_30d' | 'ok' | 'no_expiry';

export const DEFAULT_TRANSIT_DAYS: Record<OriginScope, number> = {
  chiang_rai: 1,
  domestic_th: 4,
  international: 14,
};

export const DISTRIBUTION_BUFFER_DAYS: Record<PerishabilityType, Record<OriginScope, number>> = {
  fresh_cooked: { chiang_rai: 0, domestic_th: 999, international: 999 },
  perishable_short: { chiang_rai: 2, domestic_th: 6, international: 999 },
  shelf_stable: { chiang_rai: 14, domestic_th: 25, international: 60 },
  medicine: { chiang_rai: 30, domestic_th: 55, international: 150 },
  non_perishable: { chiang_rai: 0, domestic_th: 0, international: 0 },
};

export interface ShippingValidationResult {
  allowed: boolean;
  level: 'ok' | 'warning' | 'blocked';
  message: string;
  minRequiredDays: number;
  daysUntilExpiry: number | null;
  remainingAfterTransit: number | null;
}

export function toIsoDate(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export function computeDaysUntilExpiry(expiresAt: string | Date | null | undefined): number | null {
  const iso = toIsoDate(expiresAt);
  if (!iso) return null;
  const parsed = new Date(`${iso}T23:59:59Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const diffMs = parsed.getTime() - Date.now();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function computeExpiryState(expiresAt: string | Date | null | undefined): ExpiryState {
  const days = computeDaysUntilExpiry(expiresAt);
  if (days === null) return 'no_expiry';
  if (days < 0) return 'expired';
  if (days <= 7) return 'expiring_7d';
  if (days <= 30) return 'expiring_30d';
  return 'ok';
}

export function validateDonationShippingAndExpiry(params: {
  perishability: PerishabilityType;
  originScope: OriginScope;
  estimatedTransitDays?: number;
  expiresAt?: string | null;
}): ShippingValidationResult {
  const { perishability, originScope } = params;
  const transitDays = Math.max(
    1,
    Math.min(60, Math.round(params.estimatedTransitDays || DEFAULT_TRANSIT_DAYS[originScope]))
  );

  if (perishability === 'non_perishable') {
    return {
      allowed: true,
      level: 'ok',
      message: 'อุปกรณ์/เครื่องนุ่งห่มไม่จำกัดวันหมดอายุ สามารถจัดส่งได้ทั้งในประเทศและต่างประเทศ',
      minRequiredDays: 0,
      daysUntilExpiry: computeDaysUntilExpiry(params.expiresAt),
      remainingAfterTransit: null,
    };
  }

  // Hard block impossible perishables over long-distance transit
  if (perishability === 'fresh_cooked' && originScope !== 'chiang_rai') {
    return {
      allowed: false,
      level: 'blocked',
      message:
        'อาหารปรุงสุก/อาหารสดรับเฉพาะพื้นที่ จ.เชียงราย (จัดส่ง ≤1 วัน) เพื่อป้องกันอาหารบูดเสียระหว่างขนส่ง',
      minRequiredDays: 1,
      daysUntilExpiry: computeDaysUntilExpiry(params.expiresAt),
      remainingAfterTransit: null,
    };
  }

  if (perishability === 'perishable_short' && originScope === 'international') {
    return {
      allowed: false,
      level: 'blocked',
      message:
        'ของเสียง่ายระยะสั้น (เช่น นมพาสเจอร์ไรส์/เบเกอรี่) ไม่รองรับการส่งจากต่างประเทศ เนื่องจากระยะขนส่งนานกว่าอายุสินค้า',
      minRequiredDays: 21,
      daysUntilExpiry: computeDaysUntilExpiry(params.expiresAt),
      remainingAfterTransit: null,
    };
  }

  const bufferDays = DISTRIBUTION_BUFFER_DAYS[perishability][originScope];
  const minRequiredDays = transitDays + bufferDays;
  const daysUntilExpiry = computeDaysUntilExpiry(params.expiresAt);

  if (perishability === 'fresh_cooked') {
    return {
      allowed: true,
      level: 'warning',
      message: 'อาหารปรุงสุกต้องส่งถึงคลัง/ศูนย์พักพิงใน จ.เชียงราย และแจกจ่ายภายใน 24 ชั่วโมง',
      minRequiredDays: 1,
      daysUntilExpiry,
      remainingAfterTransit: daysUntilExpiry !== null ? daysUntilExpiry - transitDays : 0,
    };
  }

  // For perishable_short, shelf_stable, medicine -> require expiry date when shipping far
  if (daysUntilExpiry === null) {
    if (originScope !== 'chiang_rai' || perishability === 'medicine') {
      return {
        allowed: false,
        level: 'blocked',
        message: `กรุณาระบุวันหมดอายุของสินค้า (ต้องมีอายุคงเหลืออย่างน้อย ${minRequiredDays} วัน รวมระยะขนส่ง ${transitDays} วัน + เผื่อแจกจ่าย ${bufferDays} วัน)`,
        minRequiredDays,
        daysUntilExpiry: null,
        remainingAfterTransit: null,
      };
    }
    return {
      allowed: true,
      level: 'warning',
      message: 'แนะนำให้ระบุวันหมดอายุ เพื่อให้คลังจัดลำดับจ่ายแบบ FEFO (หมดอายุก่อนจ่ายก่อน)',
      minRequiredDays,
      daysUntilExpiry: null,
      remainingAfterTransit: null,
    };
  }

  if (daysUntilExpiry < 0) {
    return {
      allowed: false,
      level: 'blocked',
      message: 'ไม่สามารถรับบริจาคสินค้าที่หมดอายุแล้วได้ เพื่อความปลอดภัยของผู้ประสบภัย',
      minRequiredDays,
      daysUntilExpiry,
      remainingAfterTransit: daysUntilExpiry - transitDays,
    };
  }

  const remainingAfterTransit = daysUntilExpiry - transitDays;
  if (daysUntilExpiry < minRequiredDays) {
    return {
      allowed: false,
      level: 'blocked',
      message: `วันหมดอายุสั้นเกินระยะขนส่ง (เหลือ ${daysUntilExpiry} วัน แต่ต้องมีอย่างน้อย ${minRequiredDays} วัน = ขนส่ง ${transitDays} วัน + เผื่อแจกจ่าย ${bufferDays} วัน)`,
      minRequiredDays,
      daysUntilExpiry,
      remainingAfterTransit,
    };
  }

  return {
    allowed: true,
    level: 'ok',
    message: `ผ่านเกณฑ์อายุสินค้า (หลังถึงคลังคาดว่าจะเหลืออายุ ~${remainingAfterTransit} วัน พร้อมเข้าระบบจัดจ่าย FEFO)`,
    minRequiredDays,
    daysUntilExpiry,
    remainingAfterTransit,
  };
}
