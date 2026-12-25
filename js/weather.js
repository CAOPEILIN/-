export const DEFAULT_TIMEOUT_MS = 3500;
export const REFRESH_INTERVAL_MS = 15 * 60 * 1000;
export const STALE_THRESHOLD_MS = 2 * 60 * 60 * 1000;

export const CITIES = [
  { key: 'zhuhai', name: '珠海', lat: 22.271, lon: 113.5767 },
  { key: 'macao', name: '澳门', lat: 22.1987, lon: 113.5439 }
];

const WMO_TEXT = {
  0: '晴',
  1: '晴间多云',
  2: '多云',
  3: '阴',
  45: '有雾',
  48: '浓雾',
  51: '毛毛雨',
  53: '小雨',
  55: '阵雨',
  56: '冻毛毛雨',
  57: '冻雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '小冻雨',
  67: '大冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  80: '阵雨',
  81: '中阵雨',
  82: '大阵雨',
  95: '雷阵雨',
  96: '雷雨伴雹',
  99: '强雷雨'
};

export function describeWmoCode(code) {
  return WMO_TEXT[Number(code)] || '多云';
}

export function buildOpenMeteoUrl() {
  const lats = CITIES.map((c) => c.lat).join(',');
  const lons = CITIES.map((c) => c.lon).join(',');
  const params = new URLSearchParams({
    latitude: lats,
    longitude: lons,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code',
    hourly: 'temperature_2m,precipitation_probability,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'Asia/Shanghai',
    forecast_days: '2'
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

function pickUpcomingHourly(hourly, currentIso) {
  if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) return [];
  const currentPrefix = typeof currentIso === 'string' ? currentIso.slice(0, 13) : '';
  let startIdx = hourly.time.findIndex((t) => t.slice(0, 13) >= currentPrefix);
  if (startIdx < 0) startIdx = 0;

  const points = [];
  for (let i = startIdx; i < hourly.time.length && points.length < 6; i += 2) {
    const timeStr = hourly.time[i] || '';
    const hourLabel = timeStr.length >= 16 ? timeStr.slice(11, 16) : timeStr;
    points.push({
      time: hourLabel,
      temp: Math.round(Number(hourly.temperature_2m?.[i] ?? 0)),
      rainProb: Math.round(Number(hourly.precipitation_probability?.[i] ?? 0)),
      text: describeWmoCode(hourly.weather_code?.[i])
    });
  }
  return points;
}

export function parseOpenMeteoResponse(payload, fetchedAt = Date.now()) {
  const list = Array.isArray(payload) ? payload : [payload];
  if (list.length < 2) {
    throw new Error('Incomplete dual-city weather payload');
  }

  const cities = {};
  CITIES.forEach((city, idx) => {
    const item = list[idx];
    if (!item || !item.current || typeof item.current.temperature_2m !== 'number') {
      throw new Error(`Missing weather data for ${city.key}`);
    }
    const minVal = item.daily?.temperature_2m_min?.[0];
    const maxVal = item.daily?.temperature_2m_max?.[0];
    const rainMax = item.daily?.precipitation_probability_max?.[0];
    cities[city.key] = {
      name: city.name,
      temp: Math.round(item.current.temperature_2m),
      apparent: Math.round(item.current.apparent_temperature ?? item.current.temperature_2m),
      humidity: Math.round(item.current.relative_humidity_2m ?? 0),
      text: describeWmoCode(item.current.weather_code),
      min: typeof minVal === 'number' ? Math.round(minVal) : null,
      max: typeof maxVal === 'number' ? Math.round(maxVal) : null,
      rainProb: typeof rainMax === 'number' ? Math.round(rainMax) : 0,
      hourly: pickUpcomingHourly(item.hourly, item.current.time)
    };
  });

  return {
    fetchedAt,
    source: 'open-meteo',
    cities
  };
}

export function shouldRefreshWeather(cache, now = Date.now(), force = false) {
  if (force) return true;
  if (!cache || !cache.fetchedAt || !cache.cities) return true;
  return now - cache.fetchedAt >= REFRESH_INTERVAL_MS;
}

export function formatWeatherTimestamp(fetchedAt, now = Date.now(), isOfflineFallback = false) {
  if (!fetchedAt) {
    return { label: isOfflineFallback ? '暂不可用' : '待更新', stale: true };
  }
  const ageMs = Math.max(0, now - fetchedAt);
  const zhuhai = new Date(fetchedAt + 8 * 60 * 60 * 1000);
  const hh = String(zhuhai.getUTCHours()).padStart(2, '0');
  const mm = String(zhuhai.getUTCMinutes()).padStart(2, '0');
  const stale = ageMs >= STALE_THRESHOLD_MS;

  if (isOfflineFallback) {
    return { label: `缓存 ${hh}:${mm}`, stale: true };
  }
  if (ageMs < 60 * 1000) {
    return { label: `${hh}:${mm}`, stale: false };
  }
  return { label: stale ? `旧 ${hh}:${mm}` : `${hh}:${mm}`, stale };
}

export async function fetchDualCityWeather(options = {}) {
  const {
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    now = Date.now()
  } = options;

  if (typeof fetchImpl !== 'function') {
    return { ok: false, reason: 'no-fetch' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(buildOpenMeteoUrl(), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    });
    if (!response || !response.ok) {
      return { ok: false, reason: `http-${response?.status || 'err'}` };
    }
    const json = await response.json();
    const data = parseOpenMeteoResponse(json, now);
    return { ok: true, data };
  } catch (err) {
    const isAbort = err && err.name === 'AbortError';
    return { ok: false, reason: isAbort ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}
