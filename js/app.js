import {
  cloneDefaultShiftDefs,
  formatShiftTimeRange,
  getShiftChipText,
  getShiftDef,
  getShiftToneClass,
  isRestShift
} from './shifts.js';
import {
  TASK_REPEATS,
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
  removeTask,
  saveState,
  setPersonDayMemo,
  setPersonDayShift,
  toggleTaskDone,
  upsertPerson,
  upsertTask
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
  navShiftBtn: document.getElementById('navShiftBtn'),
  navLifeBtn: document.getElementById('navLifeBtn'),
  shiftView: document.getElementById('shiftView'),
  lifeView: document.getElementById('lifeView'),
  openImportBtn: document.getElementById('openImportBtn'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  personList: document.getElementById('personList'),
  weatherStripJumpBtn: document.getElementById('weatherStripJumpBtn'),
  weatherStripLine: document.getElementById('weatherStripLine'),
  weatherStripSub: document.getElementById('weatherStripSub'),
  weatherRefreshBtn: document.getElementById('weatherRefreshBtn'),
  weatherStatusText: document.getElementById('weatherStatusText'),
  todayDateText: document.getElementById('todayDateText'),
  todayWeekdayText: document.getElementById('todayWeekdayText'),
  todayStatusBadge: document.getElementById('todayStatusBadge'),
  todayShiftTitle: document.getElementById('todayShiftTitle'),
  todayTimeText: document.getElementById('todayTimeText'),
  todayAlarms: document.getElementById('todayAlarms'),
  todayMemoLine: document.getElementById('todayMemoLine'),
  tomorrowDateText: document.getElementById('tomorrowDateText'),
  tomorrowWeekdayText: document.getElementById('tomorrowWeekdayText'),
  tomorrowStatusBadge: document.getElementById('tomorrowStatusBadge'),
  tomorrowShiftTitle: document.getElementById('tomorrowShiftTitle'),
  tomorrowTimeText: document.getElementById('tomorrowTimeText'),
  tomorrowAlarms: document.getElementById('tomorrowAlarms'),
  tomorrowMemoLine: document.getElementById('tomorrowMemoLine'),
  prevMonthBtn: document.getElementById('prevMonthBtn'),
  nextMonthBtn: document.getElementById('nextMonthBtn'),
  monthTitle: document.getElementById('monthTitle'),
  backTodayBtn: document.getElementById('backTodayBtn'),
  calendarGrid: document.getElementById('calendarGrid'),
  statC: document.getElementById('statC'),
  statJ1: document.getElementById('statJ1'),
  statM: document.getElementById('statM'),
  statDO: document.getElementById('statDO'),
  statPH: document.getElementById('statPH'),
  statAL: document.getElementById('statAL'),
  rosterDateTitle: document.getElementById('rosterDateTitle'),
  rosterEditDayBtn: document.getElementById('rosterEditDayBtn'),
  selectedDayMemo: document.getElementById('selectedDayMemo'),
  rosterLines: document.getElementById('rosterLines'),
  // Life View
  lifeRefreshWeatherBtn: document.getElementById('lifeRefreshWeatherBtn'),
  lifeWeatherTime: document.getElementById('lifeWeatherTime'),
  adviceHeadline: document.getElementById('adviceHeadline'),
  adviceDetail: document.getElementById('adviceDetail'),
  lifeCityPair: document.getElementById('lifeCityPair'),
  lifeHourlyStrip: document.getElementById('lifeHourlyStrip'),
  dryingWindowBox: document.getElementById('dryingWindowBox'),
  openNewTaskBtn: document.getElementById('openNewTaskBtn'),
  taskListContainer: document.getElementById('taskListContainer'),
  // Anti-Misclick Day Sheet
  daySheetBackdrop: document.getElementById('daySheetBackdrop'),
  sheetDateTitle: document.getElementById('sheetDateTitle'),
  sheetShiftMeta: document.getElementById('sheetShiftMeta'),
  cancelDaySheetBtn: document.getElementById('cancelDaySheetBtn'),
  dayDraftBanner: document.getElementById('dayDraftBanner'),
  dayShiftKeypadMain: document.getElementById('dayShiftKeypadMain'),
  dayShiftKeypadMore: document.getElementById('dayShiftKeypadMore'),
  dayMemoInput: document.getElementById('dayMemoInput'),
  clearMemoBtn: document.getElementById('clearMemoBtn'),
  clearDayShiftBtn: document.getElementById('clearDayShiftBtn'),
  saveDaySheetBtn: document.getElementById('saveDaySheetBtn'),
  // Task Sheet
  taskSheetBackdrop: document.getElementById('taskSheetBackdrop'),
  taskSheetTitle: document.getElementById('taskSheetTitle'),
  cancelTaskSheetBtn: document.getElementById('cancelTaskSheetBtn'),
  taskQuickTemplates: document.getElementById('taskQuickTemplates'),
  taskTitleInput: document.getElementById('taskTitleInput'),
  taskDueInput: document.getElementById('taskDueInput'),
  taskRepeatSelect: document.getElementById('taskRepeatSelect'),
  deleteTaskBtn: document.getElementById('deleteTaskBtn'),
  saveTaskBtn: document.getElementById('saveTaskBtn'),
  // Importer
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
  // Settings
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
let currentView = 'shift'; // 'shift' | 'life'
let viewYear = todayParts.year;
let viewMonth = todayParts.month;
let selectedDay = todayParts.day;

// Draft state for anti-misclick day edit sheet (never mutates store until explicit Save)
let dayDraft = null; // { year, month, day, origCode, origMemo, code, memo }
let editingTaskId = null;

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

function todayYmd() {
  const n = getZhuhaiDateParts();
  return `${n.year}-${String(n.month).padStart(2, '0')}-${String(n.day).padStart(2, '0')}`;
}

function applyCalendarTheme() {
  document.documentElement.dataset.calendarTheme = appState.calendarTheme || 'mineral';
  els.themeMineralBtn.classList.toggle('is-active', appState.calendarTheme !== 'ink');
  els.themeInkBtn.classList.toggle('is-active', appState.calendarTheme === 'ink');
}

function switchMainView(view) {
  currentView = view === 'life' ? 'life' : 'shift';
  const isShift = currentView === 'shift';
  els.navShiftBtn.classList.toggle('is-active', isShift);
  els.navLifeBtn.classList.toggle('is-active', !isShift);
  els.navShiftBtn.setAttribute('aria-selected', String(isShift));
  els.navLifeBtn.setAttribute('aria-selected', String(!isShift));
  els.shiftView.hidden = !isShift;
  els.lifeView.hidden = isShift;
}

function renderAll() {
  applyCalendarTheme();
  renderPersonSwitcher();
  renderTodayTomorrow();
  renderCalendar();
  renderDayRoster();
  renderWeather();
  renderTasks();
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

function renderSingleHeroCard(prefix, dateObj, entry, activePerson, labelPrefix) {
  const code = entry?.code || '';
  const def = getShiftDef(code, appState.shiftDefs);
  const tone = getShiftToneClass(code, appState.shiftDefs);

  els[`${prefix}DateText`].textContent = `${dateObj.month}月${dateObj.day}日`;
  els[`${prefix}WeekdayText`].textContent = getWeekdayLabel(
    getWeekdayOfDate(dateObj.year, dateObj.month, dateObj.day)
  );

  const badgeEl = els[`${prefix}StatusBadge`];
  badgeEl.className = `status-badge ${tone}`;
  badgeEl.textContent = !code
    ? '未排班'
    : isRestShift(code, appState.shiftDefs)
      ? `${labelPrefix}休息`
      : `${labelPrefix}上班`;

  els[`${prefix}ShiftTitle`].textContent = code
    ? getShiftChipText(code, appState.shiftDefs)
    : '未排班';

  els[`${prefix}TimeText`].textContent = def
    ? formatShiftTimeRange(def)
    : prefix === 'today'
      ? `暂无 ${activePerson.name} 的今日排班`
      : '暂未排班';

  renderAlarmPills(els[`${prefix}Alarms`], def, activePerson);

  const memoEl = els[`${prefix}MemoLine`];
  if (entry?.memo) {
    memoEl.textContent = entry.memo;
    memoEl.hidden = false;
  } else {
    memoEl.hidden = true;
  }
}

function renderTodayTomorrow() {
  const activePerson = getActivePerson(appState);
  const now = getZhuhaiDateParts();
  const todayMonthKey = formatMonthKey(now.year, now.month);
  const todayEntry = getPersonMonthDays(appState, activePerson.id, todayMonthKey)[String(now.day)];
  renderSingleHeroCard('today', now, todayEntry, activePerson, '今天');

  const tomorrow = getAdjacentDate(now.year, now.month, now.day, 1);
  const tmEntry = getPersonMonthDays(appState, activePerson.id, tomorrow.monthKey)[
    String(tomorrow.day)
  ];
  renderSingleHeroCard('tomorrow', tomorrow, tmEntry, activePerson, '明天');
}

function renderCalendar() {
  const activePerson = getActivePerson(appState);
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const daysMap = getPersonMonthDays(appState, activePerson.id, monthKey);
  const totalDays = getDaysInMonth(viewYear, viewMonth);
  selectedDay = Math.max(1, Math.min(totalDays, selectedDay));

  els.monthTitle.textContent = `${viewYear}年${viewMonth}月`;
  const now = getZhuhaiDateParts();
  els.backTodayBtn.hidden = viewYear === now.year && viewMonth === now.month;

  const cells = buildMonthGrid(viewYear, viewMonth);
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

    // Strictly read-only: tapping a date ONLY selects it to view its coworker roster & memo.
    btn.addEventListener('click', () => {
      if (selectedDay !== cell.day) {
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
  const activePerson = getActivePerson(appState);
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const weekday = getWeekdayLabel(getWeekdayOfDate(viewYear, viewMonth, selectedDay));
  els.rosterDateTitle.textContent = `${viewMonth}月${selectedDay}日 ${weekday} · 当天名单`;

  const activeEntry = getPersonMonthDays(appState, activePerson.id, monthKey)[String(selectedDay)];
  if (activeEntry?.memo) {
    els.selectedDayMemo.textContent = `${activePerson.name}备忘：${activeEntry.memo}`;
    els.selectedDayMemo.hidden = false;
  } else {
    els.selectedDayMemo.hidden = true;
  }

  const roster = buildDayCoworkerRoster(appState.people, monthKey, selectedDay, appState.shiftDefs);
  if (!roster.hasAny) {
    els.rosterLines.innerHTML =
      '<p class="roster-empty">这一天还没有已录入的排班名单。点右上角「录入 → 批量同事」可一次性导入。</p>';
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

/* Weather & Proxy-Free Life Advice */
function renderWeather() {
  const cache = appState.weatherCache;
  const zh = cache?.cities?.zhuhai;
  const mo = cache?.cities?.macao;
  const ts = formatWeatherTimestamp(cache?.fetchedAt, Date.now(), weatherFallbackOffline);

  els.weatherStatusText.textContent = weatherLoading ? '更新中' : ts.label;
  els.weatherRefreshBtn.classList.toggle('is-loading', weatherLoading);
  els.weatherRefreshBtn.classList.toggle('is-stale', !weatherLoading && ts.stale);

  els.lifeWeatherTime.textContent = weatherLoading ? '更新中' : ts.label;
  els.lifeRefreshWeatherBtn.classList.toggle('is-loading', weatherLoading);
  els.lifeRefreshWeatherBtn.classList.toggle('is-stale', !weatherLoading && ts.stale);

  if (zh && mo) {
    const rainMax = Math.max(zh.rainProb || 0, mo.rainProb || 0);
    const rainClass = rainMax >= 40 ? ' class="weather-rain--high"' : '';
    els.weatherStripLine.innerHTML = `珠海 <strong>${zh.temp}°</strong> ${escapeHtml(
      zh.text
    )} · 澳门 <strong>${mo.temp}°</strong> ${escapeHtml(
      mo.text
    )} · <span${rainClass}>降水${rainMax}%</span>`;

    const adviceLine = cache.advice?.headline || '点此查看穿衣建议与阳台晾衣窗口';
    const dryHint = cache.drying ? ` · 晾衣 ${cache.drying.rangeText}` : '';
    els.weatherStripSub.textContent = `${adviceLine}${dryHint}`;

    // Life view detailed cards
    els.adviceHeadline.textContent = cache.advice?.headline || '珠澳天气平稳';
    els.adviceDetail.textContent = cache.advice?.detail || '点击上方按钮可随时核对最新实况';

    els.lifeCityPair.innerHTML = [zh, mo]
      .map(
        (c) => `
      <div class="city-box">
        <div class="city-box-top">
          <span>${escapeHtml(c.name)} · ${escapeHtml(c.text)}</span>
          <strong>${c.temp}°</strong>
        </div>
        <div class="city-box-meta">${c.min ?? '--'}~${c.max ?? '--'}° · 体感 ${
          c.apparent
        }° · 湿度 ${c.humidity}%</div>
        <div class="city-box-meta">降水 ${c.rainProb}%${c.sunset ? ` · 日落 ${c.sunset}` : ''}</div>
      </div>`
      )
      .join('');

    els.lifeHourlyStrip.innerHTML = (zh.hourly || [])
      .map(
        (h) => `
      <div class="hourly-item">
        <span class="hourly-time">${escapeHtml(h.time)}</span>
        <span class="hourly-temp">${h.temp}°</span>
        <span class="hourly-rain${h.rainProb >= 40 ? ' weather-rain--high' : ''}">${h.rainProb}%雨</span>
      </div>`
      )
      .join('');

    if (cache.drying) {
      els.dryingWindowBox.className = 'drying-box';
      els.dryingWindowBox.innerHTML = `
        <strong>阳台建议晾晒：${escapeHtml(cache.drying.rangeText)}</strong>
        <span>珠海白天连续 4 小时无雨 · 平均湿度 ${cache.drying.avgRh}% · 最大阵风 ${cache.drying.maxGust} km/h</span>
      `;
    } else {
      els.dryingWindowBox.className = 'drying-box drying-box--none';
      els.dryingWindowBox.innerHTML = `
        <strong>未来三天先别急着洗大件</strong>
        <span>暂未筛出连续 4 小时无雨、湿度 ≤ 75%、阵风 &lt; 40 km/h 的白天时段</span>
      `;
    }
  } else {
    els.weatherStripLine.textContent = weatherLoading ? '珠澳天气读取中…' : '珠澳天气暂未获取';
    els.weatherStripSub.textContent = '不影响班次离线使用，联网后点右侧刷新';
    els.adviceHeadline.textContent = weatherLoading ? '正在获取珠澳天气…' : '暂无有效天气缓存';
    els.adviceDetail.textContent = '联网后点右上角刷新，或直接点下方官方链接查看';
    els.lifeCityPair.innerHTML = '';
    els.lifeHourlyStrip.innerHTML = '';
  }

  els.settingsWeatherInfo.textContent = cache?.fetchedAt
    ? `天气缓存状态：${ts.label}（Open-Meteo 直连）`
    : '天气缓存状态：尚无缓存';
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
        appState.weatherCache ? '刷新超时，已保留本地缓存' : '暂未连上天气接口，不影响班次使用'
      );
    }
  }
}

/* Personal Recurring Tasks */
function renderTasks() {
  const tasks = [...(appState.tasks || [])].sort(
    (a, b) => Number(a.done) - Number(b.done) || (a.due || '9999').localeCompare(b.due || '9999')
  );
  if (tasks.length === 0) {
    els.taskListContainer.innerHTML =
      '<p class="roster-empty">暂无待办。点右上角「＋新建事项」可记下猫粮/猫砂、续费或个人杂事，支持每周/每月自动循环。</p>';
    return;
  }

  const today = todayYmd();
  const frag = document.createDocumentFragment();
  for (const t of tasks) {
    const row = document.createElement('div');
    row.className = `task-row${t.done ? ' is-done' : ''}`;

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = `task-check${t.done ? ' is-done' : ''}`;
    checkBtn.setAttribute('aria-label', t.done ? `取消完成 ${t.title}` : `完成 ${t.title}`);
    checkBtn.textContent = t.done ? '✓' : '';
    checkBtn.addEventListener('click', () => {
      const res = toggleTaskDone(appState, t.id);
      if (!res.ok) return;
      appState = saveState(appState);
      renderTasks();
      if (res.nextDue) {
        showToast(`已完成，下一期已记到 ${res.nextDue}`);
      } else {
        showToast(res.done ? '已标记完成' : '已恢复待办');
      }
    });

    const body = document.createElement('div');
    body.className = 'task-body';
    const metaParts = [];
    if (t.due) {
      const isOverdue = !t.done && t.due < today;
      const dueLabel = t.due === today ? '今天' : t.due.slice(5).replace('-', '月') + '日';
      metaParts.push(
        isOverdue
          ? `<span class="is-overdue">已逾期 · ${escapeHtml(dueLabel)}</span>`
          : escapeHtml(dueLabel)
      );
    }
    if (t.repeat && t.repeat !== 'once') {
      metaParts.push(escapeHtml(TASK_REPEATS[t.repeat] || ''));
    }
    body.innerHTML = `<div class="task-title">${escapeHtml(t.title)}</div>${
      metaParts.length ? `<div class="task-meta tabular">${metaParts.join(' · ')}</div>` : ''
    }`;

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'task-edit-btn';
    editBtn.textContent = '编辑';
    editBtn.addEventListener('click', () => openTaskSheet(t.id));

    row.appendChild(checkBtn);
    row.appendChild(body);
    row.appendChild(editBtn);
    frag.appendChild(row);
  }
  els.taskListContainer.replaceChildren(frag);
}

function openTaskSheet(taskId = null) {
  editingTaskId = taskId;
  const existing = taskId ? appState.tasks.find((t) => t.id === taskId) : null;
  els.taskSheetTitle.textContent = existing ? '编辑事项' : '新建事项';
  els.taskQuickTemplates.hidden = Boolean(existing);
  els.taskTitleInput.value = existing?.title || '';
  els.taskDueInput.value = existing?.due || todayYmd();
  els.taskRepeatSelect.value = existing?.repeat || 'once';
  els.deleteTaskBtn.hidden = !existing;
  els.taskSheetBackdrop.classList.add('is-open');
  els.taskSheetBackdrop.setAttribute('aria-hidden', 'false');
}

function closeTaskSheet() {
  editingTaskId = null;
  els.taskSheetBackdrop.classList.remove('is-open');
  els.taskSheetBackdrop.setAttribute('aria-hidden', 'true');
}

/* Reusable Shift Keypad */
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

/* Anti-Misclick Day Edit Sheet (Draft -> Explicit Save) */
function openDaySheet(year, month, day) {
  const activePerson = getActivePerson(appState);
  const monthKey = formatMonthKey(year, month);
  const entry = getPersonMonthDays(appState, activePerson.id, monthKey)[String(day)];
  dayDraft = {
    year,
    month,
    day,
    origCode: entry?.code || '',
    origMemo: entry?.memo || '',
    code: entry?.code || '',
    memo: entry?.memo || ''
  };
  renderDaySheet();
  els.daySheetBackdrop.classList.add('is-open');
  els.daySheetBackdrop.setAttribute('aria-hidden', 'false');
}

function closeDaySheet() {
  dayDraft = null;
  els.daySheetBackdrop.classList.remove('is-open');
  els.daySheetBackdrop.setAttribute('aria-hidden', 'true');
}

function renderDaySheet() {
  if (!dayDraft) return;
  const activePerson = getActivePerson(appState);
  const weekday = getWeekdayLabel(
    getWeekdayOfDate(dayDraft.year, dayDraft.month, dayDraft.day)
  );
  const draftDef = getShiftDef(dayDraft.code, appState.shiftDefs);

  els.sheetDateTitle.textContent = `修改 ${activePerson.name} · ${dayDraft.month}月${dayDraft.day}日 ${weekday}`;
  els.sheetShiftMeta.textContent = draftDef
    ? `${getShiftChipText(dayDraft.code, appState.shiftDefs)} · ${formatShiftTimeRange(draftDef)}`
    : '未排班';

  if (els.dayMemoInput.value !== dayDraft.memo) {
    els.dayMemoInput.value = dayDraft.memo;
  }

  const changedParts = [];
  if (dayDraft.code !== dayDraft.origCode) {
    changedParts.push(`班次：${dayDraft.origCode || '未排'} → ${dayDraft.code || '清空'}`);
  }
  if (dayDraft.memo.trim() !== dayDraft.origMemo.trim()) {
    changedParts.push('备忘已调整');
  }
  if (changedParts.length > 0) {
    els.dayDraftBanner.textContent = `待保存（${changedParts.join('；')}）— 点右下角「保存修改」生效`;
    els.dayDraftBanner.hidden = false;
  } else {
    els.dayDraftBanner.hidden = true;
  }

  renderShiftKeypadPair(
    els.dayShiftKeypadMain,
    els.dayShiftKeypadMore,
    dayDraft.code,
    (code) => {
      dayDraft.code = code;
      renderDaySheet();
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
      renderAll();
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
  els.navShiftBtn.addEventListener('click', () => switchMainView('shift'));
  els.navLifeBtn.addEventListener('click', () => switchMainView('life'));
  els.weatherStripJumpBtn.addEventListener('click', () => switchMainView('life'));

  els.weatherRefreshBtn.addEventListener('click', () =>
    refreshWeather({ force: true, silent: false })
  );
  els.lifeRefreshWeatherBtn.addEventListener('click', () =>
    refreshWeather({ force: true, silent: false })
  );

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

  // Explicit single-day edit button (only way to enter day edit sheet)
  els.rosterEditDayBtn.addEventListener('click', () => {
    openDaySheet(viewYear, viewMonth, selectedDay);
  });

  // Anti-misclick Day Sheet controls: Cancel discards draft, Save commits
  els.cancelDaySheetBtn.addEventListener('click', closeDaySheet);
  els.daySheetBackdrop.addEventListener('click', (e) => {
    if (e.target === els.daySheetBackdrop) closeDaySheet();
  });

  els.dayMemoInput.addEventListener('input', () => {
    if (!dayDraft) return;
    dayDraft.memo = els.dayMemoInput.value;
    renderDaySheet();
  });

  els.clearMemoBtn.addEventListener('click', () => {
    if (!dayDraft) return;
    dayDraft.memo = '';
    els.dayMemoInput.value = '';
    renderDaySheet();
  });

  els.clearDayShiftBtn.addEventListener('click', () => {
    if (!dayDraft) return;
    dayDraft.code = '';
    renderDaySheet();
  });

  els.saveDaySheetBtn.addEventListener('click', () => {
    if (!dayDraft) return;
    const monthKey = formatMonthKey(dayDraft.year, dayDraft.month);
    setPersonDayShift(appState, appState.activePersonId, monthKey, dayDraft.day, dayDraft.code);
    setPersonDayMemo(appState, appState.activePersonId, monthKey, dayDraft.day, dayDraft.memo);
    appState = saveState(appState);
    const savedLabel = `${dayDraft.month}月${dayDraft.day}日`;
    closeDaySheet();
    renderAll();
    showToast(`已保存 ${savedLabel} 修改`);
  });

  // Task Sheet controls (Explicit Save / Delete with confirm)
  els.openNewTaskBtn.addEventListener('click', () => openTaskSheet(null));
  els.cancelTaskSheetBtn.addEventListener('click', closeTaskSheet);
  els.taskSheetBackdrop.addEventListener('click', (e) => {
    if (e.target === els.taskSheetBackdrop) closeTaskSheet();
  });

  els.taskQuickTemplates.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tpl]');
    if (!btn) return;
    const map = {
      cat: { title: '核对五只猫的猫粮与猫砂余量', repeat: 'week' },
      sub: { title: '检查会员 / 境外保号卡续费', repeat: 'month' },
      roster: { title: '核对并录入下月排班表', repeat: 'month' }
    };
    const tpl = map[btn.dataset.tpl];
    if (!tpl) return;
    els.taskTitleInput.value = tpl.title;
    els.taskRepeatSelect.value = tpl.repeat;
  });

  els.saveTaskBtn.addEventListener('click', () => {
    const title = els.taskTitleInput.value.trim();
    if (!title) {
      els.taskTitleInput.focus();
      showToast('请先填写事项内容');
      return;
    }
    const due = els.taskDueInput.value.trim();
    const repeat = els.taskRepeatSelect.value;
    if (repeat !== 'once' && !due) {
      showToast('循环事项请选一个开始日期');
      return;
    }
    upsertTask(appState, { id: editingTaskId, title, due, repeat });
    appState = saveState(appState);
    closeTaskSheet();
    renderTasks();
    showToast('事项已保存');
  });

  els.deleteTaskBtn.addEventListener('click', () => {
    if (!editingTaskId) return;
    if (!window.confirm('确定删除这条待办事项吗？')) return;
    removeTask(appState, editingTaskId);
    appState = saveState(appState);
    closeTaskSheet();
    renderTasks();
    showToast('已删除事项');
  });

  // Importer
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

  // Settings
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
    const person = upsertPerson(appState, { name, role, showAlarms: false });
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
    showToast(`已恢复 ${parsed.peopleCount} 位成员与 ${parsed.taskCount} 条待办`);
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
    location.replace(`${location.origin}${location.pathname}?v=${Date.now()}`);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDaySheet();
      closeTaskSheet();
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
switchMainView('shift');
renderAll();
refreshWeather({ force: false, silent: true });
registerServiceWorker();
