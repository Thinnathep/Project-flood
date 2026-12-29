import type {
  AdminUser,
  ContactMessage,
  DemoDataSummary,
  Donation,
  DonationRequest,
  ForumComment,
  ForumPost,
  HelpRequest,
  InventoryItem,
  InventoryMovement,
  LiveRainSummary,
  LiveWaterStation,
  LiveWeatherFlood,
  SafeZone,
  SafeZoneImage,
  SiteSettings,
  SummaryStats,
  User,
  Volunteer,
  VolunteerSummary,
  WaterReport,
} from '../types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getSummary: () => request<SummaryStats>('/api/summary'),
  getSettings: () => request<{ settings: SiteSettings }>('/api/settings'),
  updateSettings: (payload: Partial<SiteSettings>) =>
    request<{ settings: SiteSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<{ user: User | null }>('/api/auth/me'),
  login: (email: string, password: string) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: { name: string; email: string; phone: string; password: string }) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Safe Zones + Multi-Images
  getSafeZones: (district = '', type = '') => {
    const qs = new URLSearchParams();
    if (district) qs.set('district', district);
    if (type) qs.set('type', type);
    return request<{ safeZones: SafeZone[] }>(`/api/safe-zones?${qs.toString()}`);
  },
  createSafeZone: (payload: Partial<SafeZone>) =>
    request<{ safeZone: SafeZone }>('/api/safe-zones', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSafeZone: (id: number, payload: Partial<SafeZone>) =>
    request<{ safeZone: SafeZone }>(`/api/safe-zones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getSafeZoneImages: (id: number) =>
    request<{ images: SafeZoneImage[] }>(`/api/safe-zones/${id}/images`),
  addSafeZoneImage: (id: number, payload: { image_url: string; caption?: string }) =>
    request<{ image: SafeZoneImage }>(`/api/safe-zones/${id}/images`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteSafeZoneImage: (id: number, imageId: number) =>
    request<{ ok: boolean }>(`/api/safe-zones/${id}/images?image_id=${imageId}`, {
      method: 'DELETE',
    }),

  // Help Requests
  getHelpRequests: (params?: { tracking_code?: string; mine?: boolean; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.tracking_code) qs.set('tracking_code', params.tracking_code);
    if (params?.mine) qs.set('mine', '1');
    if (params?.status) qs.set('status', params.status);
    return request<{ requests?: HelpRequest[]; request?: HelpRequest }>(
      `/api/help-requests?${qs.toString()}`
    );
  },
  createHelpRequest: (payload: Record<string, unknown>) =>
    request<{ request: HelpRequest }>('/api/help-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateHelpRequest: (id: number, payload: { status?: string; response_note?: string }) =>
    request<{ request: HelpRequest }>(`/api/help-requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Donations
  getDonationRequests: (district = '') => {
    const qs = new URLSearchParams();
    if (district) qs.set('district', district);
    return request<{ donationRequests: DonationRequest[] }>(
      `/api/donation-requests?${qs.toString()}`
    );
  },
  createDonationRequest: (payload: Record<string, unknown>) =>
    request<{ donationRequest: DonationRequest }>('/api/donation-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDonations: (mine = false) =>
    request<{ donations: Donation[] }>(`/api/donations${mine ? '?mine=1' : ''}`),
  createDonation: (payload: Record<string, unknown>) =>
    request<{ donation: Donation }>('/api/donations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDonationStatus: (id: number, status: Donation['status']) =>
    request<{ donation: Donation }>('/api/donations', {
      method: 'PATCH',
      body: JSON.stringify({ id, status }),
    }),

  // Water Levels, Rainfall 24h & Weather/Flood Forecast
  getWaterLevels: () =>
    request<{
      stations: LiveWaterStation[];
      rain: LiveRainSummary | null;
      weather: LiveWeatherFlood | null;
      reports: WaterReport[];
      source: string;
      fetchedAt: string;
    }>('/api/water-levels'),
  createWaterReport: (payload: Record<string, unknown>) =>
    request<{ report: WaterReport }>('/api/water-levels', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteWaterReport: (id: number) =>
    request<{ ok: boolean }>(`/api/water-levels?id=${id}`, { method: 'DELETE' }),

  // Volunteers
  getVolunteers: () =>
    request<{ summary: VolunteerSummary; volunteers?: Volunteer[] }>('/api/volunteers'),
  createVolunteer: (payload: Record<string, unknown>) =>
    request<{ volunteer: Volunteer }>('/api/volunteers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateVolunteer: (id: number, payload: { status?: Volunteer['status']; note?: string }) =>
    request<{ volunteer: Volunteer }>('/api/volunteers', {
      method: 'PATCH',
      body: JSON.stringify({ id, ...payload }),
    }),

  // Relief Inventory Stock
  getInventory: () =>
    request<{ items: InventoryItem[]; movements: InventoryMovement[] }>('/api/inventory'),
  createInventoryItem: (payload: Record<string, unknown>) =>
    request<{ item: InventoryItem }>('/api/inventory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  recordInventoryMovement: (payload: {
    inventory_item_id: number;
    movement_type: 'in' | 'out';
    quantity: number;
    recipient_name?: string;
    recipient_district?: string;
    safe_zone_id?: number | null;
    reason?: string;
  }) =>
    request<{ item: InventoryItem; movement: InventoryMovement }>('/api/inventory', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Forum & Official News/Alerts
  getForumPosts: (type = '', q = '') => {
    const qs = new URLSearchParams();
    if (type) qs.set('type', type);
    if (q) qs.set('q', q);
    return request<{ posts: ForumPost[] }>(`/api/forum?${qs.toString()}`);
  },
  getForumPostDetail: (id: number) =>
    request<{ post: ForumPost; comments: ForumComment[] }>(`/api/forum/${id}`),
  createForumPost: (payload: Record<string, unknown>) =>
    request<{ post: ForumPost }>('/api/forum', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  interactForumPost: (
    id: number,
    payload: { action: 'like' | 'comment' | 'pin'; content?: string }
  ) =>
    request<{ ok: boolean; likes_count?: number; liked?: boolean; comment?: ForumComment; is_pinned?: boolean }>(
      `/api/forum/${id}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  deleteForumPost: (id: number, commentId?: number) =>
    request<{ ok: boolean }>(
      `/api/forum/${id}${commentId ? `?comment_id=${commentId}` : ''}`,
      { method: 'DELETE' }
    ),

  // Contact Messages
  getContacts: () => request<{ messages: ContactMessage[] }>('/api/contacts'),
  createContact: (payload: Record<string, unknown>) =>
    request<{ message: ContactMessage }>('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateContact: (id: number, payload: { status?: ContactMessage['status']; admin_reply?: string }) =>
    request<{ message: ContactMessage }>('/api/contacts', {
      method: 'PATCH',
      body: JSON.stringify({ id, ...payload }),
    }),

  // Admin Users & Demo Data
  getAdminUsers: () => request<{ users: AdminUser[] }>('/api/admin/users'),
  updateAdminUser: (id: number, payload: { role?: 'member' | 'admin'; is_banned?: boolean }) =>
    request<{ user: AdminUser }>('/api/admin/users', {
      method: 'PATCH',
      body: JSON.stringify({ id, ...payload }),
    }),
  getDemoDataSummary: () => request<DemoDataSummary>('/api/admin/demo-data'),
  purgeDemoData: () =>
    request<{ ok: boolean; message: string }>('/api/admin/demo-data', { method: 'DELETE' }),
};
