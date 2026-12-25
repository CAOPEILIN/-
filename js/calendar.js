import { WORK_SHIFT_ORDER, getRosterBucket, normalizeShiftCode } from './shifts.js';

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function getZhuhaiDateParts(date = new Date()) {
  // Always compute date parts in UTC+8 (Asia/Shanghai) to prevent midnight drift across devices.
  const utcMs = date.getTime();
  const zhuhai = new Date(utcMs + 8 * 60 * 60 * 1000);
  return {
    year: zhuhai.getUTCFullYear(),
    month: zhuhai.getUTCMonth() + 1,
    day: zhuhai.getUTCDate(),
    hour: zhuhai.getUTCHours(),
    minute: zhuhai.getUTCMinutes(),
    weekday: zhuhai.getUTCDay()
  };
}

export function formatMonthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getWeekdayOfDate(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getWeekdayLabel(weekdayIndex) {
  return WEEKDAY_LABELS[weekdayIndex] || '';
}

export function shiftMonth(year, month, delta) {
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1
  };
}

export function getAdjacentDate(year, month, day, deltaDays) {
  const date = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    monthKey: formatMonthKey(date.getUTCFullYear(), date.getUTCMonth() + 1)
  };
}

export function buildMonthGrid(year, month) {
  const totalDays = getDaysInMonth(year, month);
  const firstWeekdaySun = getWeekdayOfDate(year, month, 1);
  // Monday=0 .. Sunday=6
  const leadingBlanks = (firstWeekdaySun + 6) % 7;

  const cells = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push({ empty: true });
  }
  for (let day = 1; day <= totalDays; day += 1) {
    cells.push({
      empty: false,
      year,
      month,
      day,
      weekday: getWeekdayOfDate(year, month, day)
    });
  }
  return cells;
}

export function formatHalfDayCount(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

// 严格对齐前厅部 6 格分类统计（DO/AL 各计 0.5 天，AL/NP 的 AL 计 0.5 天）
export function computeMonthStats(daysMap) {
  const counts = {
    scheduled: 0,
    C: 0,
    J1: 0,
    M: 0,
    DO: 0,
    PH: 0,
    AL: 0,
    otherWork: 0
  };

  for (const entry of Object.values(daysMap || {})) {
    if (!entry || !entry.code) continue;
    const code = normalizeShiftCode(entry.code);
    if (!code) continue;
    counts.scheduled += 1;

    if (code === 'C') counts.C += 1;
    else if (code === 'J1') counts.J1 += 1;
    else if (code === 'M' || code === 'N') counts.M += 1;
    else if (code === 'DO') counts.DO += 1;
    else if (code === 'PH') counts.PH += 1;
    else if (code === 'AL') counts.AL += 1;
    else if (code === 'DO/AL') {
      counts.DO += 0.5;
      counts.AL += 0.5;
    } else if (code === 'AL/NP') {
      counts.AL += 0.5;
    } else {
      const bucket = getRosterBucket(code);
      if (bucket && bucket.kind === 'work') {
        counts.otherWork += 1;
      } else {
        counts.DO += 1;
      }
    }
  }

  return counts;
}

// 计算某天所有已录入成员的各班次名单，严格按 C/C1/D/E/F/G/I/J/J1/K/M/N 排序（N 在 M 后）
export function buildDayCoworkerRoster(people, monthKey, day, shiftDefs) {
  const groups = new Map();
  const restNames = [];

  for (const person of people || []) {
    const entry = person?.months?.[monthKey]?.days?.[String(day)];
    const code = entry?.code;
    if (!code) continue;
    const bucket = getRosterBucket(code, shiftDefs);
    if (!bucket) continue;

    if (bucket.kind === 'rest') {
      restNames.push(person.name);
    } else {
      if (!groups.has(bucket.code)) groups.set(bucket.code, []);
      groups.get(bucket.code).push(person.name);
    }
  }

  const workLines = [];
  for (const code of WORK_SHIFT_ORDER) {
    if (groups.has(code)) {
      workLines.push({ code, label: `${code}班`, names: groups.get(code) });
      groups.delete(code);
    }
  }
  for (const [code, names] of groups.entries()) {
    workLines.push({ code, label: `${code}班`, names });
  }

  return {
    workLines,
    restNames,
    hasAny: workLines.length > 0 || restNames.length > 0
  };
}
