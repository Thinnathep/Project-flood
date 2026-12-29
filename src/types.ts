export interface User {
  id: number;
  name: string;
  email: string;
  role: 'member' | 'admin';
}

export interface AdminUser extends User {
  phone: string | null;
  is_banned: boolean;
  created_at: string;
}

export interface SafeZoneImage {
  id: number;
  safe_zone_id: number;
  image_url: string;
  caption: string | null;
  created_at: string;
}

export interface SafeZone {
  id: number;
  name: string;
  type: 'shelter' | 'hospital' | 'supply_hub';
  status: 'active' | 'full' | 'inactive';
  capacity: number;
  occupied: number;
  district: string;
  subdistrict: string | null;
  address: string;
  latitude: number;
  longitude: number;
  contact_name: string | null;
  contact_phone: string | null;
  details: string | null;
  updated_at: string;
  images?: SafeZoneImage[];
  image_count?: number;
  cover_image?: string | null;
  is_demo?: boolean;
}

export type SosTriggerSource =
  | 'manual_form'
  | 'rapid_tap_sos'
  | 'volume_key_sos'
  | 'shake_sos'
  | 'offline_sync';

export interface HelpRequest {
  id: number;
  tracking_code: string;
  user_id?: number | null;
  reporter_name: string;
  reporter_phone: string;
  emergency_type: 'flood' | 'landslide' | 'medical' | 'evacuation' | 'other';
  urgency_level: number;
  people_count: number;
  district: string;
  subdistrict: string | null;
  location_text: string;
  latitude: number | null;
  longitude: number | null;
  description: string;
  image_url?: string | null;
  status: 'pending' | 'verified' | 'in_progress' | 'resolved' | 'canceled';
  response_note: string | null;
  gps_accuracy?: number | null;
  battery_level?: number | null;
  network_type?: string | null;
  device_info?: string | null;
  trigger_source?: SosTriggerSource;
  offline_captured_at?: string | null;
  consent_given?: boolean;
  is_demo?: boolean;
  created_at: string;
  updated_at: string;
}

export type ItemCategory =
  | 'food_water'
  | 'medicine'
  | 'clothing'
  | 'equipment'
  | 'boat_rescue'
  | 'other';

export interface DonationRequest {
  id: number;
  title: string;
  category: ItemCategory;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  target_qty: number;
  received_qty: number;
  unit: string;
  location_name: string;
  district: string;
  status: 'open' | 'fulfilled' | 'closed';
  description: string | null;
  is_demo?: boolean;
  created_at: string;
}

export interface Donation {
  id: number;
  donation_request_id: number | null;
  request_title?: string | null;
  donor_name: string;
  donor_phone: string;
  items_summary: string;
  quantity: number;
  delivery_method: 'dropoff' | 'pickup' | 'shipping';
  status: 'pledged' | 'in_transit' | 'received' | 'canceled';
  note: string | null;
  is_demo?: boolean;
  created_at: string;
}

export interface LiveWaterStation {
  id: number;
  station_code: string;
  station_name: string;
  river_name: string;
  basin_name: string;
  agency_name: string;
  district: string;
  subdistrict: string;
  latitude: number;
  longitude: number;
  waterlevel_msl: number | null;
  min_bank: number | null;
  storage_percent: number | null;
  diff_wl_bank: string | null;
  diff_wl_bank_text: string | null;
  situation_level: number;
  status: 'normal' | 'warning' | 'danger';
  updated_at: string;
}

export interface LiveRainStation {
  id: number;
  station_name: string;
  district: string;
  subdistrict: string;
  agency_name: string;
  rain_24h: number;
  rain_1h: number;
  level: 'none' | 'light' | 'moderate' | 'heavy' | 'very_heavy';
  latitude: number | null;
  longitude: number | null;
  updated_at: string;
}

export interface LiveRainSummary {
  source: string;
  total_stations: number;
  raining_stations: number;
  heavy_rain_stations: number;
  max_rain_24h: number;
  max_station_name: string | null;
  top_stations: LiveRainStation[];
}

export interface LiveWeatherFlood {
  source: string;
  temperature_c: number | null;
  humidity_pct: number | null;
  precipitation_mm: number;
  wind_kmh: number | null;
  weather_code: number | null;
  observed_at: string | null;
  daily_forecast: { date: string; precipitation_sum: number; precipitation_prob: number }[];
  river_discharge: { date: string; discharge_m3s: number | null; discharge_mean_m3s: number | null }[];
}

export interface WaterReport {
  id: number;
  user_id?: number | null;
  reporter_name: string;
  district: string;
  location: string;
  water_source_type: 'river' | 'flood_area';
  water_source_name: string;
  water_level: number;
  status: 'normal' | 'warning' | 'danger';
  latitude: number | null;
  longitude: number | null;
  description: string | null;
  image_url: string | null;
  is_demo?: boolean;
  created_at: string;
}

export interface Volunteer {
  id: number;
  user_id?: number | null;
  full_name: string;
  phone: string;
  email: string | null;
  district: string;
  skills: string;
  availability: string;
  has_boat: boolean;
  has_vehicle: boolean;
  status: 'pending' | 'approved' | 'deployed' | 'inactive';
  note: string | null;
  is_demo?: boolean;
  created_at: string;
  updated_at: string;
}

export interface VolunteerSummary {
  total: number;
  active: number;
  deployed: number;
  boats: number;
  vehicles: number;
  byDistrict: { district: string; count: number }[];
}

export interface InventoryItem {
  id: number;
  name: string;
  category: ItemCategory;
  unit: string;
  quantity: number;
  min_threshold: number;
  storage_location: string;
  is_demo?: boolean;
  updated_at: string;
}

export interface InventoryMovement {
  id: number;
  inventory_item_id: number;
  item_name?: string;
  unit?: string;
  movement_type: 'in' | 'out';
  quantity: number;
  recipient_name: string | null;
  recipient_district: string | null;
  safe_zone_id: number | null;
  safe_zone_name?: string | null;
  reason: string | null;
  actor_name?: string | null;
  created_at: string;
}

export interface ForumComment {
  id: number;
  post_id: number;
  user_id: number | null;
  author_name: string;
  content: string;
  created_at: string;
}

export interface ForumPost {
  id: number;
  user_id: number | null;
  author_name: string;
  title: string;
  content: string;
  post_type: 'news' | 'alert' | 'forum';
  district: string | null;
  image_url: string | null;
  is_pinned: boolean;
  likes_count: number;
  comments_count: number;
  liked_by_me?: boolean;
  comments?: ForumComment[];
  is_demo?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ContactMessage {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  subject: string;
  message: string;
  status: 'pending' | 'in_progress' | 'resolved';
  admin_reply: string | null;
  is_demo?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SiteSettings {
  alert_banner_active: string;
  alert_banner_level: 'info' | 'warning' | 'danger' | string;
  alert_banner_text: string;
  hotline_numbers: string;
  donation_center_address: string;
}

export interface SummaryStats {
  help: { total: number; waiting: number; in_progress: number; resolved: number };
  safeZones: { active_zones: number; available_slots: number };
  donations: { open_needs: number; urgent_needs: number };
  volunteers?: { total: number; active: number; boats: number };
  inventory?: { total_items: number; low_stock: number; total_units: number };
  water?: { danger_reports: number; warning_reports: number };
}

export interface DemoDataSummary {
  counts: Record<string, number>;
  total: number;
}

export const CHIANG_RAI_DISTRICTS = [
  'เมืองเชียงราย',
  'แม่สาย',
  'แม่จัน',
  'เชียงแสน',
  'เชียงของ',
  'พาน',
  'แม่ลาว',
  'แม่สรวย',
  'เวียงป่าเป้า',
  'เทิง',
  'พญาเม็งราย',
  'เวียงชัย',
  'ขุนตาล',
  'ป่าแดด',
  'แม่ฟ้าหลวง',
  'ดอยหลวง',
  'เวียงแก่น',
  'เวียงเชียงรุ้ง',
] as const;

export const EMERGENCY_TYPE_LABELS: Record<HelpRequest['emergency_type'], string> = {
  flood: 'น้ำท่วมขัง/น้ำหลาก',
  evacuation: 'อพยพด่วน',
  medical: 'เหตุแพทย์ฉุกเฉิน',
  landslide: 'ดินโคลนถล่ม',
  other: 'อื่นๆ',
};

export const TRIGGER_SOURCE_LABELS: Record<SosTriggerSource, string> = {
  manual_form: 'แบบฟอร์ม',
  rapid_tap_sos: 'SOS แตะรัว 5 ครั้ง',
  volume_key_sos: 'SOS ปุ่มลดเสียง 5 ครั้ง',
  shake_sos: 'SOS เขย่าเครื่อง',
  offline_sync: 'SOS ซิงก์จากออฟไลน์',
};

export const HELP_STATUS_META: Record<
  HelpRequest['status'],
  { label: string; badgeClass: string }
> = {
  pending: { label: 'รอตรวจ', badgeClass: 'bg-[#FBF3DB] text-[#956400] border-[#EEDFA8]' },
  verified: { label: 'ยืนยันแล้ว', badgeClass: 'bg-[#E1F3FE] text-[#1F6C9F] border-[#BDE0F8]' },
  in_progress: { label: 'กำลังช่วย', badgeClass: 'bg-[#E8ECFD] text-[#2F45A3] border-[#C7D2FB]' },
  resolved: { label: 'ช่วยแล้ว', badgeClass: 'bg-[#EDF3EC] text-[#346538] border-[#CDE0CA]' },
  canceled: { label: 'ยกเลิก', badgeClass: 'bg-[#F3F2EE] text-[#6B6B68] border-[#E5E4DF]' },
};

export const SAFE_ZONE_TYPE_LABELS: Record<SafeZone['type'], string> = {
  shelter: 'ศูนย์พักพิง',
  hospital: 'จุดการแพทย์',
  supply_hub: 'ศูนย์สิ่งของ/กู้ภัย',
};

export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  food_water: 'อาหารและน้ำดื่ม',
  medicine: 'ยาและเวชภัณฑ์',
  clothing: 'เครื่องนุ่งห่ม',
  equipment: 'อุปกรณ์ไฟฟ้า/แสงสว่าง',
  boat_rescue: 'อุปกรณ์กู้ภัย/เรือ',
  other: 'อื่นๆ',
};

export const URGENCY_BADGE: Record<DonationRequest['urgency'], { label: string; cls: string }> = {
  critical: { label: 'วิกฤต', cls: 'bg-[#FDEBEC] text-[#9F2F2D] border-[#F6C8CB]' },
  high: { label: 'ด่วนมาก', cls: 'bg-[#FDF0E6] text-[#9A4414] border-[#F5D3BA]' },
  medium: { label: 'ปานกลาง', cls: 'bg-[#FBF3DB] text-[#956400] border-[#EEDFA8]' },
  low: { label: 'ทั่วไป', cls: 'bg-[#F3F2EE] text-[#6B6B68] border-[#E5E4DF]' },
};

export const WATER_STATUS_META: Record<
  'normal' | 'warning' | 'danger',
  { label: string; badgeClass: string; dotColor: string }
> = {
  normal: {
    label: 'ปกติ',
    badgeClass: 'bg-[#EDF3EC] text-[#346538] border-[#CDE0CA]',
    dotColor: '#346538',
  },
  warning: {
    label: 'เฝ้าระวัง',
    badgeClass: 'bg-[#FBF3DB] text-[#956400] border-[#EEDFA8]',
    dotColor: '#B57B00',
  },
  danger: {
    label: 'วิกฤต',
    badgeClass: 'bg-[#FDEBEC] text-[#9F2F2D] border-[#F6C8CB]',
    dotColor: '#B4232A',
  },
};

export const VOLUNTEER_STATUS_META: Record<
  Volunteer['status'],
  { label: string; cls: string }
> = {
  pending: { label: 'รอยืนยัน', cls: 'bg-[#FBF3DB] text-[#956400] border-[#EEDFA8]' },
  approved: { label: 'พร้อมงาน', cls: 'bg-[#EDF3EC] text-[#346538] border-[#CDE0CA]' },
  deployed: { label: 'ลงพื้นที่', cls: 'bg-[#E1F3FE] text-[#1F6C9F] border-[#BDE0F8]' },
  inactive: { label: 'พักภารกิจ', cls: 'bg-[#F3F2EE] text-[#6B6B68] border-[#E5E4DF]' },
};
