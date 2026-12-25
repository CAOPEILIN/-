import { getShiftDef } from './shifts.js';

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
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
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

export function computeMonthStats(daysMap, shiftDefs) {
  let scheduled = 0;
  let work = 0;
  let night = 0;
  let off = 0;
  let leave = 0;

  for (const entry of Object.values(daysMap || {})) {
    if (!entry || !entry.code) continue;
    scheduled += 1;
    const def = getShiftDef(entry.code, shiftDefs);
    if (!def || def.type === 'day') {
      work += 1;
    } else if (def.type === 'night') {
      work += 1;
      night += 1;
    } else if (def.type === 'off') {
      off += 1;
    } else if (def.type === 'leave') {
      leave += 1;
    }
  }

  return { scheduled, work, night, off, leave };
}
