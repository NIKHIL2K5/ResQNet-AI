import { env } from '../config/env';
import { logger } from '../config/logger';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const geocodeCache = new Map<string, CacheEntry<unknown>>();
let lastNominatimRequestAt = 0;

export async function fetchOpenMeteoWeather(latitude: number, longitude: number) {
  const url = new URL(`${env.OPEN_METEO_BASE_URL}/forecast`);
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('current', 'temperature_2m,precipitation,wind_speed_10m,weather_code');
  url.searchParams.set('hourly', 'precipitation,wind_speed_10m');
  url.searchParams.set('forecast_days', '2');
  url.searchParams.set('timezone', 'UTC');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      current?: {
        time?: string;
        temperature_2m?: number;
        precipitation?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
      hourly?: Record<string, unknown>;
    };

    const observedAt = json.current?.time ? new Date(json.current.time) : new Date();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    return {
      ok: true as const,
      source: 'open-meteo',
      temperatureC: json.current?.temperature_2m ?? null,
      precipitationMm: json.current?.precipitation ?? null,
      windSpeedKmh: json.current?.wind_speed_10m ?? null,
      weatherCode: json.current?.weather_code ?? null,
      observedAt,
      expiresAt,
      isStale: Date.now() - observedAt.getTime() > 2 * 60 * 60 * 1000,
      forecastSummary: json.hourly ? { note: 'Live Open-Meteo 48h hourly precipitation/wind forecast; rainfall forecast != verified flood.' } : null,
    };
  } catch (err) {
    logger.warn({ err, latitude, longitude }, 'Open-Meteo request failed');
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : 'Open-Meteo unavailable',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchOsrmRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
) {
  const url = `${env.OSRM_BASE_URL}/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson&alternatives=true`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`OSRM HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { type: string; coordinates: number[][] };
      }>;
    };
    if (data.code !== 'Ok' || !data.routes?.length) {
      return { ok: false as const, error: 'OSRM returned no routes' };
    }
    return {
      ok: true as const,
      routes: data.routes.map((r) => ({
        distanceKm: Number((r.distance / 1000).toFixed(2)),
        estimatedMinutes: Math.max(1, Math.round(r.duration / 60)),
        geometryGeoJson: r.geometry,
      })),
    };
  } catch (err) {
    logger.warn({ err }, 'OSRM route request failed; falling back to geodesic estimate');
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : 'OSRM unavailable',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function geocodeNominatim(query: string) {
  const normalized = query.trim().toLowerCase();
  const cached = geocodeCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true as const, cached: true, results: cached.value };
  }

  // Respect Nominatim public usage policy: max 1 request/sec
  const elapsed = Date.now() - lastNominatimRequestAt;
  if (elapsed < 1100) {
    await new Promise((r) => setTimeout(r, 1100 - elapsed));
  }
  lastNominatimRequestAt = Date.now();

  const url = new URL(`${env.NOMINATIM_BASE_URL}/search`);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '5');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': env.NOMINATIM_USER_AGENT },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const results = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
    const formatted = results.map((r) => ({
      displayName: r.display_name,
      latitude: Number(r.lat),
      longitude: Number(r.lon),
    }));
    geocodeCache.set(normalized, { value: formatted, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
    return { ok: true as const, cached: false, results: formatted };
  } catch (err) {
    logger.warn({ err, query }, 'Nominatim geocoding failed');
    return { ok: false as const, error: err instanceof Error ? err.message : 'Nominatim unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}
