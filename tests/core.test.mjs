import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SHIFT_DEFS,
  formatShiftTimeRange,
  getShiftDef,
  normalizeShiftCode
} from '../js/shifts.js';
import {
  bulkSetMonthShifts,
  clearMonth,
  createInitialState,
  exportBackupJson,
  loadState,
  parseBackupJson,
  saveState,
  setDayMemo,
  setDayShift
} from '../js/store.js';
import {
  buildMonthGrid,
  computeMonthStats,
  getAdjacentDate,
  getDaysInMonth,
  getZhuhaiDateParts,
  shiftMonth
} from '../js/calendar.js';
import { parseShiftText } from '../js/importer.js';
import {
  fetchDualCityWeather,
  formatWeatherTimestamp,
  parseOpenMeteoResponse,
  shouldRefreshWeather
} from '../js/weather.js';

function createMockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('shift definitions keep N night shift after M and format overnight ranges', () => {
  const codes = DEFAULT_SHIFT_DEFS.map((d) => d.code);
  assert.deepEqual(codes, [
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
    'N',
    '休',
    '假'
  ]);
  assert.equal(normalizeShiftCode('c1'), 'C1');
  assert.equal(normalizeShiftCode('off'), '休');
  assert.equal(formatShiftTimeRange(getShiftDef('N')), '23:00 – 次日 07:30');
  assert.equal(formatShiftTimeRange(getShiftDef('C')), '07:00 – 15:30');
  assert.equal(formatShiftTimeRange(getShiftDef('休')), '全天休息');
});

test('calendar handles UTC+8 midnight, leap years, Monday-first grid, and cross-year tomorrow', () => {
  // 2026-12-24 16:30 UTC == 2026-12-25 00:30 in Zhuhai/Macao (UTC+8)
  const utcDate = new Date('2026-12-24T16:30:00Z');
  const parts = getZhuhaiDateParts(utcDate);
  assert.equal(parts.year, 2026);
  assert.equal(parts.month, 12);
  assert.equal(parts.day, 25);
  assert.equal(parts.hour, 0);

  assert.equal(getDaysInMonth(2024, 2), 29);
  assert.equal(getDaysInMonth(2026, 2), 28);
  assert.equal(getDaysInMonth(2026, 12), 31);

  // 2026-12-01 is Tuesday -> 1 leading blank (Monday)
  const decGrid = buildMonthGrid(2026, 12);
  assert.equal(decGrid[0].empty, true);
  assert.equal(decGrid[1].day, 1);
  assert.equal(decGrid[decGrid.length - 1].day, 31);

  const nextDay = getAdjacentDate(2026, 12, 31, 1);
  assert.deepEqual(nextDay, { year: 2027, month: 1, day: 1, monthKey: '2027-01' });

  const nextMonth = shiftMonth(2026, 12, 1);
  assert.deepEqual(nextMonth, { year: 2027, month: 1 });
});

test('store tracks shift swaps, keeps memos when clearing shift, and restores JSON backup cleanly', () => {
  const storage = createMockStorage();
  let state = createInitialState();

  bulkSetMonthShifts(state, '2026-12', { 25: 'D', 26: 'N', 27: '休' });
  setDayShift(state, '2026-12', 25, '休'); // swap D -> 休
  setDayMemo(state, '2026-12', 25, '和同事换班，买猫砂');
  saveState(state, storage);

  const loaded = loadState(storage);
  assert.equal(loaded.months['2026-12'].days['25'].code, '休');
  assert.equal(loaded.months['2026-12'].days['25'].originalCode, 'D');
  assert.equal(loaded.months['2026-12'].days['25'].memo, '和同事换班，买猫砂');

  // Swapping back to original clears originalCode
  setDayShift(loaded, '2026-12', 25, 'D');
  assert.equal(loaded.months['2026-12'].days['25'].originalCode, '');

  // Clearing shift preserves memo
  setDayShift(loaded, '2026-12', 25, '');
  assert.equal(loaded.months['2026-12'].days['25'].code, '');
  assert.equal(loaded.months['2026-12'].days['25'].memo, '和同事换班，买猫砂');

  const stats = computeMonthStats(loaded.months['2026-12'].days, loaded.shiftDefs);
  assert.deepEqual(stats, { scheduled: 2, work: 1, night: 1, off: 1, leave: 0 });

  // Backup round-trip
  const backup = exportBackupJson(loaded);
  const parsed = parseBackupJson(backup);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.monthCount, 1);
  assert.equal(parsed.state.months['2026-12'].days['26'].code, 'N');

  assert.equal(parseBackupJson('{bad json').ok, false);
  clearMonth(loaded, '2026-12');
  assert.equal(loaded.months['2026-12'], undefined);
});

test('text importer parses sequential, keyed, and JSON rosters while flagging unknown tokens', () => {
  const seq = parseShiftText('c, c1, D, off, N, XYZ', 31, DEFAULT_SHIFT_DEFS);
  assert.equal(seq.ok, true);
  assert.deepEqual(seq.days, { 1: 'C', 2: 'C1', 3: 'D', 4: '休', 5: 'N' });
  assert.deepEqual(seq.unknownTokens, ['第6日:XYZ']);

  const keyed = parseShiftText('1:C 15:休 31:N', 31, DEFAULT_SHIFT_DEFS);
  assert.equal(keyed.ok, true);
  assert.deepEqual(keyed.days, { 1: 'C', 15: '休', 31: 'N' });

  const jsonArr = parseShiftText('["C","D","N"]', 31, DEFAULT_SHIFT_DEFS);
  assert.equal(jsonArr.ok, true);
  assert.deepEqual(jsonArr.days, { 1: 'C', 2: 'D', 3: 'N' });
});

test('weather adapter parses dual-city Open-Meteo response and aborts cleanly on timeout', async () => {
  const sampleCity = (temp, min, max) => ({
    current: {
      time: '2026-12-25T08:00',
      temperature_2m: temp,
      apparent_temperature: temp - 1,
      relative_humidity_2m: 68,
      weather_code: 2
    },
    daily: {
      temperature_2m_min: [min],
      temperature_2m_max: [max],
      precipitation_probability_max: [20]
    },
    hourly: {
      time: [
        '2026-12-25T08:00',
        '2026-12-25T09:00',
        '2026-12-25T10:00',
        '2026-12-25T11:00',
        '2026-12-25T12:00',
        '2026-12-25T13:00',
        '2026-12-25T14:00',
        '2026-12-25T15:00',
        '2026-12-25T16:00',
        '2026-12-25T17:00',
        '2026-12-25T18:00'
      ],
      temperature_2m: [17, 18, 19, 20, 21, 21, 22, 21, 20, 19, 18],
      precipitation_probability: [10, 10, 15, 20, 20, 15, 10, 10, 5, 5, 5],
      weather_code: [2, 2, 1, 1, 0, 0, 1, 2, 2, 2, 2]
    }
  });

  const parsed = parseOpenMeteoResponse([sampleCity(18.4, 15.2, 21.6), sampleCity(19.1, 16.0, 22.1)], 1798185600000);
  assert.equal(parsed.cities.zhuhai.temp, 18);
  assert.equal(parsed.cities.macao.temp, 19);
  assert.equal(parsed.cities.zhuhai.text, '多云');
  assert.equal(parsed.cities.zhuhai.hourly.length, 6);

  // Timeout abort test
  const slowFetch = (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  const timeoutRes = await fetchDualCityWeather({ fetchImpl: slowFetch, timeoutMs: 30 });
  assert.equal(timeoutRes.ok, false);
  assert.equal(timeoutRes.reason, 'timeout');

  // Refresh throttling & staleness label
  assert.equal(shouldRefreshWeather(parsed, 1798185600000 + 5 * 60 * 1000, false), false);
  assert.equal(shouldRefreshWeather(parsed, 1798185600000 + 16 * 60 * 1000, false), true);
  const offlineTs = formatWeatherTimestamp(1798185600000, 1798185600000 + 60_000, true);
  assert.equal(offlineTs.stale, true);
  assert.match(offlineTs.label, /^缓存 \d{2}:\d{2}$/);
});
