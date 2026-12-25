import { cloneDefaultShiftDefs, normalizeShiftCode } from './shifts.js';

export const STORAGE_KEY = 'peilin_shift_hub_v1';
export const SCHEMA_VERSION = 1;

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

export function getDefaultStorage() {
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return createMemoryStorage();
}

export function createInitialState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    shiftDefs: cloneDefaultShiftDefs(),
    months: {},
    weatherCache: null
  };
}

function sanitizeShiftDefs(defs) {
  if (!Array.isArray(defs) || defs.length === 0) {
    return cloneDefaultShiftDefs();
  }
  const seen = new Set();
  const clean = [];
  for (const item of defs) {
    if (!item || typeof item.code !== 'string') continue;
    const code = normalizeShiftCode(item.code);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    clean.push({
      code,
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : code,
      start: typeof item.start === 'string' ? item.start.trim() : '',
      end: typeof item.end === 'string' ? item.end.trim() : '',
      type: ['day', 'night', 'off', 'leave'].includes(item.type) ? item.type : 'day'
    });
  }
  return clean.length > 0 ? clean : cloneDefaultShiftDefs();
}

function sanitizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;

  const months = {};
  if (raw.months && typeof raw.months === 'object') {
    for (const [monthKey, monthVal] of Object.entries(raw.months)) {
      if (!/^\d{4}-\d{2}$/.test(monthKey) || !monthVal || typeof monthVal !== 'object') {
        continue;
      }
      const cleanDays = {};
      const srcDays = monthVal.days && typeof monthVal.days === 'object' ? monthVal.days : {};
      for (const [dayKey, entry] of Object.entries(srcDays)) {
        const dayNum = Number(dayKey);
        if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) continue;
        if (!entry || typeof entry !== 'object') continue;
        const code = typeof entry.code === 'string' ? normalizeShiftCode(entry.code) : '';
        const originalCode =
          typeof entry.originalCode === 'string' ? normalizeShiftCode(entry.originalCode) : '';
        const memo = typeof entry.memo === 'string' ? entry.memo.slice(0, 80) : '';
        if (!code && !memo) continue;
        cleanDays[String(dayNum)] = {
          code,
          originalCode: originalCode && originalCode !== code ? originalCode : '',
          memo,
          updatedAt: Number(entry.updatedAt) || Date.now()
        };
      }
      months[monthKey] = { days: cleanDays };
    }
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    shiftDefs: sanitizeShiftDefs(raw.shiftDefs),
    months,
    weatherCache: raw.weatherCache && typeof raw.weatherCache === 'object' ? raw.weatherCache : null
  };
}

export function loadState(storage = getDefaultStorage()) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createInitialState();
  }
}

export function saveState(state, storage = getDefaultStorage()) {
  const clean = sanitizeState(state);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore quota errors cleanly so UI stays responsive.
  }
  return clean;
}

export function getMonthDays(state, monthKey) {
  return (state.months && state.months[monthKey] && state.months[monthKey].days) || {};
}

export function setDayShift(state, monthKey, day, nextCode, options = {}) {
  const { isInitialImport = false, now = Date.now() } = options;
  const code = normalizeShiftCode(nextCode);
  if (!state.months[monthKey]) {
    state.months[monthKey] = { days: {} };
  }
  const key = String(day);
  const prev = state.months[monthKey].days[key] || {
    code: '',
    originalCode: '',
    memo: '',
    updatedAt: now
  };

  if (!code) {
    if (prev.memo) {
      state.months[monthKey].days[key] = {
        code: '',
        originalCode: '',
        memo: prev.memo,
        updatedAt: now
      };
    } else {
      delete state.months[monthKey].days[key];
    }
    return state;
  }

  let originalCode = prev.originalCode || '';
  if (isInitialImport) {
    originalCode = '';
  } else if (prev.code && prev.code !== code && !originalCode) {
    originalCode = prev.code;
  } else if (originalCode === code) {
    originalCode = '';
  }

  state.months[monthKey].days[key] = {
    code,
    originalCode,
    memo: prev.memo || '',
    updatedAt: now
  };
  return state;
}

export function setDayMemo(state, monthKey, day, memoText, now = Date.now()) {
  const memo = String(memoText || '').trim().slice(0, 80);
  if (!state.months[monthKey]) {
    state.months[monthKey] = { days: {} };
  }
  const key = String(day);
  const prev = state.months[monthKey].days[key] || {
    code: '',
    originalCode: '',
    memo: '',
    updatedAt: now
  };

  if (!memo && !prev.code) {
    delete state.months[monthKey].days[key];
    return state;
  }

  state.months[monthKey].days[key] = {
    code: prev.code || '',
    originalCode: prev.originalCode || '',
    memo,
    updatedAt: now
  };
  return state;
}

export function bulkSetMonthShifts(state, monthKey, dayToCodeMap, now = Date.now()) {
  if (!state.months[monthKey]) {
    state.months[monthKey] = { days: {} };
  }
  for (const [dayStr, code] of Object.entries(dayToCodeMap)) {
    const day = Number(dayStr);
    if (!Number.isInteger(day) || day < 1 || day > 31) continue;
    setDayShift(state, monthKey, day, code, { isInitialImport: true, now });
  }
  return state;
}

export function clearMonth(state, monthKey) {
  if (state.months && state.months[monthKey]) {
    delete state.months[monthKey];
  }
  return state;
}

export function exportBackupJson(state) {
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    shiftDefs: state.shiftDefs,
    months: state.months
  };
  return JSON.stringify(payload);
}

export function parseBackupJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: '备份内容为空' };
  }
  try {
    const parsed = JSON.parse(rawText.trim());
    if (!parsed || typeof parsed !== 'object' || typeof parsed.months !== 'object') {
      return { ok: false, error: '备份格式不正确，缺少排班数据' };
    }
    const clean = sanitizeState(parsed);
    const monthCount = Object.keys(clean.months).length;
    return { ok: true, state: clean, monthCount };
  } catch {
    return { ok: false, error: '无法解析 JSON，请确认完整复制了备份口令' };
  }
}
