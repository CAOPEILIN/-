export const DEFAULT_SHIFT_DEFS = [
  { code: 'C',  label: 'C 班',  start: '07:00', end: '15:30', type: 'day' },
  { code: 'C1', label: 'C1 班', start: '07:30', end: '16:00', type: 'day' },
  { code: 'D',  label: 'D 班',  start: '08:00', end: '16:30', type: 'day' },
  { code: 'E',  label: 'E 班',  start: '09:00', end: '17:30', type: 'day' },
  { code: 'F',  label: 'F 班',  start: '10:00', end: '18:30', type: 'day' },
  { code: 'G',  label: 'G 班',  start: '11:00', end: '19:30', type: 'day' },
  { code: 'I',  label: 'I 班',  start: '13:00', end: '21:30', type: 'day' },
  { code: 'J',  label: 'J 班',  start: '14:00', end: '22:30', type: 'day' },
  { code: 'J1', label: 'J1 班', start: '14:30', end: '23:00', type: 'day' },
  { code: 'K',  label: 'K 班',  start: '15:00', end: '23:30', type: 'day' },
  { code: 'M',  label: 'M 班',  start: '16:00', end: '00:30', type: 'day' },
  { code: 'N',  label: '夜班',  start: '23:00', end: '07:30', type: 'night' },
  { code: '休', label: '休息',  start: '',      end: '',      type: 'off' },
  { code: '假', label: '请假',  start: '',      end: '',      type: 'leave' }
];

const SHIFT_ALIASES = new Map([
  ['OFF', '休'],
  ['O', '休'],
  ['REST', '休'],
  ['R', '休'],
  ['休息', '休'],
  ['AL', '假'],
  ['LEAVE', '假'],
  ['年假', '假'],
  ['事假', '假'],
  ['病假', '假'],
  ['夜', 'N'],
  ['夜班', 'N']
]);

export function cloneDefaultShiftDefs() {
  return DEFAULT_SHIFT_DEFS.map((item) => ({ ...item }));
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

export function getShiftDef(code, shiftDefs = DEFAULT_SHIFT_DEFS) {
  if (!code) return null;
  const normalized = normalizeShiftCode(code);
  return shiftDefs.find((d) => d.code === normalized) || null;
}

export function isOvernightRange(start, end) {
  if (!start || !end) return false;
  return end <= start;
}

export function formatShiftTimeRange(def) {
  if (!def) return '未排班';
  if (def.type === 'off') return '全天休息';
  if (def.type === 'leave') return '休假 / 请假';
  if (!def.start || !def.end) return `${def.label || def.code}（可在设置里补全时间）`;
  const nextDay = isOvernightRange(def.start, def.end) ? '次日 ' : '';
  return `${def.start} – ${nextDay}${def.end}`;
}

export function getShiftCssClass(def) {
  if (!def) return 'shift--unset';
  if (def.type === 'night') return 'shift--night';
  if (def.type === 'off') return 'shift--off';
  if (def.type === 'leave') return 'shift--leave';
  return 'shift--day';
}

export function getShiftChipText(code, shiftDefs = DEFAULT_SHIFT_DEFS) {
  const def = getShiftDef(code, shiftDefs);
  if (!def) return code || '未排班';
  if (def.type === 'night') return `${def.code} 夜班`;
  if (def.type === 'off') return '休息';
  if (def.type === 'leave') return '请假';
  return `${def.code} 班`;
}
