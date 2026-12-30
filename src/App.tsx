import { useCallback, useEffect, useState } from 'react';
import { api } from './lib/api';
import { fetchThaiWaterDirectFallback } from './lib/thaiwaterClient';
import type {
  DonationRequest,
  ForumPost,
  HelpRequest,
  InventoryItem,
  InventoryMovement,
  LiveRainSummary,
  LiveWaterStation,
  LiveWeatherFlood,
  SafeZone,
  SiteSettings,
  SummaryStats,
  User,
  VolunteerSummary,
  WaterReport,
} from './types';
import { Navbar, type NavTab } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { ConsentBanner } from './components/ConsentBanner';
import { EmergencySosWidget } from './components/EmergencySosWidget';
import { HomePage } from './pages/HomePage';
import { SafeZonesPage } from './pages/SafeZonesPage';
import { HelpRequestPage } from './pages/HelpRequestPage';
import { DonationsPage } from './pages/DonationsPage';
import { WaterLevelsPage } from './pages/WaterLevelsPage';
import { VolunteersPage } from './pages/VolunteersPage';
import { ForumNewsPage } from './pages/ForumNewsPage';
import { AccountPage } from './pages/AccountPage';
import { AdminShell } from './pages/AdminShell';

const TAB_TO_PATH: Record<NavTab, string> = {
  home: '/',
  help: '/sos',
  water: '/water',
  'safe-zones': '/safe-zones',
  donations: '/donations',
  volunteers: '/volunteers',
  forum: '/forum',
  account: '/account',
};

function parseRoute(pathname: string): { isAdmin: boolean; tab: NavTab } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    return { isAdmin: true, tab: 'home' };
  }
  const match = (Object.entries(TAB_TO_PATH) as [NavTab, string][]).find(([, p]) => p === clean);
  return { isAdmin: false, tab: match ? match[0] : 'home' };
}

export function App() {
  const initial = parseRoute(typeof window !== 'undefined' ? window.location.pathname : '/');
  const [isAdminRoute, setIsAdminRoute] = useState(initial.isAdmin);
  const [activeTab, setActiveTab] = useState<NavTab>(initial.tab);
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [sosSettingsOpen, setSosSettingsOpen] = useState(false);

  const [summary, setSummary] = useState<SummaryStats | null>(null);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [safeZones, setSafeZones] = useState<SafeZone[]>([]);
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>([]);
  const [donationRequests, setDonationRequests] = useState<DonationRequest[]>([]);
  const [waterStations, setWaterStations] = useState<LiveWaterStation[]>([]);
  const [rainSummary, setRainSummary] = useState<LiveRainSummary | null>(null);
  const [weatherFlood, setWeatherFlood] = useState<LiveWeatherFlood | null>(null);
  const [waterReports, setWaterReports] = useState<WaterReport[]>([]);
  const [waterSource, setWaterSource] = useState('');
  const [waterFetchedAt, setWaterFetchedAt] = useState('');
  const [volunteerSummary, setVolunteerSummary] = useState<VolunteerSummary | null>(null);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [latestPosts, setLatestPosts] = useState<ForumPost[]>([]);
  const [loadError, setLoadError] = useState('');

  const navigateToTab = useCallback((tab: NavTab) => {
    const path = TAB_TO_PATH[tab];
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setIsAdminRoute(false);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToAdmin = useCallback(() => {
    if (window.location.pathname !== '/admin') {
      window.history.pushState({}, '', '/admin');
    }
    setIsAdminRoute(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRoute(window.location.pathname);
      setIsAdminRoute(parsed.isAdmin);
      setActiveTab(parsed.tab);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      setLoadError('');
      const [sumRes, setRes, zoneRes, helpRes, donRes, invRes, volRes, postRes] =
        await Promise.all([
          api.getSummary(),
          api.getSettings().catch(() => ({ settings: null })),
          api.getSafeZones(),
          api.getHelpRequests(),
          api.getDonationRequests(),
          api.getInventory().catch(() => ({ items: [], movements: [] })),
          api.getVolunteers().catch(() => ({ summary: null })),
          api.getForumPosts().catch(() => ({ posts: [] })),
        ]);

      setSummary(sumRes);
      if (setRes.settings) setSettings(setRes.settings);
      setSafeZones(zoneRes.safeZones);
      setHelpRequests(helpRes.requests || []);
      setDonationRequests(donRes.donationRequests);
      setInventoryItems(invRes.items || []);
      setInventoryMovements(invRes.movements || []);
      if (volRes.summary) setVolunteerSummary(volRes.summary);
      setLatestPosts(postRes.posts || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ API ได้');
    }
  }, []);

  const refreshWater = useCallback(async () => {
    let stations: LiveWaterStation[] = [];
    let rain: LiveRainSummary | null = null;
    let source = '';
    try {
      const res = await api.getWaterLevels();
      stations = res.stations || [];
      rain = res.rain || null;
      source = res.source || '';
      setWaterStations(stations);
      setRainSummary(rain);
      setWeatherFlood(res.weather || null);
      setWaterReports(res.reports || []);
      setWaterSource(source);
      setWaterFetchedAt(res.fetchedAt || '');
    } catch {
      // keep existing state when offline or proxy temporarily fails
    }

    // Automatic browser CORS fallback if Cloudflare edge IP is blocked by ThaiWater WAF
    if (stations.length === 0 || !rain) {
      const direct = await fetchThaiWaterDirectFallback({
        needStations: stations.length === 0,
        needRain: !rain,
      });
      if (direct.stations && direct.stations.length > 0) {
        setWaterStations(direct.stations);
        setWaterSource('ThaiWater Public API (เชื่อมต่อตรงจาก สสน./HII)');
        setWaterFetchedAt(new Date().toISOString());
      }
      if (direct.rain) {
        setRainSummary(direct.rain);
      }
    }
  }, []);

  useEffect(() => {
    api
      .getMe()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null));
    refreshData();
    refreshWater();
  }, [refreshData, refreshWater]);

  async function handleLogout() {
    await api.logout().catch(() => {});
    setUser(null);
    if (activeTab === 'account') navigateToTab('home');
    refreshData();
  }

  // Dedicated Full-Screen Admin Backoffice (/admin)
  if (isAdminRoute) {
    return (
      <AdminShell
        user={user}
        safeZones={safeZones}
        helpRequests={helpRequests}
        inventoryItems={inventoryItems}
        inventoryMovements={inventoryMovements}
        settings={settings}
        onAuthenticated={(u) => {
          setUser(u);
          refreshData();
        }}
        onLogout={handleLogout}
        onRefreshAll={refreshData}
        onExitAdmin={() => navigateToTab('home')}
      />
    );
  }

  // Public Citizen Frontend
  return (
    <div className="min-h-screen bg-[#F7F6F3] pb-24 text-[#1A1A1A] lg:pb-0">
      <Navbar
        activeTab={activeTab}
        onSelectTab={navigateToTab}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        onOpenSosSettings={() => setSosSettingsOpen(true)}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        {loadError && (
          <div className="mb-5 rounded-lg border border-[#EEDFA8] bg-[#FBF3DB] p-3.5 text-xs text-[#956400]">
            <strong>เชื่อมต่อ API ไม่ได้ชั่วคราว:</strong> {loadError} — ยังสามารถกดปุ่ม{' '}
            <strong>SOS ×5</strong> มุมขวาล่างเพื่อจับพิกัด GPS และส่งผ่าน SMS ได้ทันที
          </div>
        )}

        <div key={activeTab} className="pf-animate-page">
          {activeTab === 'home' && (
            <HomePage
              summary={summary}
              safeZones={safeZones}
              helpRequests={helpRequests}
              waterStations={waterStations}
              rainSummary={rainSummary}
              weatherFlood={weatherFlood}
              latestPosts={latestPosts}
              settings={settings}
              onNavigate={navigateToTab}
            />
          )}

          {activeTab === 'safe-zones' && <SafeZonesPage safeZones={safeZones} />}

          {activeTab === 'help' && (
            <HelpRequestPage user={user} onCreated={refreshData} />
          )}

          {activeTab === 'water' && (
            <WaterLevelsPage
              stations={waterStations}
              rain={rainSummary}
              weather={weatherFlood}
              reports={waterReports}
              source={waterSource}
              fetchedAt={waterFetchedAt}
              user={user}
              onRefresh={async () => {
                await Promise.all([refreshWater(), refreshData()]);
              }}
            />
          )}

          {activeTab === 'donations' && (
            <DonationsPage
              donationRequests={donationRequests}
              inventoryItems={inventoryItems}
              user={user}
              onDonated={refreshData}
            />
          )}

          {activeTab === 'volunteers' && (
            <VolunteersPage
              summary={volunteerSummary}
              user={user}
              onRegistered={refreshData}
            />
          )}

          {activeTab === 'forum' && (
            <ForumNewsPage
              user={user}
              settings={settings}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}

          {activeTab === 'account' && user && (
            <AccountPage
              user={user}
              onGoAdmin={user.role === 'admin' ? navigateToAdmin : undefined}
            />
          )}
        </div>
      </main>

      <footer className="mt-12 border-t border-[#EAEAEA] bg-white py-6 text-xs text-[#6B6B68]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row">
          <div>
            Project Flood เชียงราย • ข้อมูลโทรมาตรสดจาก สสน. (HII) & Open-Meteo
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setSosSettingsOpen(true)}
              className="hover:text-[#1A1A1A] hover:underline"
            >
              ตั้งค่า SOS / ความเป็นส่วนตัว
            </button>
            <button
              type="button"
              onClick={navigateToAdmin}
              className="font-mono text-[#6B6B68] hover:text-[#1A1A1A] hover:underline"
            >
              เข้าสู่ระบบเจ้าหน้าที่ (/admin)
            </button>
          </div>
        </div>
      </footer>

      <EmergencySosWidget
        user={user}
        onSynced={refreshData}
        onOpenSettings={() => setSosSettingsOpen(true)}
      />

      <ConsentBanner
        profileModalOpen={sosSettingsOpen}
        onCloseProfileModal={() => setSosSettingsOpen(false)}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          refreshData();
        }}
        onEnterAdmin={navigateToAdmin}
      />
    </div>
  );
}

export default App;
