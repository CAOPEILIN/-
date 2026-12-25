// 前厅部班次上班时间排序（N 夜班排在 M 后面）
export const WORK_SHIFT_ORDER = [
  'C',
  'C1',
  'D',
  'E',
  'F',
  'G',
  'I',
  'J',
  'J1',
  'K',
  'M',
  'N'
];

export const DEFAULT_SHIFT_DEFS = [
  {
    code: 'C',
    label: 'C 早班',
    start: '07:00',
    end: '16:00',
    type: 'morning',
    alarms: [
      { label: '起床', time: '05:30' },
      { label: '洗漱', time: '05:40' },
      { label: '出门', time: '05:55' }
    ]
  },
  {
    code: 'J1',
    label: 'J1 午班',
    start: '14:30',
    end: '23:30',
    type: 'afternoon',
    alarms: [
      { label: '起床', time: '12:50' },
      { label: '洗漱', time: '13:10' },
      { label: '出门', time: '13:30' }
    ]
  },
  {
    code: 'M',
    label: 'M 夜班',
    start: '23:00',
    end: '08:00',
    type: 'night',
    alarms: [
      { label: '起床', time: '21:20' },
      { label: '洗漱', time: '21:40' },
      { label: '出门', time: '21:55' }
    ]
  },
  { code: 'DO', label: 'DO 例假', start: '', end: '', type: 'off', alarms: [] },
  { code: 'PH', label: 'PH 假期', start: '', end: '', type: 'off', alarms: [] },
  { code: 'AL', label: 'AL 年假', start: '', end: '', type: 'leave', alarms: [] },
  { code: 'DO/AL', label: 'DO/AL 各半', start: '', end: '', type: 'leave', alarms: [] },
  { code: 'AL/NP', label: 'AL/NP 各半', start: '', end: '', type: 'leave', alarms: [] },
  { code: 'C1', label: 'C1 班', start: '07:30', end: '16:30', type: 'day', alarms: [] },
  { code: 'D', label: 'D 班', start: '08:00', end: '17:00', type: 'day', alarms: [] },
  { code: 'E', label: 'E 班', start: '09:00', end: '18:00', type: 'day', alarms: [] },
  { code: 'F', label: 'F 班', start: '10:00', end: '19:00', type: 'day', alarms: [] },
  { code: 'G', label: 'G 班', start: '11:00', end: '20:00', type: 'day', alarms: [] },
  { code: 'I', label: 'I 班', start: '13:00', end: '22:00', type: 'day', alarms: [] },
  { code: 'J', label: 'J 班', start: '14:00', end: '23:00', type: 'day', alarms: [] },
  { code: 'K', label: 'K 班', start: '15:00', end: '00:00', type: 'day', alarms: [] },
  { code: 'N', label: 'N 夜班', start: '00:00', end: '09:00', type: 'night', alarms: [] }
];

// 额外支持的休息/假别代号（多用于同事名单导入）
export const EXTRA_REST_CODES = new Set([
  'DO',
  'PH',
  'AL',
  'DO/AL',
  'AL/NP',
  'CO',
  'OP',
  'WL',
  'MR',
  'ML',
  'NP',
  'PL',
  'SL',
  'CAL',
  'EAL',
  'ALSL',
  'ALG'
]);

// 半天班 + 半天假的代码在当日名单中归入对应上班班次
const HALF_WORK_MAP = new Map([
  ['DAL', 'D'],
  ['D/AL', 'D'],
  ['GNP', 'G'],
  ['G/NP', 'G']
]);

const SHIFT_ALIASES = new Map([
  ['休', 'DO'],
  ['休息', 'DO'],
  ['例假', 'DO'],
  ['OFF', 'DO'],
  ['O', 'DO'],
  ['REST', 'DO'],
  ['R', 'DO'],
  ['假', 'AL'],
  ['年假', 'AL'],
  ['LEAVE', 'AL'],
  ['公众假期', 'PH'],
  ['公眾假期', 'PH'],
  ['DOAL', 'DO/AL'],
  ['ALNP', 'AL/NP'],
  ['夜', 'M'],
  ['夜班', 'M']
]);

export function cloneDefaultShiftDefs() {
  return DEFAULT_SHIFT_DEFS.map((item) => ({
    ...item,
    alarms: (item.alarms || []).map((a) => ({ ...a }))
  }));
}

export function normalizeShiftCode(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (SHIFT_ALIASES.has(trimmed)) return SHIFT_ALIASES.get(trimmed);
  if (SHIFT_ALIASES.has(upper)) return SHIFT_ALIASES.get(upper);
  return upper;
}

export function isKnownShiftCode(code, shiftDefs = DEFAULT_SHIFT_DEFS) {
  const normalized = normalizeShiftCode(code);
  if (!normalized) return false;
  if (shiftDefs.some((d) => d.code === normalized)) return true;
  if (EXTRA_REST_CODES.has(normalized)) return true;
  if (HALF_WORK_MAP.has(normalized)) return true;
  return false;
}

export function getShiftDef(code, shiftDefs = DEFAULT_SHIFT_DEFS) {
  if (!code) return null;
  const normalized = normalizeShiftCode(code);
  const exact = shiftDefs.find((d) => d.code === normalized);
  if (exact) return exact;
  if (EXTRA_REST_CODES.has(normalized)) {
    return { code: normalized, label: `${normalized} 休息`, start: '', end: '', type: 'off', alarms: [] };
  }
  if (HALF_WORK_MAP.has(normalized)) {
    const base = shiftDefs.find((d) => d.code === HALF_WORK_MAP.get(normalized));
    return {
      code: normalized,
      label: `${normalized} 半班`,
      start: base?.start || '',
      end: base?.end || '',
      type: 'day',
      alarms: []
    };
  }
  return null;
}

export function getRosterBucket(code, shiftDefs = DEFAULT_SHIFT_DEFS) {
  const normalized = normalizeShiftCode(code);
  if (!normalized || normalized === 'NA') return null;
  if (HALF_WORK_MAP.has(normalized)) {
    return { kind: 'work', code: HALF_WORK_MAP.get(normalized) };
  }
  if (EXTRA_REST_CODES.has(normalized)) {
    return { kind: 'rest', code: normalized };
  }
  const def = getShiftDef(normalized, shiftDefs);
  if (def && (def.type === 'off' || def.type === 'leave')) {
    return { kind: 'rest', code: normalized };
  }
  return { kind: 'work', code: normalized };
}

export function isRestShift(code, shiftDefs = DEFAULT_SHIFT_DEFS) {
  const def = getShiftDef(code, shiftDefs);
  if (!def) return false;
  return def.type === 'off' || def.type === 'leave';
}

export function isOvernightRange(start, end) {
  if (!start || !end) return false;
  return end <= start;
}

export function formatShiftTimeRange(def) {
  if (!def) return '未排班';
  if (def.code === 'DO') return '例假休息 · 不用设闹钟';
  if (def.code === 'PH') return '公众假期 · 不用上班';
  if (def.code === 'AL') return '年假休息 · 不用上班';
  if (def.code === 'DO/AL') return '例假 / 年假各半 · 休息';
  if (def.code === 'AL/NP') return '年假 / 无薪假各半 · 休息';
  if (def.type === 'off' || def.type === 'leave') return '休息日 · 不用上班';
  if (!def.start || !def.end) return `${def.label || def.code}`;
  const nextDay = isOvernightRange(def.start, def.end) ? '次日 ' : '';
  return `${def.start} → ${nextDay}${def.end}`;
}

export function getShiftToneClass(code, shiftDefs = DEFAULT_SHIFT_DEFS) {
  const normalized = normalizeShiftCode(code);
  if (!normalized) return 'tone--unset';
  if (normalized === 'C') return 'tone--c';
  if (normalized === 'J1') return 'tone--j1';
  if (normalized === 'M' || normalized === 'N') return 'tone--m';
  const def = getShiftDef(normalized, shiftDefs);
  if (!def) return 'tone--other';
  if (def.type === 'morning') return 'tone--c';
  if (def.type === 'afternoon') return 'tone--j1';
  if (def.type === 'night') return 'tone--m';
  if (def.type === 'off' || def.type === 'leave') return 'tone--rest';
  return 'tone--other';
}

export function getShiftChipText(code, shiftDefs = DEFAULT_SHIFT_DEFS) {
  const def = getShiftDef(code, shiftDefs);
  if (!def) return code || '未排班';
  if (def.code === 'C') return 'C 早班';
  if (def.code === 'J1') return 'J1 午班';
  if (def.code === 'M') return 'M 夜班';
  if (def.code === 'N') return 'N 夜班';
  if (def.code === 'DO') return 'DO 例假';
  if (def.code === 'PH') return 'PH 假期';
  if (def.code === 'AL') return 'AL 年假';
  if (def.code === 'DO/AL') return 'DO/AL 休';
  if (def.code === 'AL/NP') return 'AL/NP 休';
  return def.label || def.code;
}
