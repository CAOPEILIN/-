import {
  cloneDefaultShiftDefs,
  formatShiftTimeRange,
  getShiftChipText,
  getShiftDef,
  getShiftToneClass
} from './shifts.js';
import {
  bulkSetPersonMonthShifts,
  clearPersonMonth,
  exportBackupJson,
  getActivePerson,
  getPersonById,
  getPersonMonthDays,
  getPrimaryPeople,
  loadState,
  parseBackupJson,
  removePerson,
  saveState,
  setPersonDayMemo,
  setPersonDayShift,
  upsertPerson
} from './store.js';
import {
  buildDayCoworkerRoster,
  buildMonthGrid,
  computeMonthStats,
  formatHalfDayCount,
  formatMonthKey,
  getAdjacentDate,
  getDaysInMonth,
  getWeekdayLabel,
  getWeekdayOfDate,
  getZhuhaiDateParts,
  shiftMonth
} from './calendar.js';
import {
  fetchDualCityWeather,
  formatWeatherTimestamp,
  shouldRefreshWeather
} from './weather.js';
import {
  createImageStageController,
  parseBatchRosterText,
  parseShiftText
} from './importer.js';

const MAIN_KEYPAD_CODES = ['C', 'J1', 'M', 'DO', 'PH', 'AL', 'DO/AL', 'AL/NP'];
const MORE_KEYPAD_CODES = ['C1', 'D', 'E', 'F', 'G', 'I', 'J', 'K', 'N'];

const els = {
  monthTitle: document.getElementById('monthTitle'),
  prevMonthBtn: document.getElementById('prevMonthBtn'),
  nextMonthBtn: document.getElementById('nextMonthBtn'),
  backTodayBtn: document.getElementById('backTodayBtn'),
  openImportBtn: document.getElementById('openImportBtn'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  personList: document.getElementById('personList'),
  quickAddPersonBtn: document.getElementById('quickAddPersonBtn'),
  weatherToggleBtn: document.getElementById('weatherToggleBtn'),
  zhuhaiWeatherLine: document.getElementById('zhuhaiWeatherLine'),
  macaoWeatherLine: document.getElementById('macaoWeatherLine'),
  weatherRefreshBtn: document.getElementById('weatherRefreshBtn'),
  weatherStatusText: document.getElementById('weatherStatusText'),
  weatherDetail: document.getElementById('weatherDetail'),
  weatherDetailBody: document.getElementById('weatherDetailBody'),
  todayCard: document.getElementById('todayCard'),
  todayDateText: document.getElementById('todayDateText'),
  todayWeekdayText: document.getElementById('todayWeekdayText'),
  todayShiftChip: document.getElementById('todayShiftChip'),
  todayTimeText: document.getElementById('todayTimeText'),
  todayAlarms: document.getElementById('todayAlarms'),
  todayMemoLine: document.getElementById('todayMemoLine'),
  tomorrowCard: document.getElementById('tomorrowCard'),
  tomorrowDateText: document.getElementById('tomorrowDateText'),
  tomorrowWeekdayText: document.getElementById('tomorrowWeekdayText'),
  tomorrowShiftChip: document.getElementById('tomorrowShiftChip'),
  tomorrowTimeText: document.getElementById('tomorrowTimeText'),
  tomorrowAlarms: document.getElementById('tomorrowAlarms'),
  tomorrowMemoLine: document.getElementById('tomorrowMemoLine'),
  calendarGrid: document.getElementById('calendarGrid'),
  statC: document.getElementById('statC'),
  statJ1: document.getElementById('statJ1'),
  statM: document.getElementById('statM'),
  statDO: document.getElementById('statDO'),
  statPH: document.getElementById('statPH'),
  statAL: document.getElementById('statAL'),
  rosterDateTitle: document.getElementById('rosterDateTitle'),
  rosterEditDayBtn: document.getElementById('rosterEditDayBtn'),
  rosterLines: document.getElementById('rosterLines'),
  daySheetBackdrop: document.getElementById('daySheetBackdrop'),
  sheetDateTitle: document.getElementById('sheetDateTitle'),
  sheetShiftMeta: document.getElementById('sheetShiftMeta'),
  closeDaySheetBtn: document.getElementById('closeDaySheetBtn'),
  dayShiftKeypadMain: document.getElementById('dayShiftKeypadMain'),
  dayShiftKeypadMore: document.getElementById('dayShiftKeypadMore'),
  dayMemoInput: document.getElementById('dayMemoInput'),
  clearMemoBtn: document.getElementById('clearMemoBtn'),
  clearDayShiftBtn: document.getElementById('clearDayShiftBtn'),
  sheetOriginalHint: document.getElementById('sheetOriginalHint'),
  importModal: document.getElementById('importModal'),
  closeImportBtn: document.getElementById('closeImportBtn'),
  tabImageBtn: document.getElementById('tabImageBtn'),
  tabTextBtn: document.getElementById('tabTextBtn'),
  tabBatchBtn: document.getElementById('tabBatchBtn'),
  importMonthBadge: document.getElementById('importMonthBadge'),
  imageImporterTab: document.getElementById('imageImporterTab'),
  textImporterTab: document.getElementById('textImporterTab'),
  batchImporterTab: document.getElementById('batchImporterTab'),
  imageStageWrap: document.getElementById('imageStageWrap'),
  imageStageEmpty: document.getElementById('imageStageEmpty'),
  pickImageBtn: document.getElementById('pickImageBtn'),
  replaceImageBtn: document.getElementById('replaceImageBtn'),
  rosterFileInput: document.getElementById('rosterFileInput'),
  imageCanvas: document.getElementById('imageCanvas'),
  rosterPreviewImg: document.getElementById('rosterPreviewImg'),
  imageGuideLine: document.getElementById('imageGuideLine'),
  imagePrivacyBadge: document.getElementById('imagePrivacyBadge'),
  imageControls: document.getElementById('imageControls'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  zoomResetBtn: document.getElementById('zoomResetBtn'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  rapidPersonSelect: document.getElementById('rapidPersonSelect'),
  rapidCurrentDay: document.getElementById('rapidCurrentDay'),
  rapidProgressText: document.getElementById('rapidProgressText'),
  rapidDayStrip: document.getElementById('rapidDayStrip'),
  rapidShiftKeypadMain: document.getElementById('rapidShiftKeypadMain'),
  rapidShiftKeypadMore: document.getElementById('rapidShiftKeypadMore'),
  rapidPrevBtn: document.getElementById('rapidPrevBtn'),
  rapidSkipBtn: document.getElementById('rapidSkipBtn'),
  rapidClearBtn: document.getElementById('rapidClearBtn'),
  rapidDoneBtn: document.getElementById('rapidDoneBtn'),
  textPersonSelect: document.getElementById('textPersonSelect'),
  textImportInput: document.getElementById('textImportInput'),
  textImportPreview: document.getElementById('textImportPreview'),
  parseTextBtn: document.getElementById('parseTextBtn'),
  applyTextImportBtn: document.getElementById('applyTextImportBtn'),
  batchImportInput: document.getElementById('batchImportInput'),
  batchImportPreview: document.getElementById('batchImportPreview'),
  parseBatchBtn: document.getElementById('parseBatchBtn'),
  applyBatchImportBtn: document.getElementById('applyBatchImportBtn'),
  settingsBackdrop: document.getElementById('settingsBackdrop'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  themeMineralBtn: document.getElementById('themeMineralBtn'),
  themeInkBtn: document.getElementById('themeInkBtn'),
  peopleManageList: document.getElementById('peopleManageList'),
  newPersonNameInput: document.getElementById('newPersonNameInput'),
  newPersonRoleSelect: document.getElementById('newPersonRoleSelect'),
  addPersonBtn: document.getElementById('addPersonBtn'),
  shiftDefList: document.getElementById('shiftDefList'),
  resetShiftDefsBtn: document.getElementById('resetShiftDefsBtn'),
  saveShiftDefsBtn: document.getElementById('saveShiftDefsBtn'),
  copyBackupBtn: document.getElementById('copyBackupBtn'),
  downloadBackupBtn: document.getElementById('downloadBackupBtn'),
  restoreBackupInput: document.getElementById('restoreBackupInput'),
  restoreBackupBtn: document.getElementById('restoreBackupBtn'),
  clearCurrentMonthBtn: document.getElementById('clearCurrentMonthBtn'),
  settingsWeatherInfo: document.getElementById('settingsWeatherInfo'),
  forceUpdateAppBtn: document.getElementById('forceUpdateAppBtn'),
  toast: document.getElementById('toast')
};

let appState = loadState();
const todayParts = getZhuhaiDateParts();
let viewYear = todayParts.year;
let viewMonth = todayParts.month;
let selectedDay = todayParts.day;
let editingDate = null; // { year, month, day }
let rapidPersonId = appState.activePersonId;
let rapidDay = 1;
let pendingParsedTextDays = null;
let pendingBatchEntries = null;
let weatherLoading = false;
let weatherFallbackOffline = false;
let currentImageUrl = null;
let toastTimer = null;

const stageController = createImageStageController(
  els.imageStageWrap,
  els.rosterPreviewImg
);

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, 2200);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function applyCalendarTheme() {
  document.documentElement.dataset.calendarTheme = appState.calendarTheme || 'mineral';
  els.themeMineralBtn.classList.toggle('is-active', appState.calendarTheme !== 'ink');
  els.themeInkBtn.classList.toggle('is-active', appState.calendarTheme === 'ink');
}

function renderAll() {
  applyCalendarTheme();
  renderHeader();
  renderPersonSwitcher();
  renderTodayTomorrow();
  renderCalendar();
  renderDayRoster();
  renderWeather();
}

function renderHeader() {
  els.monthTitle.textContent = `${viewYear}年${viewMonth}月`;
  const now = getZhuhaiDateParts();
  els.backTodayBtn.hidden = viewYear === now.year && viewMonth === now.month;
}

function renderPersonSwitcher() {
  const primaries = getPrimaryPeople(appState);
  const frag = document.createDocumentFragment();
  for (const person of primaries) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'person-pill';
    if (person.id === appState.activePersonId) btn.classList.add('is-active');
    btn.textContent = person.name;
    btn.addEventListener('click', () => {
      if (appState.activePersonId !== person.id) {
        appState.activePersonId = person.id;
        appState = saveState(appState);
        renderAll();
      }
    });
    frag.appendChild(btn);
  }
  els.personList.replaceChildren(frag);
}

function renderAlarmPills(containerEl, def, person) {
  if (!person?.showAlarms || !def || !def.alarms || def.alarms.length === 0) {
    containerEl.hidden = true;
    containerEl.innerHTML = '';
    return;
  }
  containerEl.hidden = false;
  containerEl.innerHTML = def.alarms
    .map(
      (a) =>
        `<span class="alarm-pill">${escapeHtml(a.label)}<b>${escapeHtml(a.time)}</b></span>`
    )
    .join('');
}

function renderTodayTomorrow() {
  const activePerson = getActivePerson(appState);
  const now = getZhuhaiDateParts();
  const todayMonthKey = formatMonthKey(now.year, now.month);
  const todayEntry = getPersonMonthDays(appState, activePerson.id, todayMonthKey)[String(now.day)];
  const todayCode = todayEntry?.code || '';
  const todayDef = getShiftDef(todayCode, appState.shiftDefs);

  els.todayDateText.textContent = `${now.month}月${now.day}日`;
  els.todayWeekdayText.textContent = getWeekdayLabel(now.weekday);
  els.todayShiftChip.textContent = getShiftChipText(todayCode, appState.shiftDefs);
  els.todayShiftChip.className = `shift-chip ${getShiftToneClass(todayCode, appState.shiftDefs)}`;
  els.todayTimeText.textContent = todayDef
    ? formatShiftTimeRange(todayDef)
    : `暂无 ${activePerson.name} 的今日排班`;
  renderAlarmPills(els.todayAlarms, todayDef, activePerson);
  if (todayEntry?.memo) {
    els.todayMemoLine.textContent = todayEntry.memo;
    els.todayMemoLine.hidden = false;
  } else {
    els.todayMemoLine.hidden = true;
  }

  const tomorrow = getAdjacentDate(now.year, now.month, now.day, 1);
  const tmWeekday = getWeekdayOfDate(tomorrow.year, tomorrow.month, tomorrow.day);
  const tmEntry = getPersonMonthDays(appState, activePerson.id, tomorrow.monthKey)[
    String(tomorrow.day)
  ];
  const tmCode = tmEntry?.code || '';
  const tmDef = getShiftDef(tmCode, appState.shiftDefs);

  els.tomorrowDateText.textContent = `${tomorrow.month}月${tomorrow.day}日`;
  els.tomorrowWeekdayText.textContent = getWeekdayLabel(tmWeekday);
  els.tomorrowShiftChip.textContent = getShiftChipText(tmCode, appState.shiftDefs);
  els.tomorrowShiftChip.className = `shift-chip ${getShiftToneClass(tmCode, appState.shiftDefs)}`;
  els.tomorrowTimeText.textContent = tmDef ? formatShiftTimeRange(tmDef) : '暂未排班';
  renderAlarmPills(els.tomorrowAlarms, tmDef, activePerson);
  if (tmEntry?.memo) {
    els.tomorrowMemoLine.textContent = tmEntry.memo;
    els.tomorrowMemoLine.hidden = false;
  } else {
    els.tomorrowMemoLine.hidden = true;
  }
}

function renderCalendar() {
  const activePerson = getActivePerson(appState);
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const daysMap = getPersonMonthDays(appState, activePerson.id, monthKey);
  const totalDays = getDaysInMonth(viewYear, viewMonth);
  selectedDay = Math.max(1, Math.min(totalDays, selectedDay));

  const cells = buildMonthGrid(viewYear, viewMonth);
  const now = getZhuhaiDateParts();

  const fragment = document.createDocumentFragment();
  for (const cell of cells) {
    if (cell.empty) {
      const blank = document.createElement('div');
      blank.className = 'day-cell day-cell--empty';
      fragment.appendChild(blank);
      continue;
    }

    const entry = daysMap[String(cell.day)];
    const code = entry?.code || '';
    const toneClass = getShiftToneClass(code, appState.shiftDefs);
    const isToday =
      cell.year === now.year && cell.month === now.month && cell.day === now.day;
    const isSelected = cell.day === selectedDay;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `day-cell tabular ${toneClass}`;
    if (isToday) btn.classList.add('day-cell--today');
    if (isSelected) btn.classList.add('day-cell--selected');
    btn.dataset.day = String(cell.day);
    btn.setAttribute(
      'aria-label',
      `${cell.month}月${cell.day}日 ${code || '未排班'}${entry?.memo ? ' 有备忘' : ''}`
    );

    const numSpan = document.createElement('span');
    numSpan.className = 'day-num';
    numSpan.textContent = String(cell.day);
    btn.appendChild(numSpan);

    const shiftSpan = document.createElement('span');
    shiftSpan.className = 'day-shift';
    shiftSpan.textContent = code || '·';
    btn.appendChild(shiftSpan);

    if (entry?.memo) {
      const dot = document.createElement('span');
      dot.className = 'day-memo-dot';
      dot.title = entry.memo;
      btn.appendChild(dot);
    }

    if (entry?.originalCode && entry.originalCode !== code) {
      const changed = document.createElement('span');
      changed.className = 'day-changed-mark';
      changed.title = `原班次：${entry.originalCode}`;
      btn.appendChild(changed);
    }

    btn.addEventListener('click', () => {
      if (selectedDay === cell.day) {
        openDaySheet(viewYear, viewMonth, cell.day);
      } else {
        selectedDay = cell.day;
        renderCalendar();
        renderDayRoster();
      }
    });
    fragment.appendChild(btn);
  }

  els.calendarGrid.replaceChildren(fragment);

  const stats = computeMonthStats(daysMap);
  els.statC.textContent = formatHalfDayCount(stats.C);
  els.statJ1.textContent = formatHalfDayCount(stats.J1);
  els.statM.textContent = formatHalfDayCount(stats.M);
  els.statDO.textContent = formatHalfDayCount(stats.DO);
  els.statPH.textContent = formatHalfDayCount(stats.PH);
  els.statAL.textContent = formatHalfDayCount(stats.AL);
}

function renderDayRoster() {
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const weekday = getWeekdayLabel(getWeekdayOfDate(viewYear, viewMonth, selectedDay));
  els.rosterDateTitle.textContent = `${viewMonth}月${selectedDay}日 ${weekday} · 当天名单`;

  const roster = buildDayCoworkerRoster(appState.people, monthKey, selectedDay, appState.shiftDefs);
  if (!roster.hasAny) {
    els.rosterLines.innerHTML =
      '<p class="roster-empty">这一天还没有已录入的排班名单。点右上角「录入 → 批量同事」可一次性导入同班同事。</p>';
    return;
  }

  const linesHtml = roster.workLines
    .map(
      (line) => `
    <div class="roster-line">
      <span class="roster-code ${getShiftToneClass(line.code, appState.shiftDefs)}">${escapeHtml(
        line.label
      )}</span>
      <span class="roster-names">${escapeHtml(line.names.join('、'))}</span>
    </div>`
    )
    .join('');

  const restHtml = roster.restNames.length
    ? `<div class="roster-line">
        <span class="roster-code tone--rest">休息</span>
        <span class="roster-names">${escapeHtml(roster.restNames.join('、'))}</span>
      </div>`
    : '';

  els.rosterLines.innerHTML = linesHtml + restHtml;
}

/* Weather */
function renderCityWeatherLine(el, cityName, cityData) {
  if (!cityData) {
    el.innerHTML = `<span class="weather-city-name">${cityName}</span><span class="weather-temp">--°</span><span class="weather-desc">${
      weatherLoading ? '更新中' : '暂未获取'
    }</span>`;
    return;
  }
  const rangeText =
    cityData.min !== null && cityData.max !== null
      ? `${cityData.min}~${cityData.max}°`
      : '';
  const highRain = cityData.rainProb >= 40 ? ' weather-rain--high' : '';
  el.innerHTML = [
    `<span class="weather-city-name">${escapeHtml(cityName)}</span>`,
    `<span class="weather-temp">${cityData.temp}°</span>`,
    `<span class="weather-desc">${escapeHtml(cityData.text)}</span>`,
    rangeText ? `<span class="weather-range">${rangeText}</span>` : '',
    `<span class="weather-rain${highRain}">降水${cityData.rainProb}%</span>`
  ].join('');
}

function renderWeather() {
  const cache = appState.weatherCache;
  renderCityWeatherLine(els.zhuhaiWeatherLine, '珠海', cache?.cities?.zhuhai);
  renderCityWeatherLine(els.macaoWeatherLine, '澳门', cache?.cities?.macao);

  const ts = formatWeatherTimestamp(cache?.fetchedAt, Date.now(), weatherFallbackOffline);
  els.weatherStatusText.textContent = weatherLoading ? '更新中' : ts.label;
  els.weatherRefreshBtn.classList.toggle('is-loading', weatherLoading);
  els.weatherRefreshBtn.classList.toggle('is-stale', !weatherLoading && ts.stale);

  if (cache?.cities) {
    const detailHtml = ['zhuhai', 'macao']
      .map((key) => {
        const c = cache.cities[key];
        if (!c) return '';
        const hourlyHtml = (c.hourly || [])
          .map(
            (h) => `
          <div class="hourly-item tabular">
            <span class="hourly-time">${escapeHtml(h.time)}</span>
            <span class="hourly-temp">${h.temp}°</span>
            <span class="hourly-rain${h.rainProb >= 40 ? ' hourly-rain--high' : ''}">${h.rainProb}%雨</span>
          </div>`
          )
          .join('');
        return `
        <div class="weather-detail-city">
          <div class="weather-detail-head tabular">
            <strong>${escapeHtml(c.name)} · 未来 12 小时</strong>
            <span>体感 ${c.apparent}° · 湿度 ${c.humidity}%</span>
          </div>
          <div class="hourly-strip">${hourlyHtml}</div>
        </div>`;
      })
      .join('');
    els.weatherDetailBody.innerHTML = detailHtml;
  } else {
    els.weatherDetailBody.innerHTML =
      '<p class="small-note">暂无逐小时预报缓存，网络恢复后点右上角即可刷新。</p>';
  }

  if (cache?.fetchedAt) {
    const info = formatWeatherTimestamp(cache.fetchedAt, Date.now(), weatherFallbackOffline);
    els.settingsWeatherInfo.textContent = `天气缓存状态：${info.label}（来源：Open-Meteo）`;
  } else {
    els.settingsWeatherInfo.textContent = '天气缓存状态：尚无缓存';
  }
}

async function refreshWeather({ force = false, silent = true } = {}) {
  if (weatherLoading) return;
  if (!shouldRefreshWeather(appState.weatherCache, Date.now(), force)) {
    renderWeather();
    return;
  }
  weatherLoading = true;
  renderWeather();
  const res = await fetchDualCityWeather();
  weatherLoading = false;

  if (res.ok && res.data) {
    weatherFallbackOffline = false;
    appState.weatherCache = res.data;
    appState = saveState(appState);
    renderWeather();
    if (!silent) showToast('珠澳天气已更新');
  } else {
    weatherFallbackOffline = true;
    renderWeather();
    if (!silent) {
      showToast(
        appState.weatherCache
          ? '天气刷新超时，已保留本地缓存'
          : '暂未连上天气接口，不影响班次使用'
      );
    }
  }
}

/* Reusable Shift Keypad Builder */
function renderShiftKeypadPair(mainEl, moreEl, activeCode, onSelect) {
  const buildBtn = (code) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `shift-key ${getShiftToneClass(code, appState.shiftDefs)}`;
    if (code === activeCode) btn.classList.add('is-active');
    btn.textContent = code;
    btn.addEventListener('click', () => onSelect(code));
    return btn;
  };

  const mainFrag = document.createDocumentFragment();
  MAIN_KEYPAD_CODES.forEach((c) => mainFrag.appendChild(buildBtn(c)));
  mainEl.replaceChildren(mainFrag);

  const moreFrag = document.createDocumentFragment();
  MORE_KEYPAD_CODES.forEach((c) => moreFrag.appendChild(buildBtn(c)));
  moreEl.replaceChildren(moreFrag);
}

/* Single Day Bottom Sheet */
function openDaySheet(year, month, day) {
  editingDate = { year, month, day };
  renderDaySheet();
  els.daySheetBackdrop.classList.add('is-open');
  els.daySheetBackdrop.setAttribute('aria-hidden', 'false');
}

function closeDaySheet() {
  editingDate = null;
  els.daySheetBackdrop.classList.remove('is-open');
  els.daySheetBackdrop.setAttribute('aria-hidden', 'true');
}

function renderDaySheet() {
  if (!editingDate) return;
  const activePerson = getActivePerson(appState);
  const { year, month, day } = editingDate;
  const monthKey = formatMonthKey(year, month);
  const entry = getPersonMonthDays(appState, activePerson.id, monthKey)[String(day)];
  const currentCode = entry?.code || '';
  const currentDef = getShiftDef(currentCode, appState.shiftDefs);

  const weekday = getWeekdayLabel(getWeekdayOfDate(year, month, day));
  els.sheetDateTitle.textContent = `${activePerson.name} · ${month}月${day}日 ${weekday}`;
  els.sheetShiftMeta.textContent = currentDef
    ? `${getShiftChipText(currentCode, appState.shiftDefs)} · ${formatShiftTimeRange(currentDef)}`
    : '未排班';

  els.dayMemoInput.value = entry?.memo || '';
  els.sheetOriginalHint.textContent =
    entry?.originalCode && entry.originalCode !== currentCode
      ? `已调班（原：${entry.originalCode} → 现：${currentCode || '清空'}）`
      : '';

  renderShiftKeypadPair(
    els.dayShiftKeypadMain,
    els.dayShiftKeypadMore,
    currentCode,
    (code) => {
      setPersonDayShift(appState, activePerson.id, monthKey, day, code);
      appState = saveState(appState);
      renderDaySheet();
      renderAll();
    }
  );
}

/* Importer Modal */
function populateImportPersonSelects() {
  const optionsHtml = appState.people
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}${
          p.role === 'roster' ? '（仅名单）' : ''
        }</option>`
    )
    .join('');
  els.rapidPersonSelect.innerHTML = optionsHtml;
  els.textPersonSelect.innerHTML = optionsHtml;
  const targetId = getPersonById(appState, rapidPersonId).id;
  rapidPersonId = targetId;
  els.rapidPersonSelect.value = targetId;
  els.textPersonSelect.value = appState.activePersonId;
}

function openImportModal(defaultTab = 'image') {
  rapidPersonId = appState.activePersonId;
  populateImportPersonSelects();
  jumpRapidToFirstEmpty();
  els.importMonthBadge.textContent = formatMonthKey(viewYear, viewMonth);
  els.importModal.hidden = false;
  switchImportTab(defaultTab);
  renderRapidPanel();
}

function jumpRapidToFirstEmpty() {
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const daysMap = getPersonMonthDays(appState, rapidPersonId, monthKey);
  let firstEmpty = 1;
  for (let d = 1; d <= daysInMonth; d += 1) {
    if (!daysMap[String(d)]?.code) {
      firstEmpty = d;
      break;
    }
  }
  rapidDay = firstEmpty;
}

function closeImportModal() {
  els.importModal.hidden = true;
  renderAll();
}

function switchImportTab(tab) {
  const tabs = [
    ['image', els.tabImageBtn, els.imageImporterTab],
    ['text', els.tabTextBtn, els.textImporterTab],
    ['batch', els.tabBatchBtn, els.batchImporterTab]
  ];
  for (const [key, btn, panel] of tabs) {
    const active = key === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
    panel.hidden = !active;
  }
}

function renderRapidPanel() {
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const totalDays = getDaysInMonth(viewYear, viewMonth);
  rapidDay = Math.max(1, Math.min(totalDays, rapidDay));
  const daysMap = getPersonMonthDays(appState, rapidPersonId, monthKey);
  const filledCount = Object.values(daysMap).filter((e) => e && e.code).length;
  const weekday = getWeekdayLabel(getWeekdayOfDate(viewYear, viewMonth, rapidDay));

  els.rapidCurrentDay.textContent = `${viewMonth}月${rapidDay}日 ${weekday}`;
  els.rapidProgressText.textContent = `${filledCount} / ${totalDays}`;

  const stripFrag = document.createDocumentFragment();
  for (let d = 1; d <= totalDays; d += 1) {
    const code = daysMap[String(d)]?.code || '·';
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'strip-chip tabular';
    if (d === rapidDay) chip.classList.add('is-current');
    chip.innerHTML = `<span>${d}日</span><strong>${escapeHtml(code)}</strong>`;
    chip.addEventListener('click', () => {
      rapidDay = d;
      renderRapidPanel();
    });
    stripFrag.appendChild(chip);
  }
  els.rapidDayStrip.replaceChildren(stripFrag);
  els.rapidDayStrip
    .querySelector('.is-current')
    ?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });

  const currentCode = daysMap[String(rapidDay)]?.code || '';
  renderShiftKeypadPair(
    els.rapidShiftKeypadMain,
    els.rapidShiftKeypadMore,
    currentCode,
    (code) => {
      setPersonDayShift(appState, rapidPersonId, monthKey, rapidDay, code, {
        isInitialImport: true
      });
      appState = saveState(appState);
      if (rapidDay < totalDays) {
        rapidDay += 1;
      } else {
        showToast(`${getPersonById(appState, rapidPersonId).name} ${viewMonth}月已填完`);
      }
      renderRapidPanel();
      renderCalendar();
      renderTodayTomorrow();
      renderDayRoster();
    }
  );
}

function handleImageSelected(file) {
  if (!file) return;
  if (currentImageUrl) URL.revokeObjectURL(currentImageUrl);
  currentImageUrl = URL.createObjectURL(file);
  els.rosterPreviewImg.onload = () => stageController.reset();
  els.rosterPreviewImg.src = currentImageUrl;
  els.imageStageEmpty.hidden = true;
  els.imageCanvas.hidden = false;
  els.imageGuideLine.hidden = false;
  els.imagePrivacyBadge.hidden = false;
  els.imageControls.hidden = false;
}

function handleParseTextImport() {
  const totalDays = getDaysInMonth(viewYear, viewMonth);
  const result = parseShiftText(els.textImportInput.value, totalDays, appState.shiftDefs);
  els.textImportPreview.hidden = false;

  if (!result.ok) {
    pendingParsedTextDays = null;
    els.applyTextImportBtn.disabled = true;
    els.textImportPreview.innerHTML = `<span style="color:var(--accent);font-weight:600;">${escapeHtml(
      result.error
    )}</span>`;
    return;
  }

  pendingParsedTextDays = result.days;
  els.applyTextImportBtn.disabled = false;
  const warningHtml =
    result.unknownTokens.length > 0
      ? `<div style="color:var(--accent);">已忽略未识别项：${escapeHtml(
          result.unknownTokens.join('、')
        )}</div>`
      : '';
  const cellsHtml = Object.entries(result.days)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(
      ([day, code]) =>
        `<div class="preview-cell tabular">${day}日 <strong>${escapeHtml(code)}</strong></div>`
    )
    .join('');

  els.textImportPreview.innerHTML = `
    <div>共识别 <strong>${result.count}</strong> 天（${viewYear}年${viewMonth}月）：</div>
    ${warningHtml}
    <div class="preview-grid">${cellsHtml}</div>
  `;
}

function handleParseBatchImport() {
  const totalDays = getDaysInMonth(viewYear, viewMonth);
  const result = parseBatchRosterText(els.batchImportInput.value, totalDays, appState.shiftDefs);
  els.batchImportPreview.hidden = false;

  if (!result.ok) {
    pendingBatchEntries = null;
    els.applyBatchImportBtn.disabled = true;
    els.batchImportPreview.innerHTML = `<span style="color:var(--accent);font-weight:600;">${escapeHtml(
      result.error
    )}</span>`;
    return;
  }

  pendingBatchEntries = result.entries;
  els.applyBatchImportBtn.disabled = false;

  const warningHtml =
    result.warnings.length > 0
      ? `<div style="color:var(--accent);font-size:11.5px;">${escapeHtml(
          result.warnings.join('；')
        )}</div>`
      : '';

  const rowsHtml = result.entries
    .map(
      (e) =>
        `<div><strong>${escapeHtml(e.name)}</strong> · ${e.count} 天 · ${
          e.role === 'roster' ? '仅同班名单' : e.showAlarms ? '顶部可切 + 闹钟' : '顶部可切'
        }</div>`
    )
    .join('');

  els.batchImportPreview.innerHTML = `
    <div>共识别 <strong>${result.entries.length}</strong> 位成员（将写入 ${viewYear}年${viewMonth}月）：</div>
    ${warningHtml}
    ${rowsHtml}
  `;
}

/* Settings & People Manager */
function openSettings() {
  applyCalendarTheme();
  renderPeopleManager();
  renderShiftDefEditor();
  renderWeather();
  els.settingsBackdrop.classList.add('is-open');
  els.settingsBackdrop.setAttribute('aria-hidden', 'false');
}

function closeSettings() {
  els.settingsBackdrop.classList.remove('is-open');
  els.settingsBackdrop.setAttribute('aria-hidden', 'true');
}

function renderPeopleManager() {
  const frag = document.createDocumentFragment();
  for (const p of appState.people) {
    const row = document.createElement('div');
    row.className = 'person-manage-row';

    const meta = document.createElement('div');
    meta.className = 'person-manage-meta';
    meta.innerHTML = `<strong>${escapeHtml(p.name)}</strong><span class="person-manage-tags">${
      p.role === 'roster' ? '仅名单' : '顶部可切'
    }${p.showAlarms ? ' · 闹钟' : ''}</span>`;

    const actions = document.createElement('div');
    actions.className = 'person-manage-actions';

    const roleBtn = document.createElement('button');
    roleBtn.type = 'button';
    roleBtn.className = 'btn btn--sm';
    roleBtn.textContent = p.role === 'roster' ? '放顶部' : '仅名单';
    roleBtn.addEventListener('click', () => {
      if (p.role === 'primary' && getPrimaryPeople(appState).length <= 1) {
        showToast('至少保留一位顶部成员');
        return;
      }
      p.role = p.role === 'roster' ? 'primary' : 'roster';
      appState = saveState(appState);
      renderPeopleManager();
      renderAll();
    });

    const alarmBtn = document.createElement('button');
    alarmBtn.type = 'button';
    alarmBtn.className = 'btn btn--sm';
    alarmBtn.textContent = p.showAlarms ? '关闹钟' : '开闹钟';
    alarmBtn.addEventListener('click', () => {
      p.showAlarms = !p.showAlarms;
      appState = saveState(appState);
      renderPeopleManager();
      renderAll();
    });

    actions.appendChild(roleBtn);
    actions.appendChild(alarmBtn);

    if (appState.people.length > 1) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--sm btn--danger';
      delBtn.textContent = '删';
      delBtn.addEventListener('click', () => {
        if (!window.confirm(`删除成员「${p.name}」及其本机排班记录？`)) return;
        removePerson(appState, p.id);
        appState = saveState(appState);
        renderPeopleManager();
        renderAll();
      });
      actions.appendChild(delBtn);
    }

    row.appendChild(meta);
    row.appendChild(actions);
    frag.appendChild(row);
  }
  els.peopleManageList.replaceChildren(frag);
}

function renderShiftDefEditor() {
  const frag = document.createDocumentFragment();
  for (const def of appState.shiftDefs) {
    if (def.type === 'off' || def.type === 'leave') continue;
    const row = document.createElement('div');
    row.className = 'shift-def-row';
    row.dataset.code = def.code;
    row.innerHTML = `
      <span class="shift-def-code ${getShiftToneClass(def.code, appState.shiftDefs)}">${escapeHtml(
        def.code
      )}</span>
      <input class="shift-def-input tabular" data-field="start" value="${escapeHtml(
        def.start
      )}" placeholder="07:00" />
      <input class="shift-def-input tabular" data-field="end" value="${escapeHtml(
        def.end
      )}" placeholder="16:00" />
    `;
    frag.appendChild(row);
  }
  els.shiftDefList.replaceChildren(frag);
}

function bindEvents() {
  els.prevMonthBtn.addEventListener('click', () => {
    const next = shiftMonth(viewYear, viewMonth, -1);
    viewYear = next.year;
    viewMonth = next.month;
    selectedDay = 1;
    renderAll();
  });

  els.nextMonthBtn.addEventListener('click', () => {
    const next = shiftMonth(viewYear, viewMonth, 1);
    viewYear = next.year;
    viewMonth = next.month;
    selectedDay = 1;
    renderAll();
  });

  els.backTodayBtn.addEventListener('click', () => {
    const now = getZhuhaiDateParts();
    viewYear = now.year;
    viewMonth = now.month;
    selectedDay = now.day;
    renderAll();
  });

  els.quickAddPersonBtn.addEventListener('click', () => {
    openSettings();
    setTimeout(() => els.newPersonNameInput.focus(), 180);
  });

  els.todayCard.addEventListener('click', () => {
    const now = getZhuhaiDateParts();
    viewYear = now.year;
    viewMonth = now.month;
    selectedDay = now.day;
    renderAll();
    openDaySheet(now.year, now.month, now.day);
  });

  els.tomorrowCard.addEventListener('click', () => {
    const now = getZhuhaiDateParts();
    const tm = getAdjacentDate(now.year, now.month, now.day, 1);
    viewYear = tm.year;
    viewMonth = tm.month;
    selectedDay = tm.day;
    renderAll();
    openDaySheet(tm.year, tm.month, tm.day);
  });

  els.rosterEditDayBtn.addEventListener('click', () => {
    openDaySheet(viewYear, viewMonth, selectedDay);
  });

  els.weatherToggleBtn.addEventListener('click', () => {
    const nextOpen = els.weatherDetail.hidden;
    els.weatherDetail.hidden = !nextOpen;
    els.weatherToggleBtn.setAttribute('aria-expanded', String(nextOpen));
  });

  els.weatherRefreshBtn.addEventListener('click', () => {
    refreshWeather({ force: true, silent: false });
  });

  els.closeDaySheetBtn.addEventListener('click', closeDaySheet);
  els.daySheetBackdrop.addEventListener('click', (e) => {
    if (e.target === els.daySheetBackdrop) closeDaySheet();
  });

  els.dayMemoInput.addEventListener('input', () => {
    if (!editingDate) return;
    const monthKey = formatMonthKey(editingDate.year, editingDate.month);
    setPersonDayMemo(
      appState,
      appState.activePersonId,
      monthKey,
      editingDate.day,
      els.dayMemoInput.value
    );
    appState = saveState(appState);
    renderAll();
  });

  els.clearMemoBtn.addEventListener('click', () => {
    if (!editingDate) return;
    els.dayMemoInput.value = '';
    const monthKey = formatMonthKey(editingDate.year, editingDate.month);
    setPersonDayMemo(appState, appState.activePersonId, monthKey, editingDate.day, '');
    appState = saveState(appState);
    renderAll();
  });

  els.clearDayShiftBtn.addEventListener('click', () => {
    if (!editingDate) return;
    const monthKey = formatMonthKey(editingDate.year, editingDate.month);
    setPersonDayShift(appState, appState.activePersonId, monthKey, editingDate.day, '');
    appState = saveState(appState);
    renderDaySheet();
    renderAll();
  });

  els.openImportBtn.addEventListener('click', () => openImportModal('image'));
  els.closeImportBtn.addEventListener('click', closeImportModal);
  els.rapidDoneBtn.addEventListener('click', closeImportModal);
  els.tabImageBtn.addEventListener('click', () => switchImportTab('image'));
  els.tabTextBtn.addEventListener('click', () => switchImportTab('text'));
  els.tabBatchBtn.addEventListener('click', () => switchImportTab('batch'));

  els.rapidPersonSelect.addEventListener('change', () => {
    rapidPersonId = els.rapidPersonSelect.value;
    jumpRapidToFirstEmpty();
    renderRapidPanel();
  });

  els.pickImageBtn.addEventListener('click', () => els.rosterFileInput.click());
  els.replaceImageBtn.addEventListener('click', () => els.rosterFileInput.click());
  els.rosterFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    handleImageSelected(file);
    e.target.value = '';
  });

  els.zoomInBtn.addEventListener('click', () => stageController.zoomIn());
  els.zoomOutBtn.addEventListener('click', () => stageController.zoomOut());
  els.zoomResetBtn.addEventListener('click', () => stageController.reset());

  els.rapidPrevBtn.addEventListener('click', () => {
    rapidDay = Math.max(1, rapidDay - 1);
    renderRapidPanel();
  });

  els.rapidSkipBtn.addEventListener('click', () => {
    const total = getDaysInMonth(viewYear, viewMonth);
    rapidDay = Math.min(total, rapidDay + 1);
    renderRapidPanel();
  });

  els.rapidClearBtn.addEventListener('click', () => {
    const monthKey = formatMonthKey(viewYear, viewMonth);
    setPersonDayShift(appState, rapidPersonId, monthKey, rapidDay, '', { isInitialImport: true });
    appState = saveState(appState);
    renderRapidPanel();
    renderAll();
  });

  els.parseTextBtn.addEventListener('click', handleParseTextImport);
  els.applyTextImportBtn.addEventListener('click', () => {
    if (!pendingParsedTextDays) return;
    const targetPersonId = els.textPersonSelect.value || appState.activePersonId;
    const monthKey = formatMonthKey(viewYear, viewMonth);
    bulkSetPersonMonthShifts(appState, targetPersonId, monthKey, pendingParsedTextDays);
    appState = saveState(appState);
    pendingParsedTextDays = null;
    els.textImportInput.value = '';
    els.textImportPreview.hidden = true;
    els.applyTextImportBtn.disabled = true;
    showToast(`已写入 ${getPersonById(appState, targetPersonId).name} ${viewMonth}月排班`);
    closeImportModal();
  });

  els.parseBatchBtn.addEventListener('click', handleParseBatchImport);
  els.applyBatchImportBtn.addEventListener('click', () => {
    if (!pendingBatchEntries) return;
    const monthKey = formatMonthKey(viewYear, viewMonth);
    const hasOnlyDefaultPlaceholder =
      appState.people.length === 1 &&
      appState.people[0].id === 'me' &&
      appState.people[0].name === '我';

    let firstPrimaryId = null;
    for (const entry of pendingBatchEntries) {
      const person = upsertPerson(appState, {
        name: entry.name,
        role: entry.role,
        showAlarms: entry.showAlarms
      });
      if (!person) continue;
      if (!firstPrimaryId && person.role === 'primary') firstPrimaryId = person.id;
      bulkSetPersonMonthShifts(appState, person.id, monthKey, entry.days);
    }

    if (firstPrimaryId) {
      if (hasOnlyDefaultPlaceholder && firstPrimaryId !== 'me') {
        removePerson(appState, 'me');
      }
      appState.activePersonId = firstPrimaryId;
    }

    appState = saveState(appState);
    const totalImported = pendingBatchEntries.length;
    pendingBatchEntries = null;
    els.batchImportInput.value = '';
    els.batchImportPreview.hidden = true;
    els.applyBatchImportBtn.disabled = true;
    showToast(`已批量导入 ${totalImported} 人当月名单`);
    closeImportModal();
  });

  els.openSettingsBtn.addEventListener('click', openSettings);
  els.closeSettingsBtn.addEventListener('click', closeSettings);
  els.settingsBackdrop.addEventListener('click', (e) => {
    if (e.target === els.settingsBackdrop) closeSettings();
  });

  els.themeMineralBtn.addEventListener('click', () => {
    appState.calendarTheme = 'mineral';
    appState = saveState(appState);
    applyCalendarTheme();
    showToast('已切换为宣纸矿石四色');
  });

  els.themeInkBtn.addEventListener('click', () => {
    appState.calendarTheme = 'ink';
    appState = saveState(appState);
    applyCalendarTheme();
    showToast('已切换为极简黑白水墨');
  });

  els.addPersonBtn.addEventListener('click', () => {
    const name = els.newPersonNameInput.value.trim();
    if (!name) {
      showToast('请先输入成员姓名');
      return;
    }
    const role = els.newPersonRoleSelect.value;
    const person = upsertPerson(appState, {
      name,
      role,
      showAlarms: false
    });
    appState = saveState(appState);
    els.newPersonNameInput.value = '';
    renderPeopleManager();
    renderAll();
    if (person) showToast(`已添加「${person.name}」`);
  });

  els.saveShiftDefsBtn.addEventListener('click', () => {
    const rows = els.shiftDefList.querySelectorAll('.shift-def-row');
    const timeMap = new Map();
    rows.forEach((row) => {
      timeMap.set(row.dataset.code, {
        start: row.querySelector('[data-field="start"]').value.trim(),
        end: row.querySelector('[data-field="end"]').value.trim()
      });
    });
    appState.shiftDefs = appState.shiftDefs.map((def) => {
      if (!timeMap.has(def.code)) return def;
      const next = timeMap.get(def.code);
      return { ...def, start: next.start, end: next.end };
    });
    appState = saveState(appState);
    renderAll();
    showToast('班次时间已保存');
  });

  els.resetShiftDefsBtn.addEventListener('click', () => {
    appState.shiftDefs = cloneDefaultShiftDefs();
    appState = saveState(appState);
    renderShiftDefEditor();
    renderAll();
    showToast('已恢复前厅部默认班次时间');
  });

  els.copyBackupBtn.addEventListener('click', async () => {
    const json = exportBackupJson(appState);
    try {
      await navigator.clipboard.writeText(json);
      showToast('本机备份口令已复制');
    } catch {
      els.restoreBackupInput.value = json;
      showToast('已填入下方输入框，请手动全选复制');
    }
  });

  els.downloadBackupBtn.addEventListener('click', () => {
    const json = exportBackupJson(appState);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shift-backup-${formatMonthKey(todayParts.year, todayParts.month)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已开始下载备份文件');
  });

  els.restoreBackupBtn.addEventListener('click', () => {
    const parsed = parseBackupJson(els.restoreBackupInput.value);
    if (!parsed.ok) {
      showToast(parsed.error);
      return;
    }
    appState = saveState({
      ...parsed.state,
      weatherCache: appState.weatherCache
    });
    els.restoreBackupInput.value = '';
    renderPeopleManager();
    renderShiftDefEditor();
    renderAll();
    showToast(`已恢复 ${parsed.peopleCount} 位成员数据`);
  });

  els.clearCurrentMonthBtn.addEventListener('click', () => {
    const active = getActivePerson(appState);
    const monthKey = formatMonthKey(viewYear, viewMonth);
    if (!window.confirm(`确定清空 ${active.name} ${viewYear}年${viewMonth}月 的排班和备忘吗？`)) {
      return;
    }
    clearPersonMonth(appState, active.id, monthKey);
    appState = saveState(appState);
    renderAll();
    showToast(`已清空 ${active.name} ${viewMonth}月`);
  });

  els.forceUpdateAppBtn?.addEventListener('click', async () => {
    showToast('正在拉取最新版...');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // Proceed to reload anyway.
    }
    const cleanUrl = `${location.origin}${location.pathname}?v=${Date.now()}`;
    location.replace(cleanUrl);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDaySheet();
      closeSettings();
      if (!els.importModal.hidden) closeImportModal();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      renderTodayTomorrow();
      refreshWeather({ force: false, silent: true });
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

bindEvents();
renderAll();
refreshWeather({ force: false, silent: true });
registerServiceWorker();
