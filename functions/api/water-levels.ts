import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';
import { hashIp } from '../_lib/security';
import { assessSubmissionRisk } from '../_lib/antifraud';
import { writeAuditLog } from '../_lib/audit';

const THAIWATER_WL_URL =
  'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/waterlevel_load?province_code=57';
const THAIWATER_RAIN_URL =
  'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/rain_24h?province_code=57';
const OPEN_METEO_WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=19.9105&longitude=99.8406&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m&daily=precipitation_sum,precipitation_probability_max&timezone=Asia%2FBangkok&forecast_days=3';
const OPEN_METEO_FLOOD_URL =
  'https://flood-api.open-meteo.com/v1/flood?latitude=19.9105&longitude=99.8406&daily=river_discharge,river_discharge_mean,river_discharge_max&forecast_days=3';

const THAIWATER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
  'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8',
};

const EDGE_CACHE_TTL_SECONDS = 300;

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

function mapSituationToStatus(level: number, storagePct: number | null): 'normal' | 'warning' | 'danger' {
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

async function readEdgeCache<T>(cacheKeyUrl: string): Promise<T | null> {
  try {
    const cache = (caches as unknown as { default?: Cache }).default;
    if (!cache) return null;
    const hit = await cache.match(new Request(cacheKeyUrl));
    if (!hit) return null;
    return (await hit.json()) as T;
  } catch {
    return null;
  }
}

async function writeEdgeCache(cacheKeyUrl: string, data: unknown, ttlSeconds = EDGE_CACHE_TTL_SECONDS) {
  try {
    const cache = (caches as unknown as { default?: Cache }).default;
    if (!cache) return;
    await cache.put(
      new Request(cacheKeyUrl),
      new Response(JSON.stringify(data), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': `public, max-age=${ttlSeconds}`,
        },
      })
    );
  } catch {
    // ignore cache write failures in local dev
  }
}

async function fetchChiangRaiStations() {
  const cacheKey = 'https://cache.project-flood.internal/thaiwater/wl-57-v1';
  const cached = await readEdgeCache<{ stations: unknown[]; source: string }>(cacheKey);
  if (cached && cached.stations.length > 0) {
    return cached;
  }

  try {
    const res = await fetch(THAIWATER_WL_URL, {
      headers: THAIWATER_HEADERS,
      signal: AbortSignal.timeout(9000),
    });

    if (!res.ok) {
      return { stations: [], source: `ThaiWater (HTTP ${res.status})` };
    }

    const raw = (await res.json()) as {
      waterlevel_data?: { data?: ThaiWaterRawItem[] };
    };
    const items = raw?.waterlevel_data?.data || [];

    const stations = items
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
      .map((it) => {
        const storage =
          it.storage_percent !== null && it.storage_percent !== undefined && it.storage_percent !== ''
            ? Number(it.storage_percent)
            : null;
        const msl =
          it.waterlevel_msl !== null && it.waterlevel_msl !== undefined && it.waterlevel_msl !== ''
            ? Number(it.waterlevel_msl)
            : null;
        const situation = Number(it.situation_level || 3);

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
          waterlevel_msl: Number.isFinite(msl) ? msl : null,
          min_bank: typeof it.station?.min_bank === 'number' ? it.station.min_bank : null,
          storage_percent: storage !== null && Number.isFinite(storage) ? storage : null,
          diff_wl_bank: it.diff_wl_bank || null,
          diff_wl_bank_text: it.diff_wl_bank_text || null,
          situation_level: situation,
          status: mapSituationToStatus(situation, storage !== null && Number.isFinite(storage) ? storage : null),
          updated_at: it.waterlevel_datetime || new Date().toISOString(),
        };
      })
      .sort((a, b) => {
        const rank = { danger: 0, warning: 1, normal: 2 };
        if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
        return (b.storage_percent ?? -1) - (a.storage_percent ?? -1);
      });

    const result = { stations, source: 'ThaiWater Public API (สสน./HII)' };
    if (stations.length > 0) {
      await writeEdgeCache(cacheKey, result);
    }
    return result;
  } catch {
    return { stations: [], source: 'Fallback (Neon DB)' };
  }
}

async function fetchChiangRaiRainfall() {
  const cacheKey = 'https://cache.project-flood.internal/thaiwater/rain-57-v1';
  const cached = await readEdgeCache<Record<string, unknown>>(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const res = await fetch(THAIWATER_RAIN_URL, {
      headers: THAIWATER_HEADERS,
      signal: AbortSignal.timeout(9000),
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
          latitude: typeof it.station?.tele_station_lat === 'number' ? it.station.tele_station_lat : null,
          longitude: typeof it.station?.tele_station_long === 'number' ? it.station.tele_station_long : null,
          updated_at: it.rainfall_datetime || '',
        };
      })
      .sort((a, b) => b.rain_24h - a.rain_24h);

    const rainingStations = parsed.filter((s) => s.rain_24h > 0).length;
    const heavyRainStations = parsed.filter((s) => s.rain_24h >= 35.1).length;
    const maxStation = parsed[0] || null;

    const summary = {
      source: 'ThaiWater 24h Rain API (สสน./ทน./ชป.)',
      total_stations: parsed.length,
      raining_stations: rainingStations,
      heavy_rain_stations: heavyRainStations,
      max_rain_24h: maxStation ? maxStation.rain_24h : 0,
      max_station_name: maxStation ? `${maxStation.station_name} (อ.${maxStation.district})` : null,
      top_stations: parsed.slice(0, 18),
    };
    if (parsed.length > 0) {
      await writeEdgeCache(cacheKey, summary);
    }
    return summary;
  } catch {
    return null;
  }
}

async function fetchChiangRaiWeatherAndFlood() {
  const cacheKey = 'https://cache.project-flood.internal/openmeteo/cr-v1';
  const cached = await readEdgeCache<Record<string, unknown>>(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const [wRes, fRes] = await Promise.all([
      fetch(OPEN_METEO_WEATHER_URL, { signal: AbortSignal.timeout(8000) }),
      fetch(OPEN_METEO_FLOOD_URL, { signal: AbortSignal.timeout(8000) }),
    ]);

    const wJson = wRes.ok
      ? ((await wRes.json()) as {
          current?: {
            temperature_2m?: number;
            relative_humidity_2m?: number;
            precipitation?: number;
            rain?: number;
            weather_code?: number;
            wind_speed_10m?: number;
            time?: string;
          };
          daily?: {
            time?: string[];
            precipitation_sum?: number[];
            precipitation_probability_max?: number[];
          };
        })
      : null;

    const fJson = fRes.ok
      ? ((await fRes.json()) as {
          daily?: {
            time?: string[];
            river_discharge?: number[];
            river_discharge_mean?: number[];
            river_discharge_max?: number[];
          };
        })
      : null;

    if (!wJson && !fJson) return null;

    const dailyForecast = (wJson?.daily?.time || []).map((date, idx) => ({
      date,
      precipitation_sum: wJson?.daily?.precipitation_sum?.[idx] ?? 0,
      precipitation_prob: wJson?.daily?.precipitation_probability_max?.[idx] ?? 0,
    }));

    const riverForecast = (fJson?.daily?.time || []).map((date, idx) => ({
      date,
      discharge_m3s: fJson?.daily?.river_discharge?.[idx] ?? null,
      discharge_mean_m3s: fJson?.daily?.river_discharge_mean?.[idx] ?? null,
    }));

    const result = {
      source: 'Open-Meteo + Copernicus GloFAS (อ.เมืองเชียงราย)',
      temperature_c: wJson?.current?.temperature_2m ?? null,
      humidity_pct: wJson?.current?.relative_humidity_2m ?? null,
      precipitation_mm: wJson?.current?.precipitation ?? 0,
      wind_kmh: wJson?.current?.wind_speed_10m ?? null,
      weather_code: wJson?.current?.weather_code ?? null,
      observed_at: wJson?.current?.time ?? null,
      daily_forecast: dailyForecast,
      river_discharge: riverForecast,
    };
    await writeEdgeCache(cacheKey, result, 600);
    return result;
  } catch {
    return null;
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const sql = getSql(env);
    const [live, rain, weather, reports] = await Promise.all([
      fetchChiangRaiStations(),
      fetchChiangRaiRainfall(),
      fetchChiangRaiWeatherAndFlood(),
      sql`
        SELECT *
        FROM water_reports
        ORDER BY created_at DESC
        LIMIT 60
      `,
    ]);

    return json({
      stations: live.stations,
      rain,
      weather,
      reports,
      source: live.source,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load water levels', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await getSessionUser(request, env);
    const body = (await request.json()) as Record<string, unknown>;

    const reporterName = String(body.reporter_name || user?.name || '').trim();
    const district = String(body.district || '').trim();
    const location = String(body.location || '').trim();
    const waterSourceType = body.water_source_type === 'flood_area' ? 'flood_area' : 'river';
    const waterSourceName = String(body.water_source_name || '').trim();
    const waterLevel = Number(body.water_level);
    const statusRaw = String(body.status || '');
    const status: 'normal' | 'warning' | 'danger' =
      statusRaw === 'danger' || statusRaw === 'warning' || statusRaw === 'normal'
        ? statusRaw
        : waterLevel >= 5
        ? 'danger'
        : waterLevel >= 3
        ? 'warning'
        : 'normal';

    if (!reporterName || !district || !location || !waterSourceName || !Number.isFinite(waterLevel) || waterLevel < 0) {
      return errorJson('กรุณากรอกชื่อผู้รายงาน อำเภอ จุดสำรวจ ชื่อแหล่งน้ำ และระดับน้ำให้ครบถ้วน', 400);
    }

    const lat = body.latitude !== undefined && body.latitude !== '' && body.latitude !== null ? Number(body.latitude) : null;
    const lng = body.longitude !== undefined && body.longitude !== '' && body.longitude !== null ? Number(body.longitude) : null;
    const imageUrl = body.image_url ? String(body.image_url).trim() : null;
    if (imageUrl && imageUrl.length > 350_000) {
      return errorJson('รูปภาพมีขนาดใหญ่เกินกำหนด กรุณาเลือกรูปที่เล็กลง', 400);
    }

    const sql = getSql(env);
    const ipHash = await hashIp(request, env);
    const dupRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM water_reports
      WHERE ip_hash = ${ipHash} AND created_at >= NOW() - INTERVAL '15 minutes'
    `;
    const risk = assessSubmissionRisk({
      body,
      textToScan: `${reporterName} ${location} ${waterSourceName} ${body.description || ''}`,
      latitude: Number.isFinite(lat as number) ? lat : null,
      longitude: Number.isFinite(lng as number) ? lng : null,
      isAuthenticated: Boolean(user),
      recentDuplicateCount: Number(dupRows[0]?.cnt || 0),
    });
    if (risk.blocked) {
      return errorJson(risk.blockReason || 'ไม่สามารถบันทึกรายงานได้', 400);
    }

    const [created] = await sql`
      INSERT INTO water_reports (
        user_id, reporter_name, district, location, water_source_type,
        water_source_name, water_level, status, latitude, longitude, description, image_url,
        risk_score, risk_flags, ip_hash, is_demo
      ) VALUES (
        ${user ? user.id : null},
        ${reporterName},
        ${district},
        ${location},
        ${waterSourceType},
        ${waterSourceName},
        ${waterLevel},
        ${status},
        ${Number.isFinite(lat as number) ? lat : null},
        ${Number.isFinite(lng as number) ? lng : null},
        ${body.description ? String(body.description).trim() : null},
        ${imageUrl},
        ${risk.riskScore},
        ${JSON.stringify(risk.riskFlags)}::jsonb,
        ${ipHash},
        FALSE
      )
      RETURNING *
    `;

    await writeAuditLog(sql, env, request, {
      actor: user,
      actorNameOverride: reporterName,
      action: 'water_report.create',
      entityType: 'water_report',
      entityId: Number(created.id),
      summary: `รายงานระดับน้ำชุมชน: ${location} (${waterSourceName} ${waterLevel} ม., อ.${district})`,
      afterData: { water_level: waterLevel, status, risk_score: risk.riskScore },
    });

    return json({ report: created }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to create water report', 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('เฉพาะแอดมินเท่านั้นที่ลบรายงานระดับน้ำได้', 403);
  }

  try {
    const url = new URL(request.url);
    const id = Number(url.searchParams.get('id'));
    if (!Number.isFinite(id)) return errorJson('Invalid id', 400);

    const sql = getSql(env);
    await sql`DELETE FROM water_reports WHERE id = ${id}`;
    return json({ ok: true });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to delete water report', 500);
  }
};
