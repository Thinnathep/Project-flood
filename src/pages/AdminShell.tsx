import { useEffect, useMemo, useState } from 'react';
import {
  Shield,
  AlertTriangle,
  ShieldCheck,
  HeartHandshake,
  Package,
  Users,
  Mail,
  Settings,
  Menu,
  X,
  LogOut,
  ArrowLeft,
  Check,
  Plus,
  ArrowDownCircle,
  ArrowUpCircle,
  Images,
  Trash2,
  Ban,
  Battery,
  Wifi,
  MapPin,
  Radio,
  Database,
  Search,
  History,
  ShieldAlert,
  CalendarClock,
  Globe2,
  RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AdminUser,
  AuditLogEntry,
  ContactMessage,
  DemoDataSummary,
  Donation,
  HelpRequest,
  InventoryItem,
  InventoryLot,
  InventoryMovement,
  ItemCategory,
  SafeZone,
  SafeZoneImage,
  SiteSettings,
  User,
  Volunteer,
} from '../types';
import {
  CHIANG_RAI_DISTRICTS,
  HELP_STATUS_META,
  ITEM_CATEGORY_LABELS,
  RISK_FLAG_LABELS,
  TRIGGER_SOURCE_LABELS,
  VOLUNTEER_STATUS_META,
} from '../types';
import { ImagePicker } from '../components/ImagePicker';
import { DemoBadge } from '../components/DemoBadge';

interface AdminShellProps {
  user: User | null;
  safeZones: SafeZone[];
  helpRequests: HelpRequest[];
  inventoryItems: InventoryItem[];
  inventoryLots?: InventoryLot[];
  inventoryMovements: InventoryMovement[];
  settings: SiteSettings | null;
  onAuthenticated: (user: User) => void;
  onLogout: () => void;
  onRefreshAll: () => void;
  onExitAdmin: () => void;
}

type AdminSection =
  | 'sos'
  | 'zones'
  | 'donations'
  | 'inventory'
  | 'volunteers'
  | 'contacts'
  | 'audit'
  | 'settings';

export function AdminShell({
  user,
  safeZones,
  helpRequests,
  inventoryItems,
  inventoryLots = [],
  inventoryMovements,
  settings,
  onAuthenticated,
  onLogout,
  onRefreshAll,
  onExitAdmin,
}: AdminShellProps) {
  const isAdmin = user?.role === 'admin';
  const [section, setSection] = useState<AdminSection>('sos');
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Admin Login Gate state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Admin datasets
  const [donations, setDonations] = useState<Donation[]>([]);
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [contacts, setContacts] = useState<ContactMessage[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditStats, setAuditStats] = useState<{
    total: number;
    last_24h: number;
    security_events: number;
  }>({ total: 0, last_24h: 0, security_events: 0 });
  const [auditFilterEntity, setAuditFilterEntity] = useState('');
  const [auditFilterAction, setAuditFilterAction] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [expandedAuditId, setExpandedAuditId] = useState<number | null>(null);
  const [demoSummary, setDemoSummary] = useState<DemoDataSummary | null>(null);
  const [purgingDemo, setPurgingDemo] = useState(false);
  const [purgeMsg, setPurgeMsg] = useState('');

  // Admin Search & Filters
  const [sosSearch, setSosSearch] = useState('');
  const [sosDistrict, setSosDistrict] = useState('');
  const [sosFilter, setSosFilter] = useState<'all' | 'active' | 'risky' | 'canceled'>('all');

  const [donSearch, setDonSearch] = useState('');
  const [donFilter, setDonFilter] = useState<'all' | 'pledged' | 'received' | 'risky'>('all');
  const [donActionMsg, setDonActionMsg] = useState('');

  const [invSearch, setInvSearch] = useState('');
  const [invFilter, setInvFilter] = useState<'all' | 'low' | 'expiring' | 'expired'>('all');

  const [volSearch, setVolSearch] = useState('');
  const [volDistrict, setVolDistrict] = useState('');
  const [volFilter, setVolFilter] = useState<'all' | 'pending' | 'boats' | 'vehicles'>('all');

  // SOS notes
  const [noteById, setNoteById] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  // Add donation need
  const [showAddNeed, setShowAddNeed] = useState(false);
  const [newNeed, setNewNeed] = useState({
    title: '',
    location_name: '',
    district: 'เมืองเชียงราย',
    target_qty: 100,
    unit: 'ชุด',
    urgency: 'high',
    description: '',
  });

  // Safe zone images manager
  const [managingZone, setManagingZone] = useState<SafeZone | null>(null);
  const [zoneImages, setZoneImages] = useState<SafeZoneImage[]>([]);
  const [loadingZoneImages, setLoadingZoneImages] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [newZoneImage, setNewZoneImage] = useState('');
  const [newZoneCaption, setNewZoneCaption] = useState('');

  // Inventory stock forms
  const [newItem, setNewItem] = useState({
    name: '',
    category: 'food_water' as ItemCategory,
    unit: 'ชุด',
    quantity: 50,
    min_threshold: 15,
    storage_location: 'คลังกลาง ศาลากลาง จ.เชียงราย',
    expires_at: '',
    origin_scope: 'chiang_rai' as 'chiang_rai' | 'domestic_th' | 'international',
    origin_country: 'Thailand',
  });
  const [movementForm, setMovementForm] = useState({
    inventory_item_id: 0,
    movement_type: 'out' as 'in' | 'out',
    quantity: 10,
    recipient_name: '',
    recipient_district: 'แม่สาย',
    safe_zone_id: '',
    help_request_id: '',
    expires_at: '',
    origin_scope: 'chiang_rai' as 'chiang_rai' | 'domestic_th' | 'international',
    origin_country: 'Thailand',
    reason: '',
  });
  const [stockMsg, setStockMsg] = useState('');
  const [stockErr, setStockErr] = useState('');

  // Contact reply
  const [replyDraft, setReplyDraft] = useState<Record<number, string>>({});

  // Site settings
  const [settingsForm, setSettingsForm] = useState<SiteSettings>({
    alert_banner_active: settings?.alert_banner_active || 'true',
    alert_banner_level: settings?.alert_banner_level || 'warning',
    alert_banner_text: settings?.alert_banner_text || '',
    hotline_numbers: settings?.hotline_numbers || '',
    donation_center_address: settings?.donation_center_address || '',
  });
  const [settingsSaved, setSettingsSaved] = useState(false);

  useEffect(() => {
    if (settings) setSettingsForm(settings);
  }, [settings]);

  useEffect(() => {
    if (inventoryItems.length > 0 && movementForm.inventory_item_id === 0) {
      setMovementForm((f) => ({ ...f, inventory_item_id: inventoryItems[0].id }));
    }
  }, [inventoryItems, movementForm.inventory_item_id]);

  async function loadAuditLogs() {
    if (!isAdmin) return;
    try {
      const res = await api.getAuditLogs({
        entity_type: auditFilterEntity,
        action: auditFilterAction,
        q: auditSearch,
        limit: 120,
      });
      setAuditLogs(res.logs || []);
      setAuditStats(res.stats || { total: 0, last_24h: 0, security_events: 0 });
    } catch {
      // ignore quietly
    }
  }

  async function loadAdminData() {
    if (!isAdmin) return;
    try {
      const [donRes, volRes, conRes, usrRes, demoRes, auditRes] = await Promise.all([
        api.getDonations(false),
        api.getVolunteers(),
        api.getContacts(),
        api.getAdminUsers(),
        api.getDemoDataSummary().catch(() => null),
        api.getAuditLogs({ limit: 80 }).catch(() => null),
      ]);
      setDonations(donRes.donations || []);
      setVolunteers(volRes.volunteers || []);
      setContacts(conRes.messages || []);
      setAdminUsers(usrRes.users || []);
      if (demoRes) setDemoSummary(demoRes);
      if (auditRes) {
        setAuditLogs(auditRes.logs || []);
        setAuditStats(auditRes.stats || { total: 0, last_24h: 0, security_events: 0 });
      }
    } catch {
      // ignore quietly
    }
  }

  useEffect(() => {
    loadAdminData();
  }, [isAdmin, helpRequests]);

  useEffect(() => {
    if (section === 'audit') {
      loadAuditLogs();
    }
  }, [section, auditFilterEntity, auditFilterAction]);

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setLoginErr('');
    try {
      const res = await api.login(loginEmail, loginPassword);
      if (res.user.role !== 'admin') {
        setLoginErr('บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ (Admin)');
        return;
      }
      onAuthenticated(res.user);
      onRefreshAll();
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleDemoAdminQuickLogin() {
    const demoEmail = 'admin@projectflood.demo';
    const demoPass = 'admin1234';
    setLoginEmail(demoEmail);
    setLoginPassword(demoPass);
    setLoggingIn(true);
    setLoginErr('');
    try {
      const res = await api.login(demoEmail, demoPass);
      if (res.user.role !== 'admin') {
        setLoginErr('บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ (Admin)');
        return;
      }
      onAuthenticated(res.user);
      onRefreshAll();
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleUpdateCase(id: number, status: HelpRequest['status']) {
    setBusyId(id);
    try {
      await api.updateHelpRequest(id, { status, response_note: noteById[id] || undefined });
      onRefreshAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleZoneStatus(z: SafeZone) {
    const nextStatus = z.status === 'active' ? 'full' : z.status === 'full' ? 'inactive' : 'active';
    await api.updateSafeZone(z.id, { status: nextStatus });
    onRefreshAll();
  }

  async function openZoneImages(z: SafeZone) {
    setManagingZone(z);
    setZoneImages([]);
    setLoadingZoneImages(true);
    try {
      const res = await api.getSafeZoneImages(z.id);
      setZoneImages(res.images);
    } finally {
      setLoadingZoneImages(false);
    }
  }

  async function handleAddZoneImage(e: React.FormEvent) {
    e.preventDefault();
    if (!managingZone || !newZoneImage) return;
    await api.addSafeZoneImage(managingZone.id, {
      image_url: newZoneImage,
      caption: newZoneCaption,
    });
    setNewZoneImage('');
    setNewZoneCaption('');
    const res = await api.getSafeZoneImages(managingZone.id);
    setZoneImages(res.images);
    onRefreshAll();
  }

  async function handleDeleteZoneImage(imageId: number) {
    if (!managingZone) return;
    await api.deleteSafeZoneImage(managingZone.id, imageId);
    setZoneImages((prev) => prev.filter((img) => img.id !== imageId));
    onRefreshAll();
  }

  async function handleConfirmDonation(d: Donation) {
    setDonActionMsg('');
    const res = await api.updateDonationStatus(d.id, 'received', {
      warehouse_location: d.warehouse_hub || 'คลังกลาง ศาลากลาง จ.เชียงราย',
      expires_at: d.expires_at ? String(d.expires_at).slice(0, 10) : null,
    });
    if (res.lot) {
      setDonActionMsg(
        `รับเข้าคลังตัวกลางเรียบร้อย — สร้างรหัสล็อต ${res.lot.lot_code} (ตามรอยได้ทันที)`
      );
    }
    await loadAdminData();
    onRefreshAll();
  }

  async function handleCancelDonation(id: number) {
    if (!confirm('ยืนยันยกเลิก/ปฏิเสธรายการบริจาคนี้ (กรณีข้อมูลเท็จหรือยกเลิกส่ง)?')) return;
    await api.updateDonationStatus(id, 'canceled');
    await loadAdminData();
    onRefreshAll();
  }

  async function handleDisposeLot(lot: InventoryLot) {
    if (
      !confirm(
        `ยืนยันคัดแยกล็อต ${lot.lot_code} (${lot.item_name} คงเหลือ ${lot.remaining_qty}) ออกจากยอดพร้อมจ่าย?`
      )
    ) {
      return;
    }
    setStockErr('');
    setStockMsg('');
    try {
      const res = await api.disposeInventoryLot(lot.id, 'dispose_lot', 'คัดแยกของหมดอายุ/เสื่อมสภาพ');
      setStockMsg(`คัดแยกล็อต ${lot.lot_code} ออกแล้ว (หักยอด ${res.deducted} ชิ้น และบันทึก Audit Log แล้ว)`);
      await loadAdminData();
      onRefreshAll();
    } catch (err) {
      setStockErr(err instanceof Error ? err.message : 'คัดแยกไม่สำเร็จ');
    }
  }

  async function handleCreateNeed(e: React.FormEvent) {
    e.preventDefault();
    await api.createDonationRequest(newNeed);
    setShowAddNeed(false);
    setNewNeed({
      title: '',
      location_name: '',
      district: 'เมืองเชียงราย',
      target_qty: 100,
      unit: 'ชุด',
      urgency: 'high',
      description: '',
    });
    onRefreshAll();
  }

  async function handleAddInventoryItem(e: React.FormEvent) {
    e.preventDefault();
    setStockErr('');
    setStockMsg('');
    try {
      const res = await api.createInventoryItem({
        ...newItem,
        expires_at: newItem.expires_at || null,
      });
      setNewItem({
        name: '',
        category: 'food_water',
        unit: 'ชุด',
        quantity: 50,
        min_threshold: 15,
        storage_location: 'คลังกลาง ศาลากลาง จ.เชียงราย',
        expires_at: '',
        origin_scope: 'chiang_rai',
        origin_country: 'Thailand',
      });
      setStockMsg(
        `เพิ่มรายการในคลังเรียบร้อย${res.lot ? ` (รหัสล็อต ${res.lot.lot_code})` : ''}`
      );
      onRefreshAll();
    } catch (err) {
      setStockErr(err instanceof Error ? err.message : 'เพิ่มไม่สำเร็จ');
    }
  }

  async function handleRecordMovement(e: React.FormEvent) {
    e.preventDefault();
    setStockErr('');
    setStockMsg('');
    try {
      const res = await api.recordInventoryMovement({
        inventory_item_id: Number(movementForm.inventory_item_id),
        movement_type: movementForm.movement_type,
        quantity: Number(movementForm.quantity),
        recipient_name: movementForm.recipient_name || undefined,
        recipient_district: movementForm.recipient_district || undefined,
        safe_zone_id: movementForm.safe_zone_id ? Number(movementForm.safe_zone_id) : null,
        help_request_id: movementForm.help_request_id ? Number(movementForm.help_request_id) : null,
        expires_at: movementForm.movement_type === 'in' ? movementForm.expires_at || null : null,
        origin_scope: movementForm.origin_scope,
        origin_country:
          movementForm.origin_scope === 'international'
            ? movementForm.origin_country || 'ต่างประเทศ'
            : 'Thailand',
        reason: movementForm.reason || undefined,
      });
      if (movementForm.movement_type === 'in') {
        setStockMsg(`รับเข้าคลังแล้ว${res.lot ? ` — รหัสล็อต ${res.lot.lot_code}` : ''}`);
      } else {
        const lotSummary = (res.lots_used || []).map((l) => `${l.lot_code} (×${l.qty})`).join(', ');
        setStockMsg(
          `ตัดจ่าย FEFO สำเร็จ — ใบจ่าย ${res.handover_code || '-'}${lotSummary ? ` จาก ${lotSummary}` : ''}`
        );
      }
      setMovementForm((f) => ({
        ...f,
        quantity: 10,
        recipient_name: '',
        help_request_id: '',
        expires_at: '',
        reason: '',
      }));
      onRefreshAll();
    } catch (err) {
      setStockErr(err instanceof Error ? err.message : 'บันทึกสต็อกไม่สำเร็จ');
    }
  }

  async function handleUpdateVolunteer(id: number, status: Volunteer['status']) {
    await api.updateVolunteer(id, { status });
    await loadAdminData();
    onRefreshAll();
  }

  async function handleReplyContact(id: number, status: ContactMessage['status']) {
    await api.updateContact(id, { status, admin_reply: replyDraft[id] || undefined });
    await loadAdminData();
  }

  async function handleToggleUserBan(u: AdminUser) {
    await api.updateAdminUser(u.id, { is_banned: !u.is_banned });
    await loadAdminData();
  }

  async function handleToggleUserRole(u: AdminUser) {
    await api.updateAdminUser(u.id, { role: u.role === 'admin' ? 'member' : 'admin' });
    await loadAdminData();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    await api.updateSettings(settingsForm);
    setSettingsSaved(true);
    onRefreshAll();
    window.setTimeout(() => setSettingsSaved(false), 2500);
  }

  async function handlePurgeDemo() {
    if (!confirm('ยืนยันลบข้อมูลทดลอง (Demo) ทั้งหมดออกจากฐานข้อมูล? ข้อมูลจริงที่ผู้ใช้สร้างจะยังคงอยู่')) {
      return;
    }
    setPurgingDemo(true);
    setPurgeMsg('');
    try {
      const res = await api.purgeDemoData();
      setPurgeMsg(res.message);
      await loadAdminData();
      onRefreshAll();
    } finally {
      setPurgingDemo(false);
    }
  }

  // Dedicated Admin Login Gate (separate from citizen UI)
  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F6F3] p-4">
        <div className="pf-card pf-animate-popup w-full max-w-md p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#1A1A1A] text-white">
                <Shield className="h-4 w-4" />
              </span>
              <div>
                <h1 className="text-base font-bold text-[#1A1A1A]">ระบบหลังบ้านเจ้าหน้าที่</h1>
                <div className="font-mono text-[11px] text-[#6B6B68]">Project Flood • /admin</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1 rounded-md border border-[#EAEAEA] px-2.5 py-1.5 text-xs font-medium text-[#2F3437] hover:bg-[#F7F6F3]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> หน้าประชาชน
            </button>
          </div>

          {user && user.role !== 'admin' && (
            <div className="mt-4 rounded-lg border border-[#EEDFA8] bg-[#FBF3DB] p-3 text-xs text-[#956400]">
              ขณะนี้คุณเข้าสู่ระบบด้วยบัญชีสมาชิกทั่วไป ({user.email}) กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลระบบ
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2F3437]">อีเมลเจ้าหน้าที่</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="staff@example.com"
                className="w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2F3437]">รหัสผ่าน</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>

            {loginErr && (
              <div className="rounded-md bg-[#FDEBEC] px-3 py-2 text-xs text-[#9F2F2D]">{loginErr}</div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="pf-btn-primary w-full py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {loggingIn ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่แดชบอร์ดหลังบ้าน'}
            </button>
          </form>

          {loginPassword.trim() === 'gg1234' && (
            <div className="mt-5 border-t border-[#EAEAEA] pt-4">
              <button
                type="button"
                disabled={loggingIn}
                onClick={handleDemoAdminQuickLogin}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-[#1A1A1A] bg-[#F7F6F3] px-3 py-2.5 text-xs font-semibold text-[#1A1A1A] hover:bg-[#EAEAEA] disabled:opacity-50"
              >
                <Shield className="h-3.5 w-3.5" />
                {loggingIn ? 'กำลังเข้าสู่ระบบ Admin...' : 'เข้าสู่ระบบ User Demo Admin อัตโนมัติ'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const filteredHelp = useMemo(() => {
    const q = sosSearch.trim().toLowerCase();
    return helpRequests.filter((r) => {
      if (sosDistrict && r.district !== sosDistrict) return false;
      if (sosFilter === 'active' && (r.status === 'resolved' || r.status === 'canceled')) return false;
      if (sosFilter === 'risky' && (r.risk_score ?? 0) < 30) return false;
      if (sosFilter === 'canceled' && r.status !== 'canceled') return false;
      if (q) {
        return (
          r.tracking_code.toLowerCase().includes(q) ||
          r.reporter_name.toLowerCase().includes(q) ||
          r.reporter_phone.toLowerCase().includes(q) ||
          r.location_text.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [helpRequests, sosSearch, sosDistrict, sosFilter]);

  const filteredDonations = useMemo(() => {
    const q = donSearch.trim().toLowerCase();
    return donations.filter((d) => {
      if (donFilter === 'pledged' && d.status !== 'pledged' && d.status !== 'in_transit') return false;
      if (donFilter === 'received' && d.status !== 'received') return false;
      if (donFilter === 'risky' && (d.risk_score ?? 0) < 30) return false;
      if (q) {
        return (
          (d.tracking_code || '').toLowerCase().includes(q) ||
          d.items_summary.toLowerCase().includes(q) ||
          d.donor_name.toLowerCase().includes(q) ||
          d.donor_phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [donations, donSearch, donFilter]);

  const filteredInventoryItems = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return inventoryItems.filter((it) => {
      if (invFilter === 'low' && it.quantity > it.min_threshold) return false;
      if (
        invFilter === 'expiring' &&
        it.expiry_state !== 'expiring_7d' &&
        it.expiry_state !== 'expiring_30d'
      ) {
        return false;
      }
      if (invFilter === 'expired' && (it.expired_qty ?? 0) <= 0 && it.expiry_state !== 'expired') {
        return false;
      }
      if (q) {
        return (
          it.name.toLowerCase().includes(q) ||
          it.storage_location.toLowerCase().includes(q) ||
          ITEM_CATEGORY_LABELS[it.category].toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inventoryItems, invSearch, invFilter]);

  const filteredLots = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return inventoryLots.filter((l) => {
      if (invFilter === 'expiring' && l.expiry_state !== 'expiring_7d' && l.expiry_state !== 'expiring_30d') {
        return false;
      }
      if (invFilter === 'expired' && l.expiry_state !== 'expired' && l.status !== 'expired') {
        return false;
      }
      if (q) {
        return (
          l.lot_code.toLowerCase().includes(q) ||
          (l.item_name || '').toLowerCase().includes(q) ||
          (l.donation_tracking_code || '').toLowerCase().includes(q) ||
          l.origin_country.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inventoryLots, invSearch, invFilter]);

  const filteredVolunteers = useMemo(() => {
    const q = volSearch.trim().toLowerCase();
    return volunteers.filter((v) => {
      if (volDistrict && v.district !== volDistrict) return false;
      if (volFilter === 'pending' && v.status !== 'pending') return false;
      if (volFilter === 'boats' && !v.has_boat) return false;
      if (volFilter === 'vehicles' && !v.has_vehicle) return false;
      if (q) {
        return (
          v.full_name.toLowerCase().includes(q) ||
          v.phone.toLowerCase().includes(q) ||
          v.skills.toLowerCase().includes(q) ||
          v.district.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [volunteers, volSearch, volDistrict, volFilter]);

  const navItems: { id: AdminSection; label: string; count?: number; icon: typeof Shield }[] = [
    { id: 'sos', label: 'เคสฉุกเฉิน SOS', count: helpRequests.length, icon: AlertTriangle },
    { id: 'zones', label: 'จุดปลอดภัย & รูป', count: safeZones.length, icon: ShieldCheck },
    { id: 'donations', label: 'การบริจาค & คลังรับ', count: donations.length, icon: HeartHandshake },
    { id: 'inventory', label: 'คลังสต็อก & FEFO', count: inventoryItems.length, icon: Package },
    { id: 'volunteers', label: 'อาสาสมัคร', count: volunteers.length, icon: Users },
    {
      id: 'contacts',
      label: 'กล่องข้อความ',
      count: contacts.filter((c) => c.status !== 'resolved').length,
      icon: Mail,
    },
    { id: 'audit', label: 'ประวัติ Audit & ตามรอย', count: auditStats.total || undefined, icon: History },
    { id: 'settings', label: 'ผู้ใช้ / ตั้งค่า / Demo', icon: Settings },
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 border-b border-[#EAEAEA] px-4 py-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#1A1A1A] text-white">
          <Shield className="h-4 w-4" />
        </span>
        <div>
          <div className="text-sm font-bold text-[#1A1A1A]">ศูนย์ปฏิบัติการหลังบ้าน</div>
          <div className="font-mono text-[11px] text-[#6B6B68]">{user.name}</div>
        </div>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setDrawerOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#1A1A1A] text-white'
                  : 'text-[#2F3437] hover:bg-[#F7F6F3] hover:text-[#1A1A1A]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F3F2EE] text-[#6B6B68]'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="space-y-2 border-t border-[#EAEAEA] p-3">
        <button
          type="button"
          onClick={onExitAdmin}
          className="flex w-full items-center gap-2 rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs font-medium text-[#2F3437] hover:bg-[#F7F6F3]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> กลับหน้าประชาชน
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-2 rounded-md border border-[#EAEAEA] px-3 py-2 text-xs font-medium text-[#9F2F2D] hover:bg-[#FDEBEC]"
        >
          <LogOut className="h-3.5 w-3.5" /> ออกจากระบบ
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#1A1A1A] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#EAEAEA] bg-white lg:block">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Top Bar + Slide-out Drawer */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#EAEAEA] bg-white px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="เปิดเมนูแอดมิน"
          className="flex h-10 w-10 items-center justify-center rounded-md border border-[#EAEAEA] text-[#1A1A1A]"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="text-sm font-bold text-[#1A1A1A]">
          {navItems.find((n) => n.id === section)?.label}
        </div>
        <button
          type="button"
          onClick={onExitAdmin}
          className="rounded-md border border-[#EAEAEA] px-2.5 py-1.5 text-xs font-medium text-[#2F3437]"
        >
          หน้าบ้าน
        </button>
      </div>

      {drawerOpen && (
        <div className="pf-animate-backdrop fixed inset-0 z-50 flex bg-black/40 lg:hidden">
          <div className="pf-animate-drawer relative w-72 max-w-[85vw] bg-white">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="ปิดเมนู"
              className="absolute right-3 top-3.5 flex h-9 w-9 items-center justify-center rounded-md text-[#6B6B68] hover:bg-[#F7F6F3]"
            >
              <X className="h-4 w-4" />
            </button>
            {SidebarContent}
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <div key={section} className="pf-animate-page mx-auto max-w-5xl space-y-5">
          {/* 1. SOS MANAGEMENT WITH TELEMETRY & ANTI-FRAUD TRIAGE */}
          {section === 'sos' && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-lg font-bold">เคสขอความช่วยเหลือ & คัดกรองความเสี่ยง SOS</h1>
                  <p className="text-xs text-[#6B6B68]">
                    แสดงพิกัด GPS แบตเตอรี่ และป้ายคัดกรองอัตโนมัติ (Risk Score) เพื่อช่วยแยกเคสจริงออกจากข้อมูลเท็จ/สแปม
                  </p>
                </div>
              </div>

              {/* Search & Filter Bar */}
              <div className="pf-card space-y-2.5 p-3.5">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="relative sm:col-span-2">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B6B68]" />
                    <input
                      value={sosSearch}
                      onChange={(e) => setSosSearch(e.target.value)}
                      placeholder="ค้นหารหัส CR-..., ชื่อผู้แจ้ง, เบอร์โทร, จุดสังเกต..."
                      className="min-h-[40px] w-full rounded-md border border-[#EAEAEA] bg-white py-2 pl-9 pr-3 text-xs focus:border-[#1A1A1A] focus:outline-none"
                    />
                  </div>
                  <select
                    value={sosDistrict}
                    onChange={(e) => setSosDistrict(e.target.value)}
                    className="min-h-[40px] rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                  >
                    <option value="">ทุกอำเภอ</option>
                    {CHIANG_RAI_DISTRICTS.map((d) => (
                      <option key={d} value={d}>อ.{d}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: `ทั้งหมด (${helpRequests.length})` },
                    { id: 'active', label: 'กำลังดำเนินการ/รอช่วย' },
                    {
                      id: 'risky',
                      label: `เสี่ยง/น่าสงสัย (${helpRequests.filter((r) => (r.risk_score ?? 0) >= 30).length})`,
                    },
                    { id: 'canceled', label: 'ยกเลิก/สแปม' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSosFilter(f.id as typeof sosFilter)}
                      className={`pf-chip ${sosFilter === f.id ? 'pf-chip-active' : ''}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredHelp.length === 0 ? (
                <div className="pf-card p-8 text-center text-sm text-[#6B6B68]">
                  ไม่พบคำร้องขอความช่วยเหลือที่ตรงกับตัวกรอง
                </div>
              ) : (
                filteredHelp.map((r) => {
                  const triggerLabel =
                    r.trigger_source && TRIGGER_SOURCE_LABELS[r.trigger_source]
                      ? TRIGGER_SOURCE_LABELS[r.trigger_source]
                      : 'แบบฟอร์ม';
                  const isRapid = r.trigger_source && r.trigger_source !== 'manual_form';
                  const riskScore = r.risk_score ?? 0;
                  const riskFlags = Array.isArray(r.risk_flags) ? r.risk_flags : [];

                  return (
                    <div
                      key={r.id}
                      className={`pf-card p-4 sm:p-5 ${
                        riskScore >= 60 ? 'border-[#F6C8CB]' : riskScore >= 30 ? 'border-[#EEDFA8]' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#1A1A1A]">
                              {r.tracking_code}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${HELP_STATUS_META[r.status].badgeClass}`}
                            >
                              {HELP_STATUS_META[r.status].label}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                isRapid
                                  ? 'bg-[#FDEBEC] text-[#9F2F2D]'
                                  : 'bg-[#F3F2EE] text-[#6B6B68]'
                              }`}
                            >
                              <Radio className="h-3 w-3" /> {triggerLabel}
                            </span>
                            <span className="text-xs font-semibold text-[#9F2F2D]">
                              ด่วน {r.urgency_level}/5
                            </span>
                            {riskScore >= 30 && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                                  riskScore >= 60
                                    ? 'bg-[#FDEBEC] text-[#9F2F2D]'
                                    : 'bg-[#FBF3DB] text-[#956400]'
                                }`}
                              >
                                <ShieldAlert className="h-3 w-3" /> Risk {riskScore}
                              </span>
                            )}
                            <DemoBadge show={r.is_demo} />
                          </div>
                          <div className="mt-1 text-xs text-[#6B6B68]">
                            อ.{r.district} • {r.location_text} • ผู้แจ้ง: {r.reporter_name} ({r.reporter_phone}) •{' '}
                            {r.people_count} คน
                          </div>
                        </div>

                        {r.latitude != null && r.longitude != null && (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${r.latitude},${r.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-[#EAEAEA] bg-[#F7F6F3] px-2.5 py-1.5 font-mono text-xs font-medium text-[#1F6C9F] hover:bg-[#E1F3FE]"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                            {r.gps_accuracy ? ` (±${Math.round(r.gps_accuracy)}m)` : ''}
                          </a>
                        )}
                      </div>

                      {riskFlags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5 rounded-md border border-[#EEDFA8] bg-[#FBF3DB]/60 px-2.5 py-1.5 text-[11px] text-[#956400]">
                          <strong>สัญญาณเตือน Anti-Fraud:</strong>
                          {riskFlags.map((fl) => (
                            <span key={fl} className="rounded bg-white px-1.5 py-0.5 text-[10px]">
                              {RISK_FLAG_LABELS[fl] || fl}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="mt-2.5 text-sm text-[#2F3437]">{r.description}</p>

                      {/* Telemetry metadata strip (shown when captured) */}
                      {(r.battery_level != null || r.network_type || r.device_info || r.offline_captured_at) && (
                        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-[11px] text-[#6B6B68]">
                          {r.battery_level != null && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Battery className="h-3.5 w-3.5" /> แบต {r.battery_level}%
                            </span>
                          )}
                          {r.network_type && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Wifi className="h-3.5 w-3.5" /> {r.network_type}
                            </span>
                          )}
                          {r.device_info && <span>{r.device_info}</span>}
                          {r.offline_captured_at && (
                            <span>
                              จับพิกัด: {new Date(r.offline_captured_at).toLocaleString('th-TH')}
                            </span>
                          )}
                        </div>
                      )}

                      {r.image_url && (
                        <img
                          src={r.image_url}
                          alt="ภาพสถานการณ์"
                          loading="lazy"
                          className="mt-3 h-40 rounded-lg object-cover"
                        />
                      )}

                      <div className="mt-3 flex flex-col gap-2 border-t border-[#EAEAEA] pt-3 sm:flex-row">
                        <input
                          value={noteById[r.id] ?? r.response_note ?? ''}
                          onChange={(e) => setNoteById({ ...noteById, [r.id]: e.target.value })}
                          placeholder="บันทึกการปฏิบัติงาน (เช่น ส่งเรือท้องแบนเข้าพื้นที่แล้ว)"
                          className="flex-1 rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs focus:border-[#1A1A1A] focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            disabled={busyId === r.id}
                            onClick={() => handleUpdateCase(r.id, 'verified')}
                            className="rounded-md bg-[#E1F3FE] px-3 py-2 text-xs font-medium text-[#1F6C9F]"
                          >
                            ยืนยัน
                          </button>
                          <button
                            disabled={busyId === r.id}
                            onClick={() => handleUpdateCase(r.id, 'in_progress')}
                            className="rounded-md bg-[#1A1A1A] px-3 py-2 text-xs font-medium text-white"
                          >
                            กำลังช่วย
                          </button>
                          <button
                            disabled={busyId === r.id}
                            onClick={() => handleUpdateCase(r.id, 'resolved')}
                            className="rounded-md bg-[#EDF3EC] px-3 py-2 text-xs font-medium text-[#346538]"
                          >
                            ช่วยแล้ว
                          </button>
                          <button
                            disabled={busyId === r.id}
                            onClick={() => handleUpdateCase(r.id, 'canceled')}
                            className="rounded-md border border-[#F6C8CB] bg-[#FDEBEC] px-3 py-2 text-xs font-medium text-[#9F2F2D]"
                          >
                            ยกเลิก/สแปม
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          )}

          {/* 2. SAFE ZONES & IMAGES */}
          {section === 'zones' && (
            <section className="space-y-4">
              <div>
                <h1 className="text-lg font-bold">จัดการจุดปลอดภัยและภาพสถานที่</h1>
                <p className="mt-0.5 text-xs text-[#6B6B68]">
                  แตะปุ่ม "จัดการรูป" เพื่อดู เพิ่ม หรือลบรูปภาพ และแตะสถานะเพื่อสลับเปิดรับ/เต็ม/ปิด
                </p>
              </div>

              {safeZones.length === 0 ? (
                <div className="pf-card p-8 text-center text-sm text-[#6B6B68]">
                  ยังไม่มีข้อมูลจุดปลอดภัยในระบบ
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {safeZones.map((z) => (
                    <div
                      key={z.id}
                      className="pf-card-interactive flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold leading-snug text-[#1A1A1A]">
                            {z.name}
                          </span>
                          <DemoBadge show={z.is_demo} />
                        </div>
                        <div className="mt-1 text-xs text-[#6B6B68]">
                          อ.{z.district} • พักอยู่ {z.occupied}/{z.capacity} คน • รูป{' '}
                          <span className="font-mono font-medium text-[#1A1A1A]">
                            {z.image_count ?? 0}
                          </span>
                        </div>
                      </div>
                      <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
                        <button
                          type="button"
                          onClick={() => openZoneImages(z)}
                          className="pf-btn-secondary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium sm:min-h-[36px] sm:flex-none"
                        >
                          <Images className="h-3.5 w-3.5" /> จัดการรูป
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleZoneStatus(z)}
                          className={`min-h-[42px] flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-transform active:scale-[0.98] sm:min-h-[36px] sm:flex-none ${
                            z.status === 'active'
                              ? 'bg-[#EDF3EC] text-[#346538]'
                              : z.status === 'full'
                              ? 'bg-[#FBF3DB] text-[#956400]'
                              : 'bg-[#F3F2EE] text-[#6B6B68]'
                          }`}
                        >
                          {z.status === 'active' ? 'เปิดรับ' : z.status === 'full' ? 'เต็ม' : 'ปิด'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Mobile-Friendly Safe Zone Images Modal / Bottom Sheet */}
              {managingZone && (
                <div
                  className="pf-animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
                  onClick={() => setManagingZone(null)}
                >
                  <div
                    className="pf-animate-sheet max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-[#EAEAEA] bg-white p-4 sm:rounded-xl sm:p-6"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#EAEAEA] bg-white pb-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-bold text-[#1A1A1A] sm:text-base">
                          รูปภาพของ {managingZone.name}
                        </h2>
                        <p className="text-[11px] text-[#6B6B68]">
                          อ.{managingZone.district} • ทั้งหมด {zoneImages.length} รูป
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setManagingZone(null)}
                        aria-label="ปิดหน้าต่างจัดการรูป"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#EAEAEA] text-[#6B6B68] hover:bg-[#F7F6F3]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4 space-y-4">
                      {loadingZoneImages ? (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          {[1, 2, 3].map((i) => (
                            <div key={i} className="h-28 animate-pulse rounded-lg bg-[#F3F2EE]" />
                          ))}
                        </div>
                      ) : zoneImages.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[#EAEAEA] bg-[#FBFBFA] p-5 text-center text-xs text-[#6B6B68]">
                          ยังไม่มีรูปภาพสำหรับจุดปลอดภัยนี้ เพิ่มรูปด้านล่างได้เลย
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          {zoneImages.map((img) => (
                            <div
                              key={img.id}
                              className="group relative overflow-hidden rounded-lg border border-[#EAEAEA] bg-[#FBFBFA]"
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewImageUrl(img.image_url)}
                                className="block h-28 w-full overflow-hidden sm:h-32"
                              >
                                <img
                                  src={img.image_url}
                                  alt={img.caption || managingZone.name}
                                  loading="lazy"
                                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteZoneImage(img.id)}
                                aria-label="ลบรูปภาพ"
                                className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-md bg-black/75 text-white hover:bg-[#B4232A]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              {img.caption && (
                                <div className="truncate px-2 py-1.5 text-[11px] text-[#2F3437]">
                                  {img.caption}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      <form
                        onSubmit={handleAddZoneImage}
                        className="space-y-3 border-t border-[#EAEAEA] pt-4"
                      >
                        <ImagePicker
                          value={newZoneImage}
                          onChange={setNewZoneImage}
                          label="เพิ่มรูปจุดปลอดภัย"
                        />
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            value={newZoneCaption}
                            onChange={(e) => setNewZoneCaption(e.target.value)}
                            placeholder="คำอธิบายรูป (ถ้ามี)"
                            className="min-h-[42px] flex-1 rounded-md border border-[#EAEAEA] px-3 py-2 text-xs focus:border-[#1A1A1A] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!newZoneImage}
                            className="pf-btn-primary min-h-[42px] px-4 py-2 text-xs font-semibold disabled:opacity-50"
                          >
                            บันทึกรูป
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Image Preview Lightbox */}
              {previewImageUrl && (
                <div
                  className="pf-animate-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
                  onClick={() => setPreviewImageUrl(null)}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewImageUrl(null)}
                    aria-label="ปิดภาพขยาย"
                    className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <img
                    src={previewImageUrl}
                    alt="ตัวอย่างภาพจุดปลอดภัย"
                    className="pf-animate-popup max-h-[85vh] max-w-full rounded-lg object-contain"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              )}
            </section>
          )}

          {/* 3. DONATIONS & ESCROW WAREHOUSE INTAKE */}
          {section === 'donations' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-lg font-bold">การบริจาค & ตรวจรับเข้าคลังตัวกลาง</h1>
                  <p className="text-xs text-[#6B6B68]">
                    กด "ยืนยันรับเข้าคลัง" เพื่อตรวจของจริงและสร้างรหัส Lot อัตโนมัติ (ป้องกันยอดบริจาคปลอม)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddNeed((v) => !v)}
                  className="pf-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" /> เพิ่มรายการขาดแคลน
                </button>
              </div>

              {donActionMsg && (
                <div className="pf-animate-page rounded-md border border-[#CDE0CA] bg-[#EDF3EC] px-3 py-2 text-xs font-medium text-[#346538]">
                  {donActionMsg}
                </div>
              )}

              {showAddNeed && (
                <form onSubmit={handleCreateNeed} className="pf-card pf-animate-page space-y-3 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      value={newNeed.title}
                      onChange={(e) => setNewNeed({ ...newNeed, title: e.target.value })}
                      placeholder="ชื่อสิ่งของ เช่น น้ำดื่ม / ผ้าห่ม *"
                      className="rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                    />
                    <input
                      required
                      value={newNeed.location_name}
                      onChange={(e) => setNewNeed({ ...newNeed, location_name: e.target.value })}
                      placeholder="สถานที่รับของ *"
                      className="rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                    />
                    <select
                      value={newNeed.district}
                      onChange={(e) => setNewNeed({ ...newNeed, district: e.target.value })}
                      className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                    >
                      {CHIANG_RAI_DISTRICTS.map((d) => (
                        <option key={d} value={d}>อ.{d}</option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        value={newNeed.target_qty}
                        onChange={(e) => setNewNeed({ ...newNeed, target_qty: Number(e.target.value) })}
                        className="w-1/2 rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                      />
                      <input
                        value={newNeed.unit}
                        onChange={(e) => setNewNeed({ ...newNeed, unit: e.target.value })}
                        placeholder="หน่วย"
                        className="w-1/2 rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <button type="submit" className="pf-btn-primary px-4 py-2 text-xs font-semibold">
                    บันทึกประกาศ
                  </button>
                </form>
              )}

              {/* Search & Filter */}
              <div className="pf-card space-y-2.5 p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B6B68]" />
                  <input
                    value={donSearch}
                    onChange={(e) => setDonSearch(e.target.value)}
                    placeholder="ค้นหารหัส DON-..., สิ่งของ, ชื่อผู้บริจาค, เบอร์โทร..."
                    className="min-h-[40px] w-full rounded-md border border-[#EAEAEA] bg-white py-2 pl-9 pr-3 text-xs focus:border-[#1A1A1A] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: `ทั้งหมด (${donations.length})` },
                    { id: 'pledged', label: 'รอตรวจรับเข้าคลัง' },
                    { id: 'received', label: 'รับเข้าคลังแล้ว' },
                    {
                      id: 'risky',
                      label: `น่าสงสัย (${donations.filter((d) => (d.risk_score ?? 0) >= 30).length})`,
                    },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDonFilter(f.id as typeof donFilter)}
                      className={`pf-chip ${donFilter === f.id ? 'pf-chip-active' : ''}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredDonations.map((d) => {
                  const riskScore = d.risk_score ?? 0;
                  return (
                    <div
                      key={d.id}
                      className={`pf-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                        riskScore >= 30 ? 'border-[#EEDFA8]' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {d.tracking_code && (
                            <span className="rounded bg-[#1A1A1A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                              {d.tracking_code}
                            </span>
                          )}
                          <span className="text-sm font-bold text-[#1A1A1A]">{d.items_summary}</span>
                          <span className="font-mono text-xs font-semibold text-[#2F3437]">×{d.quantity}</span>
                          {d.lot_code && (
                            <span className="rounded bg-[#EDF3EC] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#346538]">
                              {d.lot_code}
                            </span>
                          )}
                          {riskScore >= 30 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF3DB] px-2 py-0.5 font-mono text-[10px] font-bold text-[#956400]">
                              <ShieldAlert className="h-3 w-3" /> Risk {riskScore}
                            </span>
                          )}
                          <DemoBadge show={d.is_demo} />
                        </div>
                        <div className="text-xs text-[#6B6B68]">
                          ผู้บริจาค: {d.donor_name} ({d.donor_phone}) • {d.request_title || 'บริจาคทั่วไป'}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6B6B68]">
                          <span className="inline-flex items-center gap-1">
                            <Globe2 className="h-3 w-3" />
                            {d.origin_scope === 'international'
                              ? `ต่างประเทศ (${d.origin_country || '-'})`
                              : d.origin_scope === 'domestic_th'
                              ? 'ต่างจังหวัดในไทย'
                              : 'ใน จ.เชียงราย'}
                          </span>
                          {d.expires_at && (
                            <span className="inline-flex items-center gap-1 font-mono text-[#1A1A1A]">
                              <CalendarClock className="h-3 w-3" /> หมดอายุ {String(d.expires_at).slice(0, 10)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {d.status !== 'received' && d.status !== 'canceled' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleConfirmDonation(d)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-md bg-[#EDF3EC] px-3 py-1.5 text-xs font-semibold text-[#346538] hover:bg-[#DDEBD9]"
                            >
                              <Check className="h-3.5 w-3.5" /> รับเข้าคลัง (สร้าง Lot)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelDonation(d.id)}
                              className="min-h-[38px] rounded-md border border-[#F6C8CB] bg-[#FDEBEC] px-2.5 py-1.5 text-xs font-medium text-[#9F2F2D]"
                            >
                              ยกเลิก
                            </button>
                          </>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              d.status === 'received'
                                ? 'bg-[#EDF3EC] text-[#346538]'
                                : 'bg-[#F3F2EE] text-[#6B6B68]'
                            }`}
                          >
                            {d.status === 'received' ? 'รับเข้าคลังแล้ว' : 'ยกเลิกแล้ว'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. INVENTORY STOCK, LOTS & FEFO DISPATCH */}
          {section === 'inventory' && (
            <section className="space-y-5">
              <div>
                <h1 className="text-lg font-bold">คลังสต็อก ล็อตวันหมดอายุ & ตัดจ่ายแบบ FEFO</h1>
                <p className="text-xs text-[#6B6B68]">
                  ระบบตัดจ่ายจะเลือกหักจากล็อตที่ยังไม่หมดอายุและใกล้หมดอายุที่สุดก่อนโดยอัตโนมัติ (FEFO) พร้อมออกรหัสใบจ่าย DSP-...
                </p>
              </div>

              {stockMsg && <div className="pf-animate-page rounded-md bg-[#EDF3EC] px-3 py-2 text-xs font-medium text-[#346538]">{stockMsg}</div>}
              {stockErr && <div className="pf-animate-page rounded-md bg-[#FDEBEC] px-3 py-2 text-xs font-medium text-[#9F2F2D]">{stockErr}</div>}

              <div className="grid gap-4 lg:grid-cols-2">
                <form onSubmit={handleRecordMovement} className="pf-card space-y-3 p-4">
                  <h2 className="text-sm font-bold">รับเข้าคลัง (สร้าง Lot) / ตัดจ่ายแบบ FEFO</h2>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMovementForm({ ...movementForm, movement_type: 'in' })}
                      className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border py-2 text-xs font-semibold ${
                        movementForm.movement_type === 'in'
                          ? 'border-[#346538] bg-[#EDF3EC] text-[#346538]'
                          : 'border-[#EAEAEA] text-[#6B6B68]'
                      }`}
                    >
                      <ArrowDownCircle className="h-3.5 w-3.5" /> รับเข้า (สร้าง Lot)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMovementForm({ ...movementForm, movement_type: 'out' })}
                      className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border py-2 text-xs font-semibold ${
                        movementForm.movement_type === 'out'
                          ? 'border-[#9F2F2D] bg-[#FDEBEC] text-[#9F2F2D]'
                          : 'border-[#EAEAEA] text-[#6B6B68]'
                      }`}
                    >
                      <ArrowUpCircle className="h-3.5 w-3.5" /> ตัดจ่าย FEFO
                    </button>
                  </div>

                  <select
                    value={movementForm.inventory_item_id}
                    onChange={(e) => setMovementForm({ ...movementForm, inventory_item_id: Number(e.target.value) })}
                    className="w-full rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                  >
                    {inventoryItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} (คงเหลือ {it.quantity} {it.unit})
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      required
                      value={movementForm.quantity}
                      onChange={(e) => setMovementForm({ ...movementForm, quantity: Number(e.target.value) })}
                      placeholder="จำนวน"
                      className="rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                    />
                    <select
                      value={movementForm.recipient_district}
                      onChange={(e) => setMovementForm({ ...movementForm, recipient_district: e.target.value })}
                      className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                    >
                      {CHIANG_RAI_DISTRICTS.map((d) => (
                        <option key={d} value={d}>อ.{d}</option>
                      ))}
                    </select>
                  </div>

                  {movementForm.movement_type === 'in' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-[#6B6B68]">วันหมดอายุล็อตนี้</label>
                        <input
                          type="date"
                          value={movementForm.expires_at}
                          onChange={(e) => setMovementForm({ ...movementForm, expires_at: e.target.value })}
                          className="mt-0.5 w-full rounded-md border border-[#EAEAEA] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#6B6B68]">ต้นทาง</label>
                        <select
                          value={movementForm.origin_scope}
                          onChange={(e) =>
                            setMovementForm({
                              ...movementForm,
                              origin_scope: e.target.value as 'chiang_rai' | 'domestic_th' | 'international',
                            })
                          }
                          className="mt-0.5 w-full rounded-md border border-[#EAEAEA] bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="chiang_rai">ในเชียงราย</option>
                          <option value="domestic_th">ในประเทศไทย</option>
                          <option value="international">ต่างประเทศ</option>
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={movementForm.safe_zone_id}
                        onChange={(e) => setMovementForm({ ...movementForm, safe_zone_id: e.target.value })}
                        className="rounded-md border border-[#EAEAEA] bg-white px-2.5 py-2 text-xs"
                      >
                        <option value="">ระบุศูนย์ปลอดภัยปลายทาง (ถ้ามี)</option>
                        {safeZones.map((sz) => (
                          <option key={sz.id} value={sz.id}>
                            {sz.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={movementForm.help_request_id}
                        onChange={(e) => setMovementForm({ ...movementForm, help_request_id: e.target.value })}
                        className="rounded-md border border-[#EAEAEA] bg-white px-2.5 py-2 text-xs"
                      >
                        <option value="">ผูกเคส SOS (ถ้ามี)</option>
                        {helpRequests
                          .filter((h) => h.status !== 'canceled')
                          .slice(0, 30)
                          .map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.tracking_code} • อ.{h.district}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  <input
                    value={movementForm.recipient_name}
                    onChange={(e) => setMovementForm({ ...movementForm, recipient_name: e.target.value })}
                    placeholder={movementForm.movement_type === 'in' ? 'ผู้ส่งมอบ / แหล่งที่มา' : 'ผู้รับ / ทีมผู้เบิก'}
                    className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                  />
                  <input
                    value={movementForm.reason}
                    onChange={(e) => setMovementForm({ ...movementForm, reason: e.target.value })}
                    placeholder="หมายเหตุ / เอกสารอ้างอิง"
                    className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                  />
                  <button type="submit" className="pf-btn-primary min-h-[40px] w-full py-2 text-xs font-semibold">
                    {movementForm.movement_type === 'in' ? 'บันทึกรับเข้าคลังและสร้าง Lot' : 'ยืนยันตัดจ่ายแบบ FEFO'}
                  </button>
                </form>

                <form onSubmit={handleAddInventoryItem} className="pf-card space-y-3 p-4">
                  <h2 className="text-sm font-bold">เพิ่มรายการสิ่งของใหม่</h2>
                  <input
                    required
                    value={newItem.name}
                    onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                    placeholder="ชื่อสิ่งของ *"
                    className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newItem.category}
                      onChange={(e) => setNewItem({ ...newItem, category: e.target.value as ItemCategory })}
                      className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                    >
                      {Object.entries(ITEM_CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                    <input
                      value={newItem.unit}
                      onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })}
                      placeholder="หน่วย"
                      className="rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      value={newItem.quantity}
                      onChange={(e) => setNewItem({ ...newItem, quantity: Number(e.target.value) })}
                      placeholder="จำนวนตั้งต้น"
                      className="rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      value={newItem.min_threshold}
                      onChange={(e) => setNewItem({ ...newItem, min_threshold: Number(e.target.value) })}
                      placeholder="เกณฑ์เตือนใกล้หมด"
                      className="rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={newItem.expires_at}
                      onChange={(e) => setNewItem({ ...newItem, expires_at: e.target.value })}
                      className="rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                      title="วันหมดอายุของยอดตั้งต้น (ถ้ามี)"
                    />
                    <input
                      value={newItem.storage_location}
                      onChange={(e) => setNewItem({ ...newItem, storage_location: e.target.value })}
                      placeholder="คลังเก็บ"
                      className="rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                    />
                  </div>
                  <button type="submit" className="pf-btn-primary min-h-[40px] w-full py-2 text-xs font-semibold">
                    เพิ่มเข้าคลัง
                  </button>
                </form>
              </div>

              {/* Search & Expiry Filter Bar */}
              <div className="pf-card space-y-2.5 p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B6B68]" />
                  <input
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    placeholder="ค้นหาชื่อสิ่งของ, รหัส LOT-..., รหัส DON-..., ประเทศต้นทาง..."
                    className="min-h-[40px] w-full rounded-md border border-[#EAEAEA] bg-white py-2 pl-9 pr-3 text-xs focus:border-[#1A1A1A] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: `ทั้งหมด (${inventoryItems.length})` },
                    { id: 'low', label: 'สต็อกใกล้หมด' },
                    { id: 'expiring', label: 'ใกล้หมดอายุ (≤30 วัน)' },
                    { id: 'expired', label: 'หมดอายุแล้ว (ต้องคัดแยก)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setInvFilter(f.id as typeof invFilter)}
                      className={`pf-chip ${invFilter === f.id ? 'pf-chip-active' : ''}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredInventoryItems.map((it) => {
                  const low = it.quantity <= it.min_threshold;
                  return (
                    <div key={it.id} className="pf-card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold">{it.name}</div>
                        <DemoBadge show={it.is_demo} />
                      </div>
                      <div className="mt-1 text-xs text-[#6B6B68]">{it.storage_location}</div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className={`font-mono text-xl font-bold ${low ? 'text-[#9F2F2D]' : 'text-[#1A1A1A]'}`}>
                          {it.quantity} {it.unit}
                        </span>
                        <div className="flex gap-1">
                          {low && (
                            <span className="rounded-full bg-[#FDEBEC] px-2 py-0.5 text-[10px] font-semibold text-[#9F2F2D]">
                              ใกล้หมด
                            </span>
                          )}
                          {it.earliest_expiry && (
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                it.expiry_state === 'expired' || it.expiry_state === 'expiring_7d'
                                  ? 'bg-[#FDEBEC] text-[#9F2F2D]'
                                  : 'bg-[#F3F2EE] text-[#2F3437]'
                              }`}
                            >
                              Exp {it.earliest_expiry}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Warehouse Lots (FEFO Queue) */}
              {filteredLots.length > 0 && (
                <div className="pf-card p-4">
                  <h2 className="flex items-center gap-2 text-sm font-bold">
                    <CalendarClock className="h-4 w-4" />
                    ล็อตสินค้าในคลัง (เรียงลำดับจ่าย FEFO — หมดอายุก่อนจ่ายก่อน)
                  </h2>
                  <div className="mt-3 divide-y divide-[#EAEAEA] text-xs">
                    {filteredLots.slice(0, 25).map((lot) => {
                      const isExpired = lot.expiry_state === 'expired';
                      const isSoon = lot.expiry_state === 'expiring_7d';
                      return (
                        <div key={lot.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-[#1A1A1A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                {lot.lot_code}
                              </span>
                              <strong className="text-[#1A1A1A]">{lot.item_name}</strong>
                              <span className="font-mono text-[#2F3437]">
                                เหลือ {lot.remaining_qty}/{lot.initial_qty} {lot.unit}
                              </span>
                              {lot.expires_at ? (
                                <span
                                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                    isExpired
                                      ? 'bg-[#FDEBEC] text-[#9F2F2D]'
                                      : isSoon
                                      ? 'bg-[#FBF3DB] text-[#956400]'
                                      : 'bg-[#EDF3EC] text-[#346538]'
                                  }`}
                                >
                                  {isExpired
                                    ? `หมดอายุแล้ว (${lot.expires_at})`
                                    : `Exp ${lot.expires_at} (${lot.days_until_expiry} วัน)`}
                                </span>
                              ) : (
                                <span className="rounded-full bg-[#F3F2EE] px-2 py-0.5 text-[10px] text-[#6B6B68]">
                                  ไม่จำกัดอายุ
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#6B6B68]">
                              {lot.warehouse_location} • ต้นทาง: {lot.origin_country}
                              {lot.donation_tracking_code ? ` • จาก ${lot.donation_tracking_code}` : ''}
                            </div>
                          </div>

                          {lot.status === 'in_warehouse' && lot.remaining_qty > 0 && (
                            <button
                              type="button"
                              onClick={() => handleDisposeLot(lot)}
                              className="rounded-md border border-[#F6C8CB] bg-[#FDEBEC] px-2.5 py-1 text-[11px] font-medium text-[#9F2F2D] hover:bg-[#FAD6D9]"
                            >
                              คัดแยก/หมดอายุ
                            </button>
                          )}
                          {lot.status !== 'in_warehouse' && (
                            <span className="rounded-full bg-[#F3F2EE] px-2 py-0.5 text-[10px] text-[#6B6B68]">
                              {lot.status}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {inventoryMovements.length > 0 && (
                <div className="pf-card p-4">
                  <h2 className="text-sm font-bold">ประวัติรับเข้า-ตัดจ่ายล่าสุด (ตามรอย Lot & ใบจ่าย)</h2>
                  <div className="mt-3 divide-y divide-[#EAEAEA] text-xs">
                    {inventoryMovements.slice(0, 15).map((m) => (
                      <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                              m.movement_type === 'in'
                                ? 'bg-[#EDF3EC] text-[#346538]'
                                : 'bg-[#FDEBEC] text-[#9F2F2D]'
                            }`}
                          >
                            {m.movement_type === 'in' ? '+รับ' : '-จ่าย'} {m.quantity}
                          </span>
                          <strong className="text-[#1A1A1A]">{m.item_name}</strong>
                          {m.lot_code && (
                            <span className="rounded bg-[#F3F2EE] px-1.5 py-0.5 font-mono text-[10px] text-[#2F3437]">
                              {m.lot_code}
                            </span>
                          )}
                          {m.handover_code && (
                            <span className="rounded bg-[#E1F3FE] px-1.5 py-0.5 font-mono text-[10px] text-[#1F6C9F]">
                              {m.handover_code}
                            </span>
                          )}
                          <span className="text-[#6B6B68]">
                            • {m.safe_zone_name || m.recipient_name || '-'}
                            {m.recipient_district ? ` (อ.${m.recipient_district})` : ''}
                            {m.help_tracking_code ? ` • เคส ${m.help_tracking_code}` : ''}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#6B6B68]">
                          {m.actor_name ? `${m.actor_name} • ` : ''}
                          {new Date(m.created_at).toLocaleString('th-TH')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 5. VOLUNTEERS */}
          {section === 'volunteers' && (
            <section className="space-y-3">
              <h1 className="text-lg font-bold">จัดการอาสาสมัคร ({volunteers.length})</h1>

              <div className="pf-card space-y-2.5 p-3.5">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="relative sm:col-span-2">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B6B68]" />
                    <input
                      value={volSearch}
                      onChange={(e) => setVolSearch(e.target.value)}
                      placeholder="ค้นหาชื่อ, เบอร์โทร, ทักษะ..."
                      className="min-h-[40px] w-full rounded-md border border-[#EAEAEA] bg-white py-2 pl-9 pr-3 text-xs"
                    />
                  </div>
                  <select
                    value={volDistrict}
                    onChange={(e) => setVolDistrict(e.target.value)}
                    className="min-h-[40px] rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                  >
                    <option value="">ทุกอำเภอ</option>
                    {CHIANG_RAI_DISTRICTS.map((d) => (
                      <option key={d} value={d}>อ.{d}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: `ทั้งหมด (${volunteers.length})` },
                    { id: 'pending', label: 'รอยืนยัน' },
                    { id: 'boats', label: 'มีเรือท้องแบน/เรือยาง' },
                    { id: 'vehicles', label: 'มีรถยกสูง 4x4' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setVolFilter(f.id as typeof volFilter)}
                      className={`pf-chip ${volFilter === f.id ? 'pf-chip-active' : ''}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredVolunteers.map((v) => {
                const meta = VOLUNTEER_STATUS_META[v.status];
                return (
                  <div key={v.id} className="pf-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">{v.full_name}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <DemoBadge show={v.is_demo} />
                      </div>
                      <div className="mt-1 text-xs text-[#6B6B68]">
                        อ.{v.district} • {v.phone} • {v.skills}
                        {v.has_boat ? ' • มีเรือ' : ''}
                        {v.has_vehicle ? ' • มีรถยกสูง' : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleUpdateVolunteer(v.id, 'approved')}
                        className="rounded-md bg-[#EDF3EC] px-2.5 py-1.5 text-xs font-medium text-[#346538]"
                      >
                        อนุมัติ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateVolunteer(v.id, 'deployed')}
                        className="rounded-md bg-[#E1F3FE] px-2.5 py-1.5 text-xs font-medium text-[#1F6C9F]"
                      >
                        ลงพื้นที่
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateVolunteer(v.id, 'inactive')}
                        className="rounded-md bg-[#F3F2EE] px-2.5 py-1.5 text-xs font-medium text-[#6B6B68]"
                      >
                        พัก
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* 6. CONTACTS INBOX */}
          {section === 'contacts' && (
            <section className="space-y-3">
              <h1 className="text-lg font-bold">กล่องข้อความติดต่อศูนย์ ({contacts.length})</h1>
              {contacts.map((c) => (
                <div key={c.id} className="pf-card space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">{c.subject}</span>
                      <DemoBadge show={c.is_demo} />
                    </div>
                    <span className="rounded-full bg-[#F3F2EE] px-2 py-0.5 text-[11px] font-medium text-[#6B6B68]">
                      {c.status}
                    </span>
                  </div>
                  <div className="text-xs text-[#6B6B68]">
                    จาก: {c.name} {c.phone ? `• ${c.phone}` : ''} {c.email ? `• ${c.email}` : ''}
                  </div>
                  <p className="text-sm text-[#2F3437]">{c.message}</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={replyDraft[c.id] ?? c.admin_reply ?? ''}
                      onChange={(e) => setReplyDraft({ ...replyDraft, [c.id]: e.target.value })}
                      placeholder="บันทึกการตอบกลับ..."
                      className="flex-1 rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyContact(c.id, 'resolved')}
                      className="pf-btn-primary px-4 py-2 text-xs font-semibold"
                    >
                      บันทึกและปิดเคส
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* 7. IMMUTABLE AUDIT LOG & TRACEABILITY */}
          {section === 'audit' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-lg font-bold">ประวัติ Audit Log & ตรวจสอบย้อนหลัง (ลบไม่ได้)</h1>
                  <p className="text-xs text-[#6B6B68]">
                    บันทึกทุกการกระทำสำคัญแบบ Append-Only (ใครทำอะไร เวลาใด IP Hash และข้อมูลก่อน-หลังแก้ไข)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadAuditLogs}
                  className="pf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> รีเฟรช Log
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="pf-card p-3.5">
                  <div className="text-[11px] text-[#6B6B68]">บันทึกทั้งหมด</div>
                  <div className="mt-0.5 font-mono text-xl font-bold text-[#1A1A1A]">{auditStats.total}</div>
                </div>
                <div className="pf-card p-3.5">
                  <div className="text-[11px] text-[#6B6B68]">ใน 24 ชม. ล่าสุด</div>
                  <div className="mt-0.5 font-mono text-xl font-bold text-[#1F6C9F]">{auditStats.last_24h}</div>
                </div>
                <div className="pf-card p-3.5">
                  <div className="text-[11px] text-[#6B6B68]">เหตุการณ์ความปลอดภัย</div>
                  <div className="mt-0.5 font-mono text-xl font-bold text-[#9F2F2D]">{auditStats.security_events}</div>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadAuditLogs();
                }}
                className="pf-card space-y-2.5 p-3.5"
              >
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B6B68]" />
                    <input
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="ค้นหารหัส CR/DON/LOT/DSP, ชื่อเจ้าหน้าที่, หรือข้อความสรุป..."
                      className="min-h-[40px] w-full rounded-md border border-[#EAEAEA] bg-white py-2 pl-9 pr-3 text-xs"
                    />
                  </div>
                  <select
                    value={auditFilterEntity}
                    onChange={(e) => setAuditFilterEntity(e.target.value)}
                    className="min-h-[40px] rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                  >
                    <option value="">ทุกประเภทข้อมูล</option>
                    <option value="help_request">เคส SOS</option>
                    <option value="donation">การบริจาค</option>
                    <option value="inventory_lot">ล็อตคลังสินค้า</option>
                    <option value="inventory_movement">การรับเข้า-จ่ายออก</option>
                    <option value="user">ผู้ใช้/เข้าสู่ระบบ</option>
                    <option value="volunteer">อาสาสมัคร</option>
                  </select>
                  <button type="submit" className="pf-btn-primary min-h-[40px] px-4 py-2 text-xs font-semibold">
                    ค้นหา
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: '', label: 'ทุกเหตุการณ์' },
                    { id: 'inventory.', label: 'คลัง & FEFO' },
                    { id: 'donation.', label: 'บริจาค' },
                    { id: 'help.', label: 'SOS' },
                    { id: 'auth.', label: 'เข้าสู่ระบบ' },
                    { id: 'security.', label: 'บล็อกบอท/ความปลอดภัย' },
                  ].map((f) => (
                    <button
                      key={f.id || 'all'}
                      type="button"
                      onClick={() => setAuditFilterAction(f.id)}
                      className={`pf-chip ${auditFilterAction === f.id ? 'pf-chip-active' : ''}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </form>

              <div className="pf-card divide-y divide-[#EAEAEA]">
                {auditLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#6B6B68]">
                    ยังไม่มีบันทึก Audit Log ที่ตรงกับเงื่อนไข
                  </div>
                ) : (
                  auditLogs.map((log) => {
                    const isOpen = expandedAuditId === log.id;
                    const isSec = log.action.startsWith('security.') || log.action.includes('failed');
                    return (
                      <div key={log.id} className="p-3.5 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                  isSec
                                    ? 'bg-[#FDEBEC] text-[#9F2F2D]'
                                    : 'bg-[#F3F2EE] text-[#1A1A1A]'
                                }`}
                              >
                                {log.action}
                              </span>
                              {log.tracking_ref && (
                                <span className="rounded bg-[#1A1A1A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                  {log.tracking_ref}
                                </span>
                              )}
                              <span className="font-semibold text-[#1A1A1A]">{log.actor_name}</span>
                              <span className="rounded bg-[#FBFBFA] px-1.5 py-0.5 font-mono text-[10px] text-[#6B6B68]">
                                {log.actor_role}
                              </span>
                            </div>
                            <div className="text-[#2F3437]">{log.summary}</div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1 text-[10px] text-[#6B6B68]">
                            <span className="font-mono">
                              {new Date(log.created_at).toLocaleString('th-TH')}
                            </span>
                            <div className="flex items-center gap-2">
                              {log.ip_short && <span className="font-mono">IP#{log.ip_short}</span>}
                              {(log.before_data || log.after_data) && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedAuditId(isOpen ? null : log.id)}
                                  className="font-medium text-[#1F6C9F] underline"
                                >
                                  {isOpen ? 'ซ่อนข้อมูล' : 'ดู Diff'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {isOpen && (log.before_data || log.after_data) && (
                          <div className="pf-animate-page mt-2.5 grid gap-2 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-2.5 font-mono text-[11px] sm:grid-cols-2">
                            {log.before_data && (
                              <div>
                                <div className="font-sans text-[10px] font-semibold text-[#6B6B68]">ก่อนแก้ไข:</div>
                                <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-[#2F3437]">
                                  {JSON.stringify(log.before_data, null, 2)}
                                </pre>
                              </div>
                            )}
                            {log.after_data && (
                              <div>
                                <div className="font-sans text-[10px] font-semibold text-[#6B6B68]">หลังแก้ไข:</div>
                                <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-[#1A1A1A]">
                                  {JSON.stringify(log.after_data, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* 8. USERS, SETTINGS & ONE-CLICK DEMO PURGE */}
          {section === 'settings' && (
            <section className="space-y-5">
              <h1 className="text-lg font-bold">ตั้งค่าระบบ ผู้ใช้งาน และข้อมูลทดลอง</h1>

              {/* Demo Data Management Card */}
              <div className="pf-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-bold text-[#1A1A1A]">
                      <Database className="h-4 w-4 text-[#956400]" />
                      จัดการข้อมูลทดลอง (Demo Data)
                    </h2>
                    <p className="mt-1 text-xs text-[#6B6B68]">
                      ข้อมูลตัวอย่างเริ่มต้นถูกติดป้าย “ทดลอง” ไว้ชัดเจน ข้อมูลระดับน้ำและปริมาณฝน สสน. (HII) เป็นข้อมูลจริง 100%
                      คุณสามารถล้างข้อมูลทดลองในฐานข้อมูลได้ในคลิกเดียวก่อนใช้งานจริง
                    </p>
                    {demoSummary && (
                      <div className="mt-2 font-mono text-xs text-[#2F3437]">
                        คงเหลือข้อมูลทดลองทั้งหมด: <strong>{demoSummary.total}</strong> รายการ
                      </div>
                    )}
                    {purgeMsg && (
                      <div className="mt-2 rounded bg-[#EDF3EC] px-2.5 py-1.5 text-xs text-[#346538]">
                        {purgeMsg}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={purgingDemo || (demoSummary !== null && demoSummary.total === 0)}
                    onClick={handlePurgeDemo}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#F6C8CB] bg-[#FDEBEC] px-3.5 py-2 text-xs font-semibold text-[#9F2F2D] hover:bg-[#FAD6D9] disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {purgingDemo ? 'กำลังล้างข้อมูล...' : 'ล้างข้อมูลทดลองทั้งหมด'}
                  </button>
                </div>
              </div>

              {/* Site Settings */}
              <form onSubmit={handleSaveSettings} className="pf-card space-y-3 p-5">
                <h2 className="text-sm font-bold">ประกาศแถบแจ้งเตือน & สายด่วน</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    value={settingsForm.alert_banner_active}
                    onChange={(e) => setSettingsForm({ ...settingsForm, alert_banner_active: e.target.value })}
                    className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                  >
                    <option value="true">แสดงแถบประกาศหน้าแรก</option>
                    <option value="false">ซ่อนแถบประกาศ</option>
                  </select>
                  <select
                    value={settingsForm.alert_banner_level}
                    onChange={(e) => setSettingsForm({ ...settingsForm, alert_banner_level: e.target.value })}
                    className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                  >
                    <option value="info">ทั่วไป</option>
                    <option value="warning">เฝ้าระวัง</option>
                    <option value="danger">วิกฤต</option>
                  </select>
                </div>
                <input
                  value={settingsForm.alert_banner_text}
                  onChange={(e) => setSettingsForm({ ...settingsForm, alert_banner_text: e.target.value })}
                  placeholder="ข้อความแถบประกาศ"
                  className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                />
                <input
                  value={settingsForm.hotline_numbers}
                  onChange={(e) => setSettingsForm({ ...settingsForm, hotline_numbers: e.target.value })}
                  placeholder="เบอร์สายด่วนฉุกเฉิน"
                  className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                />
                <input
                  value={settingsForm.donation_center_address}
                  onChange={(e) => setSettingsForm({ ...settingsForm, donation_center_address: e.target.value })}
                  placeholder="ที่อยู่ศูนย์รับบริจาคหลัก"
                  className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-xs"
                />
                <div className="flex items-center gap-3">
                  <button type="submit" className="pf-btn-primary px-4 py-2 text-xs font-semibold">
                    บันทึกการตั้งค่า
                  </button>
                  {settingsSaved && <span className="text-xs text-[#346538]">บันทึกเรียบร้อย</span>}
                </div>
              </form>

              {/* Users List */}
              <div className="pf-card p-5">
                <h2 className="text-sm font-bold">ผู้ใช้งานระบบ ({adminUsers.length})</h2>
                <div className="mt-3 divide-y divide-[#EAEAEA]">
                  {adminUsers.map((u) => (
                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                      <div>
                        <span className="font-semibold text-[#1A1A1A]">{u.name}</span>{' '}
                        <span className="font-mono text-[#6B6B68]">({u.email})</span>
                        <span className="ml-2 rounded-full bg-[#F3F2EE] px-2 py-0.5 text-[10px] uppercase">
                          {u.role}
                        </span>
                        {u.is_banned && (
                          <span className="ml-1 rounded-full bg-[#FDEBEC] px-2 py-0.5 text-[10px] text-[#9F2F2D]">
                            ระงับ
                          </span>
                        )}
                      </div>
                      {u.id !== user.id && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleUserRole(u)}
                            className="rounded-md border border-[#EAEAEA] px-2.5 py-1 text-[11px] font-medium"
                          >
                            {u.role === 'admin' ? 'ลดเป็นสมาชิก' : 'ตั้งเป็นแอดมิน'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleUserBan(u)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#F6C8CB] bg-[#FDEBEC] px-2.5 py-1 text-[11px] font-medium text-[#9F2F2D]"
                          >
                            <Ban className="h-3 w-3" /> {u.is_banned ? 'ปลดแบน' : 'ระงับ'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
