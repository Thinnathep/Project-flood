import type { LiveRainSummary, LiveWaterStation } from '../types';

const THAIWATER_WL_URL =
  'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/waterlevel_load?province_code=57';
const THAIWATER_RAIN_URL =
  'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/rain_24h?province_code=57';

interface ThaiWaterRawItem {
  id: number;
  waterlevel_datetime?: string;
  waterlevel_msl?: string | null;
  storage_percent?: string | null;
  situation_level?: number;
  diff_wl_bank?: string | null;
  diff_wl_bank_text?: string | null;
  river_name?: string | null;
  agency?: { agency_shortname?: { th?: string }; agency_name?: { th?: string } };
  basin?: { basin_name?: { th?: string } };
  station?: {
    id?: number;
    tele_station_name?: { th?: string; en?: string };
    tele_station_oldcode?: string;
    tele_station_lat?: number;
    tele_station_long?: number;
    min_bank?: number | null;
  };
  geocode?: {
    province_code?: string;
    province_name?: { th?: string };
    amphoe_name?: { th?: string };
    tumbon_name?: { th?: string };
  };
}

interface ThaiWaterRainItem {
  id: number;
  rain_24h?: number | string | null;
  rain_1h?: number | string | null;
  rainfall_datetime?: string;
  agency?: { agency_shortname?: { th?: string }; agency_name?: { th?: string } };
  station?: {
    id?: number;
    tele_station_name?: { th?: string; en?: string };
    tele_station_lat?: number;
    tele_station_long?: number;
  };
  geocode?: {
    province_code?: string;
    province_name?: { th?: string };
    amphoe_name?: { th?: string };
    tumbon_name?: { th?: string };
  };
}

function mapSituationToStatus(
  level: number,
  storagePct: number | null
): 'normal' | 'warning' | 'danger' {
  if (level >= 5 || (storagePct !== null && storagePct >= 100)) return 'danger';
  if (level >= 4 || (storagePct !== null && storagePct >= 80)) return 'warning';
  return 'normal';
}

function mapRainLevel(mm24h: number): 'none' | 'light' | 'moderate' | 'heavy' | 'very_heavy' {
  if (mm24h >= 90) return 'very_heavy';
  if (mm24h >= 35.1) return 'heavy';
  if (mm24h >= 10.1) return 'moderate';
  if (mm24h > 0) return 'light';
  return 'none';
}

async function fetchStationsDirect(): Promise<LiveWaterStation[]> {
  try {
    const res = await fetch(THAIWATER_WL_URL, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const raw = (await res.json()) as {
      waterlevel_data?: { data?: ThaiWaterRawItem[] };
    };
    const items = raw?.waterlevel_data?.data || [];

    return items
      .filter(
        (it) =>
          it.geocode?.province_code === '57' ||
          it.geocode?.province_name?.th === 'เชียงราย'
      )
      .filter(
        (it) =>
          typeof it.station?.tele_station_lat === 'number' &&
          typeof it.station?.tele_station_long === 'number'
      )
      .map((it): LiveWaterStation => {
        const storage =
          it.storage_percent !== null &&
          it.storage_percent !== undefined &&
          it.storage_percent !== ''
            ? Number(it.storage_percent)
            : null;
        const msl =
          it.waterlevel_msl !== null &&
          it.waterlevel_msl !== undefined &&
          it.waterlevel_msl !== ''
            ? Number(it.waterlevel_msl)
            : null;
        const situation = Number(it.situation_level || 3);
        const safeStorage = storage !== null && Number.isFinite(storage) ? storage : null;

        return {
          id: it.station?.id || it.id,
          station_code: it.station?.tele_station_oldcode || `CR-${it.id}`,
          station_name:
            it.station?.tele_station_name?.th ||
            it.station?.tele_station_name?.en ||
            'สถานีวัดระดับน้ำ',
          river_name: it.river_name || it.basin?.basin_name?.th || 'ลุ่มน้ำโขงเหนือ',
          basin_name: it.basin?.basin_name?.th || 'ลุ่มน้ำโขงเหนือ',
          agency_name:
            it.agency?.agency_shortname?.th ||
            it.agency?.agency_name?.th ||
            'สสน.',
          district: it.geocode?.amphoe_name?.th || 'เชียงราย',
          subdistrict: it.geocode?.tumbon_name?.th || '',
          latitude: Number(it.station?.tele_station_lat),
          longitude: Number(it.station?.tele_station_long),
          waterlevel_msl: msl !== null && Number.isFinite(msl) ? msl : null,
          min_bank: typeof it.station?.min_bank === 'number' ? it.station.min_bank : null,
          storage_percent: safeStorage,
          diff_wl_bank: it.diff_wl_bank || null,
          diff_wl_bank_text: it.diff_wl_bank_text || null,
          situation_level: situation,
          status: mapSituationToStatus(situation, safeStorage),
          updated_at: it.waterlevel_datetime || new Date().toISOString(),
        };
      })
      .sort((a, b) => {
        const rank = { danger: 0, warning: 1, normal: 2 };
        if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
        return (b.storage_percent ?? -1) - (a.storage_percent ?? -1);
      });
  } catch {
    return [];
  }
}

async function fetchRainDirect(): Promise<LiveRainSummary | null> {
  try {
    const res = await fetch(THAIWATER_RAIN_URL, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as { data?: ThaiWaterRainItem[] };
    const items = (raw?.data || []).filter(
      (it) =>
        it.geocode?.province_code === '57' ||
        it.geocode?.province_name?.th === 'เชียงราย'
    );

    const parsed = items
      .map((it) => {
        const rain24 = Number(it.rain_24h ?? 0);
        const rain1 = Number(it.rain_1h ?? 0);
        const safe24 = Number.isFinite(rain24) ? rain24 : 0;
        const safe1 = Number.isFinite(rain1) ? rain1 : 0;
        return {
          id: it.station?.id || it.id,
          station_name:
            it.station?.tele_station_name?.th ||
            it.station?.tele_station_name?.en ||
            'สถานีวัดน้ำฝน',
          district: it.geocode?.amphoe_name?.th || 'เชียงราย',
          subdistrict: it.geocode?.tumbon_name?.th || '',
          agency_name:
            it.agency?.agency_shortname?.th ||
            it.agency?.agency_name?.th ||
            'สสน.',
          rain_24h: safe24,
          rain_1h: safe1,
          level: mapRainLevel(safe24),
          latitude:
            typeof it.station?.tele_station_lat === 'number'
              ? it.station.tele_station_lat
              : null,
          longitude:
            typeof it.station?.tele_station_long === 'number'
              ? it.station.tele_station_long
              : null,
          updated_at: it.rainfall_datetime || '',
        };
      })
      .sort((a, b) => b.rain_24h - a.rain_24h);

    if (parsed.length === 0) return null;

    const rainingStations = parsed.filter((s) => s.rain_24h > 0).length;
    const heavyRainStations = parsed.filter((s) => s.rain_24h >= 35.1).length;
    const maxStation = parsed[0] || null;

    return {
      source: 'ThaiWater 24h Rain API (เชื่อมต่อตรงจาก สสน./HII)',
      total_stations: parsed.length,
      raining_stations: rainingStations,
      heavy_rain_stations: heavyRainStations,
      max_rain_24h: maxStation ? maxStation.rain_24h : 0,
      max_station_name: maxStation
        ? `${maxStation.station_name} (อ.${maxStation.district})`
        : null,
      top_stations: parsed.slice(0, 18),
    };
  } catch {
    return null;
  }
}

export async function fetchThaiWaterDirectFallback(opts: {
  needStations: boolean;
  needRain: boolean;
}): Promise<{
  stations: LiveWaterStation[] | null;
  rain: LiveRainSummary | null;
}> {
  const [stations, rain] = await Promise.all([
    opts.needStations ? fetchStationsDirect() : Promise.resolve(null),
    opts.needRain ? fetchRainDirect() : Promise.resolve(null),
  ]);
  return {
    stations: stations && stations.length > 0 ? stations : null,
    rain,
  };
}
