import { cloneDefaultShiftDefs, normalizeShiftCode } from './shifts.js';

export const STORAGE_KEY = 'peilin_shift_hub_v2';
export const LEGACY_V1_KEY = 'peilin_shift_hub_v1';
export const SCHEMA_VERSION = 3;

export const TASK_REPEATS = {
  once: '不重复',
  week: '每周',
  month: '每月',
  year: '每年'
};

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

export function createPerson({
  id = 'me',
  name = '我',
  role = 'primary',
  showAlarms = true,
  months = {}
} = {}) {
  return {
    id,
    name: String(name || '未命名').trim().slice(0, 16) || '未命名',
    role: role === 'roster' ? 'roster' : 'primary',
    showAlarms: showAlarms !== false,
    months
  };
}

export function createInitialState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    calendarTheme: 'mineral',
    activePersonId: 'me',
    shiftDefs: cloneDefaultShiftDefs(),
    people: [createPerson({ id: 'me', name: '我', role: 'primary', showAlarms: true })],
    tasks: [],
    weatherCache: null
  };
}

function sanitizeAlarms(alarms) {
  if (!Array.isArray(alarms)) return [];
  return alarms
    .filter((a) => a && typeof a.time === 'string' && a.time.trim())
    .slice(0, 4)
    .map((a) => ({
      label: typeof a.label === 'string' && a.label.trim() ? a.label.trim().slice(0, 8) : '闹钟',
      time: a.time.trim().slice(0, 8)
    }));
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
      type: ['morning', 'afternoon', 'day', 'night', 'off', 'leave'].includes(item.type)
        ? item.type
        : 'day',
      alarms: sanitizeAlarms(item.alarms)
    });
  }
  return clean.length > 0 ? clean : cloneDefaultShiftDefs();
}

function sanitizeMonths(rawMonths) {
  const months = {};
  if (!rawMonths || typeof rawMonths !== 'object') return months;
  for (const [monthKey, monthVal] of Object.entries(rawMonths)) {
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
  return months;
}

function sanitizePeople(rawPeople) {
  if (!Array.isArray(rawPeople) || rawPeople.length === 0) {
    return [createPerson({ id: 'me', name: '我', role: 'primary', showAlarms: true })];
  }
  const seenIds = new Set();
  const clean = [];
  for (const p of rawPeople) {
    if (!p || typeof p !== 'object') continue;
    const id =
      typeof p.id === 'string' && p.id.trim()
        ? p.id.trim()
        : `p_${clean.length + 1}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    clean.push(
      createPerson({
        id,
        name: p.name,
        role: p.role,
        showAlarms: p.showAlarms,
        months: sanitizeMonths(p.months)
      })
    );
  }
  if (clean.length === 0) {
    return [createPerson({ id: 'me', name: '我', role: 'primary', showAlarms: true })];
  }
  if (!clean.some((p) => p.role === 'primary')) {
    clean[0].role = 'primary';
  }
  return clean;
}

function sanitizeTasks(rawTasks) {
  if (!Array.isArray(rawTasks)) return [];
  const seen = new Set();
  const clean = [];
  for (const t of rawTasks) {
    if (!t || typeof t !== 'object') continue;
    const title = typeof t.title === 'string' ? t.title.trim().slice(0, 120) : '';
    if (!title) continue;
    const id =
      typeof t.id === 'string' && t.id.trim()
        ? t.id.trim()
        : `t_${clean.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const due = typeof t.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.due) ? t.due : '';
    const repeat = Object.hasOwn(TASK_REPEATS, t.repeat) ? t.repeat : 'once';
    clean.push({
      id,
      title,
      due,
      repeat,
      done: Boolean(t.done),
      spawnedNextId: typeof t.spawnedNextId === 'string' ? t.spawnedNextId : '',
      updatedAt: Number(t.updatedAt) || Date.now()
    });
  }
  return clean;
}

export function sanitizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;

  if (!Array.isArray(raw.people) && raw.months && typeof raw.months === 'object') {
    return {
      schemaVersion: SCHEMA_VERSION,
      calendarTheme: 'mineral',
      activePersonId: 'me',
      shiftDefs: cloneDefaultShiftDefs(),
      people: [
        createPerson({
          id: 'me',
          name: '我',
          role: 'primary',
          showAlarms: true,
          months: sanitizeMonths(raw.months)
        })
      ],
      tasks: [],
      weatherCache: raw.weatherCache && typeof raw.weatherCache === 'object' ? raw.weatherCache : null
    };
  }

  const people = sanitizePeople(raw.people);
  const activeExists = people.some((p) => p.id === raw.activePersonId && p.role === 'primary');
  const firstPrimary = people.find((p) => p.role === 'primary') || people[0];

  return {
    schemaVersion: SCHEMA_VERSION,
    calendarTheme: raw.calendarTheme === 'ink' ? 'ink' : 'mineral',
    activePersonId: activeExists ? raw.activePersonId : firstPrimary.id,
    shiftDefs: sanitizeShiftDefs(raw.shiftDefs),
    people,
    tasks: sanitizeTasks(raw.tasks),
    weatherCache: raw.weatherCache && typeof raw.weatherCache === 'object' ? raw.weatherCache : null
  };
}

export function loadState(storage = getDefaultStorage()) {
  try {
    const rawV2 = storage.getItem(STORAGE_KEY);
    if (rawV2) return sanitizeState(JSON.parse(rawV2));
    const rawV1 = storage.getItem(LEGACY_V1_KEY);
    if (rawV1) {
      const migrated = sanitizeState(JSON.parse(rawV1));
      saveState(migrated, storage);
      return migrated;
    }
    return createInitialState();
  } catch {
    return createInitialState();
  }
}

export function saveState(state, storage = getDefaultStorage()) {
  const clean = sanitizeState(state);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors gracefully.
  }
  return clean;
}

export function getPersonById(state, personId) {
  return (
    state.people.find((p) => p.id === personId) ||
    state.people.find((p) => p.id === state.activePersonId) ||
    state.people[0]
  );
}

export function getActivePerson(state) {
  return getPersonById(state, state.activePersonId);
}

export function getPrimaryPeople(state) {
  return state.people.filter((p) => p.role === 'primary');
}

export function upsertPerson(state, { id, name, role = 'primary', showAlarms = false }) {
  const trimmedName = String(name || '').trim().slice(0, 16);
  if (!trimmedName) return null;

  const existing =
    (id && state.people.find((p) => p.id === id)) ||
    state.people.find((p) => p.name === trimmedName);

  if (existing) {
    existing.name = trimmedName;
    existing.role = role === 'roster' ? 'roster' : 'primary';
    existing.showAlarms = Boolean(showAlarms);
    return existing;
  }

  const newId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const person = createPerson({ id: newId, name: trimmedName, role, showAlarms });
  state.people.push(person);
  return person;
}

export function removePerson(state, personId) {
  if (state.people.length <= 1) return false;
  const idx = state.people.findIndex((p) => p.id === personId);
  if (idx < 0) return false;
  state.people.splice(idx, 1);
  if (!state.people.some((p) => p.role === 'primary')) {
    state.people[0].role = 'primary';
  }
  if (!state.people.some((p) => p.id === state.activePersonId && p.role === 'primary')) {
    state.activePersonId = state.people.find((p) => p.role === 'primary').id;
  }
  return true;
}

export function getPersonMonthDays(state, personId, monthKey) {
  const person = getPersonById(state, personId);
  return (person && person.months && person.months[monthKey] && person.months[monthKey].days) || {};
}

export function setPersonDayShift(state, personId, monthKey, day, nextCode, options = {}) {
  const { isInitialImport = false, now = Date.now() } = options;
  const person = getPersonById(state, personId);
  if (!person) return state;

  const code = normalizeShiftCode(nextCode);
  if (!person.months[monthKey]) {
    person.months[monthKey] = { days: {} };
  }
  const key = String(day);
  const prev = person.months[monthKey].days[key] || {
    code: '',
    originalCode: '',
    memo: '',
    updatedAt: now
  };

  if (!code) {
    if (prev.memo) {
      person.months[monthKey].days[key] = {
        code: '',
        originalCode: '',
        memo: prev.memo,
        updatedAt: now
      };
    } else {
      delete person.months[monthKey].days[key];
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

  person.months[monthKey].days[key] = {
    code,
    originalCode,
    memo: prev.memo || '',
    updatedAt: now
  };
  return state;
}

export function setPersonDayMemo(state, personId, monthKey, day, memoText, now = Date.now()) {
  const person = getPersonById(state, personId);
  if (!person) return state;
  const memo = String(memoText || '').trim().slice(0, 80);
  if (!person.months[monthKey]) {
    person.months[monthKey] = { days: {} };
  }
  const key = String(day);
  const prev = person.months[monthKey].days[key] || {
    code: '',
    originalCode: '',
    memo: '',
    updatedAt: now
  };

  if (!memo && !prev.code) {
    delete person.months[monthKey].days[key];
    return state;
  }

  person.months[monthKey].days[key] = {
    code: prev.code || '',
    originalCode: prev.originalCode || '',
    memo,
    updatedAt: now
  };
  return state;
}

export function bulkSetPersonMonthShifts(state, personId, monthKey, dayToCodeMap, now = Date.now()) {
  const person = getPersonById(state, personId);
  if (!person) return state;
  if (!person.months[monthKey]) {
    person.months[monthKey] = { days: {} };
  }
  for (const [dayStr, code] of Object.entries(dayToCodeMap)) {
    const day = Number(dayStr);
    if (!Number.isInteger(day) || day < 1 || day > 31) continue;
    setPersonDayShift(state, person.id, monthKey, day, code, { isInitialImport: true, now });
  }
  return state;
}

export function clearPersonMonth(state, personId, monthKey) {
  const person = getPersonById(state, personId);
  if (person && person.months && person.months[monthKey]) {
    delete person.months[monthKey];
  }
  return state;
}

/* Personal Recurring Tasks (from Eren-OS, simplified & anti-misclick) */
export function computeNextDueDate(ymd, repeat) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  if (repeat === 'week') {
    const next = new Date(Date.UTC(y, m - 1, d + 7));
    return next.toISOString().slice(0, 10);
  }
  if (repeat === 'month') {
    const targetMonthDays = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const next = new Date(Date.UTC(y, m, Math.min(d, targetMonthDays)));
    return next.toISOString().slice(0, 10);
  }
  if (repeat === 'year') {
    const targetMonthDays = new Date(Date.UTC(y + 1, m, 0)).getUTCDate();
    const next = new Date(Date.UTC(y + 1, m - 1, Math.min(d, targetMonthDays)));
    return next.toISOString().slice(0, 10);
  }
  return '';
}

export function upsertTask(state, { id, title, due = '', repeat = 'once' }, now = Date.now()) {
  const cleanTitle = String(title || '').trim().slice(0, 120);
  if (!cleanTitle) return null;
  const cleanDue = /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '';
  const cleanRepeat = Object.hasOwn(TASK_REPEATS, repeat) ? repeat : 'once';

  const existing = id ? state.tasks.find((t) => t.id === id) : null;
  if (existing) {
    existing.title = cleanTitle;
    existing.due = cleanDue;
    existing.repeat = cleanRepeat;
    existing.updatedAt = now;
    return existing;
  }

  const task = {
    id: `t_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    due: cleanDue,
    repeat: cleanRepeat,
    done: false,
    spawnedNextId: '',
    updatedAt: now
  };
  state.tasks.unshift(task);
  return task;
}

export function toggleTaskDone(state, taskId, now = Date.now()) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, nextDue: '' };
  task.done = !task.done;
  task.updatedAt = now;

  let nextDue = '';
  if (task.done && task.repeat !== 'once' && task.due && !task.spawnedNextId) {
    nextDue = computeNextDueDate(task.due, task.repeat);
    if (nextDue) {
      const nextTask = {
        id: `t_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: task.title,
        due: nextDue,
        repeat: task.repeat,
        done: false,
        spawnedNextId: '',
        updatedAt: now
      };
      task.spawnedNextId = nextTask.id;
      state.tasks.unshift(nextTask);
    }
  }
  return { ok: true, done: task.done, nextDue };
}

export function removeTask(state, taskId) {
  const before = state.tasks.length;
  state.tasks = state.tasks.filter((t) => t.id !== taskId);
  return state.tasks.length < before;
}

export function exportBackupJson(state) {
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    calendarTheme: state.calendarTheme,
    activePersonId: state.activePersonId,
    shiftDefs: state.shiftDefs,
    people: state.people,
    tasks: state.tasks
  };
  return JSON.stringify(payload);
}

export function parseBackupJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: '备份内容为空' };
  }
  try {
    const parsed = JSON.parse(rawText.trim());
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (!Array.isArray(parsed.people) && typeof parsed.months !== 'object')
    ) {
      return { ok: false, error: '备份格式不正确，缺少人员或排班数据' };
    }
    const clean = sanitizeState(parsed);
    return {
      ok: true,
      state: clean,
      peopleCount: clean.people.length,
      taskCount: clean.tasks.length
    };
  } catch {
    return { ok: false, error: '无法解析 JSON，请确认完整复制了备份口令' };
  }
}
