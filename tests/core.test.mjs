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
  createInitialState,
  exportBackupJson,
  loadState,
  parseBackupJson,
  removePerson,
  saveState,
  setPersonDayMemo,
  setPersonDayShift,
  upsertPerson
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
  assert.equal(stats.C, 1);
  assert.equal(stats.J1, 1);
  assert.equal(stats.M, 1);
  assert.equal(formatHalfDayCount(stats.DO), '1.5');
  assert.equal(stats.PH, 1);
  assert.equal(formatHalfDayCount(stats.AL), '2');

  const people = [
    { name: '成员A', months: { '2026-12': { days: { 25: { code: 'M' } } } } },
    { name: '成员B', months: { '2026-12': { days: { 25: { code: 'N' } } } } },
    { name: '成员C', months: { '2026-12': { days: { 25: { code: 'C' } } } } },
    { name: '成员D', months: { '2026-12': { days: { 25: { code: 'DAL' } } } } },
    { name: '成员E', months: { '2026-12': { days: { 25: { code: 'DO/AL' } } } } }
  ];
  const roster = buildDayCoworkerRoster(people, '2026-12', 25, DEFAULT_SHIFT_DEFS);
  assert.deepEqual(
    roster.workLines.map((l) => l.code),
    ['C', 'D', 'M', 'N']
  );
  assert.deepEqual(roster.restNames, ['成员E']);
});

test('multi-person store migrates v1, tracks swaps/memos, and round-trips backup JSON', () => {
  const storage = createMockStorage();
  storage.setItem(
    LEGACY_V1_KEY,
    JSON.stringify({
      schemaVersion: 1,
      months: { '2026-12': { days: { 25: { code: 'J1', memo: '带伞' } } } }
    })
  );
  const migrated = loadState(storage);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.people[0].months['2026-12'].days['25'].code, 'J1');

  const col = upsertPerson(migrated, { name: '同事甲', role: 'primary', showAlarms: false });
  bulkSetPersonMonthShifts(migrated, col.id, '2026-12', { 25: 'C', 26: 'DO' });
  setPersonDayShift(migrated, col.id, '2026-12', 25, 'M');
  setPersonDayMemo(migrated, col.id, '2026-12', 25, '临时换夜班');
  saveState(migrated, storage);

  const reloaded = loadState(storage);
  const loadedCol = reloaded.people.find((p) => p.name === '同事甲');
  assert.equal(loadedCol.months['2026-12'].days['25'].code, 'M');
  assert.equal(loadedCol.months['2026-12'].days['25'].originalCode, 'C');
  assert.equal(loadedCol.months['2026-12'].days['25'].memo, '临时换夜班');

  const backup = exportBackupJson(reloaded);
  const parsed = parseBackupJson(backup);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.peopleCount, 2);

  assert.equal(removePerson(reloaded, loadedCol.id), true);
  assert.equal(reloaded.people.length, 1);
});

test('single and batch roster importers parse half-day codes and role flags cleanly', () => {
  const single = parseShiftText('C J1 M DO PH AL DO/AL ALNP', 31, DEFAULT_SHIFT_DEFS);
  assert.equal(single.ok, true);
  assert.deepEqual(single.days, {
    1: 'C',
    2: 'J1',
    3: 'M',
    4: 'DO',
    5: 'PH',
    6: 'AL',
    7: 'DO/AL',
    8: 'AL/NP'
  });

  const batch = parseBatchRosterText(
    '本人[闹钟]: C C DO J1 M\n同事甲: DO J1 J1 C C\n同事乙*: D D DAL DO GNP',
    31,
    DEFAULT_SHIFT_DEFS
  );
  assert.equal(batch.ok, true);
  assert.equal(batch.entries.length, 3);
  assert.equal(batch.entries[0].showAlarms, true);
  assert.equal(batch.entries[1].role, 'primary');
  assert.equal(batch.entries[1].showAlarms, false);
  assert.equal(batch.entries[2].role, 'roster');
});

test('weather adapter parses dual-city payload and aborts cleanly on timeout', async () => {
  const sample = (temp) => ({
    current: {
      time: '2026-12-25T15:00',
      temperature_2m: temp,
      apparent_temperature: temp - 2,
      relative_humidity_2m: 65,
      weather_code: 3
    },
    daily: {
      temperature_2m_min: [13],
      temperature_2m_max: [18],
      precipitation_probability_max: [60]
    },
    hourly: {
      time: [
        '2026-12-25T15:00',
        '2026-12-25T17:00',
        '2026-12-25T19:00',
        '2026-12-25T21:00',
        '2026-12-25T23:00',
        '2026-12-26T01:00'
      ],
      temperature_2m: [15, 14, 13, 14, 13, 12],
      precipitation_probability: [10, 5, 10, 5, 0, 0],
      weather_code: [3, 3, 2, 2, 2, 2]
    }
  });

  const parsed = parseOpenMeteoResponse([sample(14.2), sample(14.6)], 1798185600000);
  assert.equal(parsed.cities.zhuhai.temp, 14);
  assert.equal(parsed.cities.macao.temp, 15);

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
  assert.equal(shouldRefreshWeather(parsed, 1798185600000 + 60_000, false), false);
  assert.equal(formatWeatherTimestamp(1798185600000, 1798185600000 + 60_000, true).stale, true);
});
