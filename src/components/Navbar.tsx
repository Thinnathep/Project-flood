import { useState } from 'react';
import {
  Waves,
  ShieldCheck,
  AlertTriangle,
  HeartHandshake,
  LogIn,
  LogOut,
  Droplets,
  Users,
  Newspaper,
  Menu,
  X,
  User as UserIcon,
  SlidersHorizontal,
} from 'lucide-react';
import type { User } from '../types';

export type NavTab =
  | 'home'
  | 'help'
  | 'water'
  | 'safe-zones'
  | 'donations'
  | 'volunteers'
  | 'forum'
  | 'account';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenSosSettings: () => void;
}

export function Navbar({
  activeTab,
  onSelectTab,
  user,
  onOpenAuth,
  onLogout,
  onOpenSosSettings,
}: NavbarProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  const navItems: { id: NavTab; label: string; icon: typeof Waves }[] = [
    { id: 'home', label: 'ภาพรวม', icon: Waves },
    { id: 'help', label: 'แจ้งเหตุ', icon: AlertTriangle },
    { id: 'water', label: 'ระดับน้ำ/ฝน', icon: Droplets },
    { id: 'safe-zones', label: 'จุดปลอดภัย', icon: ShieldCheck },
    { id: 'donations', label: 'บริจาค', icon: HeartHandshake },
    { id: 'volunteers', label: 'อาสา', icon: Users },
    { id: 'forum', label: 'ข่าว/ฟอรั่ม', icon: Newspaper },
  ];

  const mobilePrimary: { id: NavTab; label: string; icon: typeof Waves }[] = [
    { id: 'home', label: 'ภาพรวม', icon: Waves },
    { id: 'help', label: 'แจ้งเหตุ', icon: AlertTriangle },
    { id: 'water', label: 'ระดับน้ำ', icon: Droplets },
    { id: 'safe-zones', label: 'จุดปลอดภัย', icon: ShieldCheck },
  ];

  const mobileExtra: { id: NavTab; label: string; desc: string; icon: typeof Waves }[] = [
    { id: 'donations', label: 'บริจาค & คลังสิ่งของ', desc: 'สิ่งของขาดแคลนและยอดคงคลัง', icon: HeartHandshake },
    { id: 'volunteers', label: 'อาสาสมัคร', desc: 'ลงทะเบียนทีมกู้ภัยและเรือ', icon: Users },
    { id: 'forum', label: 'ข่าวสาร & ฟอรั่มชุมชน', desc: 'ประกาศเตือนภัยและติดต่อศูนย์', icon: Newspaper },
  ];

  function handleSelect(tab: NavTab) {
    onSelectTab(tab);
    setMoreOpen(false);
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#EAEAEA] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="flex shrink-0 items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#1A1A1A] text-white">
              <Waves className="h-4 w-4" />
            </span>
            <div className="whitespace-nowrap">
              <div className="text-sm font-bold leading-none text-[#1A1A1A]">
                Project Flood <span className="font-mono text-xs font-medium text-[#6B6B68]">CR</span>
              </div>
              <div className="mt-0.5 text-[11px] leading-none text-[#6B6B68]">
                ศูนย์ข้อมูลน้ำท่วมเชียงราย
              </div>
            </div>
          </button>

          {/* Desktop Navigation — strictly single-row, whitespace-nowrap */}
          <nav aria-label="เมนูหลัก" className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-[#1A1A1A] text-white'
                      : 'text-[#2F3437] hover:bg-[#F7F6F3] hover:text-[#1A1A1A]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Actions (Citizen only — Admin lives cleanly at /admin) */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSosSettings}
              title="ตั้งค่าโปรไฟล์ SOS & ความเป็นส่วนตัว"
              aria-label="ตั้งค่าโปรไฟล์ SOS"
              className="hidden h-9 w-9 items-center justify-center rounded-md border border-[#EAEAEA] bg-white text-[#2F3437] hover:bg-[#F7F6F3] sm:inline-flex"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelect('account')}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium ${
                    activeTab === 'account'
                      ? 'border-[#1A1A1A] bg-[#1A1A1A] text-white'
                      : 'border-[#EAEAEA] bg-[#F7F6F3] text-[#1A1A1A] hover:bg-[#ECEBE6]'
                  }`}
                >
                  <UserIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[96px] truncate">{user.name}</span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  title="ออกจากระบบ"
                  aria-label="ออกจากระบบ"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#EAEAEA] bg-white text-[#6B6B68] hover:bg-[#F7F6F3] hover:text-[#1A1A1A]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#EAEAEA] bg-white px-3 text-xs font-medium text-[#1A1A1A] hover:bg-[#F7F6F3]"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" />
                <span>เข้าสู่ระบบ</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (5 thumb-friendly items, >= 44px touch targets) */}
      <nav
        aria-label="เมนูมือถือ"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#EAEAEA] bg-white/95 backdrop-blur-sm lg:hidden pb-safe"
      >
        <div className="grid grid-cols-5">
          {mobilePrimary.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${
                  active ? 'text-[#1A1A1A]' : 'text-[#6B6B68]'
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-md ${
                    active ? 'bg-[#1A1A1A] text-white' : ''
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${
              moreOpen || ['donations', 'volunteers', 'forum', 'account'].includes(activeTab)
                ? 'text-[#1A1A1A]'
                : 'text-[#6B6B68]'
            }`}
          >
            <span
              className={`flex h-7 w-11 items-center justify-center rounded-md ${
                ['donations', 'volunteers', 'forum', 'account'].includes(activeTab)
                  ? 'bg-[#1A1A1A] text-white'
                  : ''
              }`}
            >
              <Menu className="h-4 w-4" />
            </span>
            <span className="whitespace-nowrap">เพิ่มเติม</span>
          </button>
        </div>
      </nav>

      {/* Mobile Slide-Up More Drawer */}
      {moreOpen && (
        <div
          className="pf-animate-backdrop fixed inset-0 z-50 flex items-end bg-black/40 lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="pf-animate-sheet max-h-[85vh] w-full overflow-y-auto rounded-t-2xl border-t border-[#EAEAEA] bg-white p-5 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-3">
              <span className="text-sm font-bold text-[#1A1A1A]">เมนูเพิ่มเติม</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="ปิดเมนู"
                className="flex h-9 w-9 items-center justify-center rounded-md text-[#6B6B68] hover:bg-[#F7F6F3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {mobileExtra.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left ${
                      active
                        ? 'border-[#1A1A1A] bg-[#F7F6F3]'
                        : 'border-[#EAEAEA] bg-white hover:bg-[#F7F6F3]'
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#F7F6F3] text-[#1A1A1A]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[#1A1A1A]">{item.label}</div>
                      <div className="text-xs text-[#6B6B68]">{item.desc}</div>
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenSosSettings();
                }}
                className="flex w-full items-center gap-3 rounded-lg border border-[#EAEAEA] bg-white p-3 text-left hover:bg-[#F7F6F3]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#FDEBEC] text-[#9F2F2D]">
                  <SlidersHorizontal className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[#1A1A1A]">ตั้งค่า SOS & ความเป็นส่วนตัว</div>
                  <div className="text-xs text-[#6B6B68]">บันทึกโปรไฟล์ฉุกเฉินและโหมดเขย่าเครื่อง</div>
                </div>
              </button>

              {user && (
                <button
                  type="button"
                  onClick={() => handleSelect('account')}
                  className="flex w-full items-center gap-3 rounded-lg border border-[#EAEAEA] bg-white p-3 text-left hover:bg-[#F7F6F3]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#F7F6F3] text-[#1A1A1A]">
                    <UserIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[#1A1A1A]">ประวัติของฉัน ({user.name})</div>
                    <div className="text-xs text-[#6B6B68]">คำร้องและการบริจาคที่เคยส่ง</div>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
