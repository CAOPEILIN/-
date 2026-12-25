export const DEFAULT_TIMEOUT_MS = 4500;
export const REFRESH_INTERVAL_MS = 15 * 60 * 1000;
export const STALE_THRESHOLD_MS = 2 * 60 * 60 * 1000;

export const CITIES = [
  { key: 'zhuhai', name: '珠海', lat: 22.271, lon: 113.5767 },
  { key: 'macao', name: '澳门', lat: 22.1987, lon: 113.5439 }
];

export const OFFICIAL_LINKS = {
  gate: 'https://www.fsm.gov.mo/psp/pspmonitor/mobile/PortasdoCerco.aspx',
  qingmao: 'https://www.fsm.gov.mo/psp/pspmonitor/mobile/Qingmao.aspx',
  hengqin: 'https://www.fsm.gov.mo/psp/pspmonitor/mobile/Hengqin.aspx',
  smg: 'https://www.smg.gov.mo/zh-hant'
};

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
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_gusts_10m',
    hourly:
      'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,wind_gusts_10m,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
    timezone: 'Asia/Shanghai',
    forecast_days: '3'
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

function parseZhuhaiHourMs(isoStr) {
  if (typeof isoStr !== 'string' || isoStr.length < 16) return NaN;
  return Date.parse(`${isoStr.slice(0, 16)}:00+08:00`);
}

function formatDayLabel(ms, nowMs) {
  const toYmd = (t) => new Date(t + 8 * 3600000).toISOString().slice(0, 10);
  const target = toYmd(ms);
  const today = toYmd(nowMs);
  const tomorrow = toYmd(nowMs + 24 * 3600000);
  if (target === today) return '今天';
  if (target === tomorrow) return '明天';
  const d = new Date(ms + 8 * 3600000);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

function formatClock(ms) {
  const d = new Date(ms + 8 * 3600000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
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
      gust: Math.round(Number(hourly.wind_gusts_10m?.[i] ?? 0)),
      text: describeWmoCode(hourly.weather_code?.[i])
    });
  }
  return points;
}

// 移植自 Eren-Life：纯前端计算珠海未来 3 天白天连续 4 小时适宜晾衣窗口（零后端、零代理）
function computeDryingWindow(zhuhaiItem, nowMs) {
  const hourly = zhuhaiItem?.hourly;
  if (!hourly || !Array.isArray(hourly.time)) return null;

  const sunsetByDay = new Map();
  const dailyTimes = zhuhaiItem.daily?.time || [];
  const dailySunsets = zhuhaiItem.daily?.sunset || [];
  dailyTimes.forEach((ymd, idx) => {
    const ms = parseZhuhaiHourMs(dailySunsets[idx]);
    if (Number.isFinite(ms)) sunsetByDay.set(ymd, ms);
  });

  const rows = hourly.time.map((t, i) => ({
    ymd: t.slice(0, 10),
    hour: Number(t.slice(11, 13)),
    ms: parseZhuhaiHourMs(t),
    rainProb: Number(hourly.precipitation_probability?.[i] ?? 100),
    rainMm: Number(hourly.precipitation?.[i] ?? 0),
    rh: Number(hourly.relative_humidity_2m?.[i] ?? 100),
    gust: Number(hourly.wind_gusts_10m?.[i] ?? 0)
  }));

  let best = null;
  for (let i = 0; i <= rows.length - 4; i += 1) {
    const seg = rows.slice(i, i + 4);
    if (seg[0].ms < nowMs - 30 * 60000) continue;
    if (seg.some((r) => r.ymd !== seg[0].ymd)) continue;
    if (seg[0].hour < 8) continue;

    const sunsetMs = sunsetByDay.get(seg[0].ymd);
    const endMs = seg[3].ms + 3600000;
    if (Number.isFinite(sunsetMs) && endMs > sunsetMs) continue;
    if (!Number.isFinite(sunsetMs) && seg[3].hour > 17) continue;

    const maxProb = Math.max(...seg.map((r) => r.rainProb));
    const maxMm = Math.max(...seg.map((r) => r.rainMm));
    const maxGust = Math.max(...seg.map((r) => r.gust));
    const avgRh = Math.round(seg.reduce((sum, r) => sum + r.rh, 0) / 4);

    if (maxMm > 0 || maxProb >= 30 || maxGust >= 40 || avgRh > 75) continue;

    const score = (seg[0].ms - nowMs) / (24 * 3600000) * 18 + avgRh * 0.45 + maxGust * 0.4;
    if (!best || score < best.score) {
      best = {
        score,
        fromMs: seg[0].ms,
        toMs: endMs,
        dayLabel: formatDayLabel(seg[0].ms, nowMs),
        rangeText: `${formatDayLabel(seg[0].ms, nowMs)} ${formatClock(seg[0].ms)}–${formatClock(endMs)}`,
        avgRh,
        maxGust: Math.round(maxGust)
      };
    }
  }

  return best
    ? {
        rangeText: best.rangeText,
        avgRh: best.avgRh,
        maxGust: best.maxGust
      }
    : null;
}

// 综合珠澳未来 12 小时温度、降水与阵风生成一句出门带物建议
export function computeGoingOutAdvice(zhuhai, macao) {
  if (!zhuhai || !macao) return null;
  const upcoming = [...(zhuhai.hourly || []), ...(macao.hourly || [])];
  const maxRain = Math.max(
    zhuhai.rainProb || 0,
    macao.rainProb || 0,
    ...upcoming.map((h) => h.rainProb || 0)
  );
  const minTemp = Math.min(
    zhuhai.temp,
    macao.temp,
    ...upcoming.map((h) => h.temp)
  );
  const maxGust = Math.max(
    zhuhai.gust || 0,
    macao.gust || 0,
    ...upcoming.map((h) => h.gust || 0)
  );

  let headline = '天气平稳，轻装出门即可';
  if (maxRain >= 60) headline = '记得带伞，雨具先放包里';
  else if (maxRain >= 35) headline = '有阵雨可能，顺手带把折伞';
  else if (maxGust >= 38) headline = '阵风偏大，过海注意防风';
  else if (minTemp <= 14) headline = '体感偏冷，穿件厚外套再走';
  else if (minTemp <= 19) headline = '早晚微凉，带件轻薄外套';

  const notes = [];
  if (minTemp <= 14 && !headline.includes('厚外套')) notes.push('最低约 ' + minTemp + '°，注意保暖');
  else if (minTemp <= 19 && !headline.includes('外套')) notes.push('早晚约 ' + minTemp + '°，可备薄外套');
  if (maxGust >= 32) notes.push(`最大阵风约 ${Math.round(maxGust)} km/h`);
  if (maxRain < 35) notes.push(`近 12 小时降水概率低（最高 ${maxRain}%）`);
  else notes.push(`最高降水概率 ${maxRain}%`);

  return {
    headline,
    detail: notes.join(' · '),
    rainySoon: maxRain >= 45
  };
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
    const sunsetRaw = item.daily?.sunset?.[0];
    cities[city.key] = {
      name: city.name,
      temp: Math.round(item.current.temperature_2m),
      apparent: Math.round(item.current.apparent_temperature ?? item.current.temperature_2m),
      humidity: Math.round(item.current.relative_humidity_2m ?? 0),
      gust: Math.round(item.current.wind_gusts_10m ?? 0),
      text: describeWmoCode(item.current.weather_code),
      min: typeof minVal === 'number' ? Math.round(minVal) : null,
      max: typeof maxVal === 'number' ? Math.round(maxVal) : null,
      rainProb: typeof rainMax === 'number' ? Math.round(rainMax) : 0,
      sunset: typeof sunsetRaw === 'string' && sunsetRaw.length >= 16 ? sunsetRaw.slice(11, 16) : '',
      hourly: pickUpcomingHourly(item.hourly, item.current.time)
    };
  });

  return {
    fetchedAt,
    source: 'open-meteo',
    cities,
    advice: computeGoingOutAdvice(cities.zhuhai, cities.macao),
    drying: computeDryingWindow(list[0], fetchedAt)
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
