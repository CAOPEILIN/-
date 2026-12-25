import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SHIFT_DEFS,
  WORK_SHIFT_ORDER,
  formatShiftTimeRange,
  getShiftDef,
  normalizeShiftCode
} from '../js/shifts.js';
import {
  LEGACY_V1_KEY,
  bulkSetPersonMonthShifts,
  computeNextDueDate,
  createInitialState,
  exportBackupJson,
  loadState,
  parseBackupJson,
  removePerson,
  removeTask,
  saveState,
  setPersonDayMemo,
  setPersonDayShift,
  toggleTaskDone,
  upsertPerson,
  upsertTask
} from '../js/store.js';
import {
  buildDayCoworkerRoster,
  buildMonthGrid,
  computeMonthStats,
  formatHalfDayCount,
  getAdjacentDate,
  getDaysInMonth,
  getZhuhaiDateParts
} from '../js/calendar.js';
import { parseBatchRosterText, parseShiftText } from '../js/importer.js';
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

test('front-desk shift definitions match 9h real hours, 3-stage alarms, and N after M order', () => {
  assert.deepEqual(WORK_SHIFT_ORDER, ['C', 'C1', 'D', 'E', 'F', 'G', 'I', 'J', 'J1', 'K', 'M', 'N']);
  assert.equal(formatShiftTimeRange(getShiftDef('C')), '07:00 → 16:00');
  assert.equal(formatShiftTimeRange(getShiftDef('J1')), '14:30 → 23:30');
  assert.equal(formatShiftTimeRange(getShiftDef('M')), '23:00 → 次日 08:00');
  assert.equal(formatShiftTimeRange(getShiftDef('N')), '00:00 → 09:00');
  assert.deepEqual(
    getShiftDef('M').alarms.map((a) => a.time),
    ['21:20', '21:40', '21:55']
  );
  assert.equal(normalizeShiftCode('DOAL'), 'DO/AL');
  assert.equal(normalizeShiftCode('ALNP'), 'AL/NP');
  assert.equal(normalizeShiftCode('休'), 'DO');
});

test('calendar computes 0.5-day leave counts and C->N ordered day coworker roster', () => {
  const utcDate = new Date('2026-12-24T16:30:00Z');
  const parts = getZhuhaiDateParts(utcDate);
  assert.equal(parts.year, 2026);
  assert.equal(parts.month, 12);
  assert.equal(parts.day, 25);

  assert.equal(getDaysInMonth(2024, 2), 29);
  assert.equal(getDaysInMonth(2026, 12), 31);
  assert.equal(buildMonthGrid(2026, 12)[1].day, 1);
  assert.equal(getAdjacentDate(2026, 12, 31, 1).monthKey, '2027-01');

  const stats = computeMonthStats({
    1: { code: 'C' },
    2: { code: 'J1' },
    3: { code: 'M' },
    4: { code: 'DO' },
    5: { code: 'PH' },
    6: { code: 'AL' },
    7: { code: 'DO/AL' },
    8: { code: 'AL/NP' }
  });
  assert.equal(formatHalfDayCount(stats.DO), '1.5');
  assert.equal(formatHalfDayCount(stats.AL), '2');

  const people = [
    { name: '成员A', months: { '2026-12': { days: { 25: { code: 'M' } } } } },
    { name: '成员B', months: { '2026-12': { days: { 25: { code: 'N' } } } } },
    { name: '成员C', months: { '2026-12': { days: { 25: { code: 'C' } } } } },
    { name: '成员D', months: { '2026-12': { days: { 25: { code: 'DAL' } } } } },
    { name: '成员E', months: { '2026-12': { days: { 25: { code: 'DO/AL' } } } } }
  ];
  const roster = buildDayCoworkerRoster(people, '2026-12', 25, DEFAULT_SHIFT_DEFS);
  assert.deepEqual(roster.workLines.map((l) => l.code), ['C', 'D', 'M', 'N']);
  assert.deepEqual(roster.restNames, ['成员E']);
});

test('store migrates v1, handles recurring tasks, and round-trips full v3 backup', () => {
  const storage = createMockStorage();
  storage.setItem(
    LEGACY_V1_KEY,
    JSON.stringify({
      schemaVersion: 1,
      months: { '2026-12': { days: { 25: { code: 'J1', memo: '带伞' } } } }
    })
  );
  const state = loadState(storage);
  assert.equal(state.schemaVersion, 3);
  assert.equal(state.people[0].months['2026-12'].days['25'].code, 'J1');

  const col = upsertPerson(state, { name: '同事甲', role: 'primary', showAlarms: false });
  bulkSetPersonMonthShifts(state, col.id, '2026-12', { 25: 'C', 26: 'DO' });
  setPersonDayShift(state, col.id, '2026-12', 25, 'M');
  setPersonDayMemo(state, col.id, '2026-12', 25, '临时换夜班');

  // Recurring task test
  const t = upsertTask(state, { title: '核对猫粮猫砂', due: '2026-12-25', repeat: 'week' });
  const toggleRes = toggleTaskDone(state, t.id);
  assert.equal(toggleRes.ok, true);
  assert.equal(toggleRes.nextDue, '2027-01-01');
  assert.equal(state.tasks.length, 2);
  assert.equal(computeNextDueDate('2026-01-31', 'month'), '2026-02-28');

  saveState(state, storage);
  const reloaded = loadState(storage);
  const backup = exportBackupJson(reloaded);
  const parsed = parseBackupJson(backup);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.peopleCount, 2);
  assert.equal(parsed.taskCount, 2);

  assert.equal(removeTask(reloaded, t.id), true);
  assert.equal(removePerson(reloaded, col.id), true);
});

test('single and batch roster importers parse half-day codes and role flags cleanly', () => {
  const single = parseShiftText('C J1 M DO PH AL DO/AL ALNP', 31, DEFAULT_SHIFT_DEFS);
  assert.equal(single.ok, true);
  assert.equal(single.days[7], 'DO/AL');
  assert.equal(single.days[8], 'AL/NP');

  const batch = parseBatchRosterText(
    '本人[闹钟]: C C DO J1 M\n同事甲: DO J1 J1 C C\n同事乙*: D D DAL DO GNP',
    31,
    DEFAULT_SHIFT_DEFS
  );
  assert.equal(batch.ok, true);
  assert.equal(batch.entries.length, 3);
  assert.equal(batch.entries[0].showAlarms, true);
  assert.equal(batch.entries[2].role, 'roster');
});

test('weather adapter computes going-out advice, Zhuhai 4h drying window, and aborts on timeout', async () => {
  const nowMs = Date.parse('2026-12-25T09:00:00+08:00');
  const sample = (temp) => ({
    current: {
      time: '2026-12-25T09:00',
      temperature_2m: temp,
      apparent_temperature: temp - 1,
      relative_humidity_2m: 62,
      wind_gusts_10m: 18,
      weather_code: 1
    },
    daily: {
      time: ['2026-12-25'],
      temperature_2m_min: [15],
      temperature_2m_max: [21],
      precipitation_probability_max: [15],
      sunset: ['2026-12-25T17:45']
    },
    hourly: {
      time: [
        '2026-12-25T09:00',
        '2026-12-25T10:00',
        '2026-12-25T11:00',
        '2026-12-25T12:00',
        '2026-12-25T13:00',
        '2026-12-25T14:00'
      ],
      temperature_2m: [17, 18, 19, 20, 21, 20],
      apparent_temperature: [16, 17, 18, 19, 20, 19],
      relative_humidity_2m: [62, 60, 58, 56, 58, 60],
      precipitation_probability: [10, 5, 5, 10, 10, 15],
      precipitation: [0, 0, 0, 0, 0, 0],
      wind_gusts_10m: [16, 18, 20, 22, 19, 17],
      weather_code: [1, 1, 0, 0, 1, 1]
    }
  });

  const parsed = parseOpenMeteoResponse([sample(17.2), sample(17.6)], nowMs);
  assert.equal(parsed.cities.zhuhai.temp, 17);
  assert.equal(parsed.cities.zhuhai.sunset, '17:45');
  assert.ok(parsed.advice.headline.length > 0);
  assert.ok(parsed.drying);
  assert.match(parsed.drying.rangeText, /^今天 09:00–13:00|今天 10:00–14:00$/);

  const slowFetch = (_url, { signal }) =>
    new Promise((_res, rej) => {
      signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        rej(err);
      });
    });

  const res = await fetchDualCityWeather({ fetchImpl: slowFetch, timeoutMs: 25 });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'timeout');
  assert.equal(shouldRefreshWeather(parsed, nowMs + 60_000, false), false);
  assert.equal(formatWeatherTimestamp(nowMs, nowMs + 60_000, true).stale, true);
});
