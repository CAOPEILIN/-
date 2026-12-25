import {
  cloneDefaultShiftDefs,
  formatShiftTimeRange,
  getShiftChipText,
  getShiftCssClass,
  getShiftDef
} from './shifts.js';
import {
  bulkSetMonthShifts,
  clearMonth,
  exportBackupJson,
  getMonthDays,
  loadState,
  parseBackupJson,
  saveState,
  setDayMemo,
  setDayShift
} from './store.js';
import {
  buildMonthGrid,
  computeMonthStats,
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
import { createImageStageController, parseShiftText } from './importer.js';

const els = {
  monthTitle: document.getElementById('monthTitle'),
  prevMonthBtn: document.getElementById('prevMonthBtn'),
  nextMonthBtn: document.getElementById('nextMonthBtn'),
  backTodayBtn: document.getElementById('backTodayBtn'),
  openImportBtn: document.getElementById('openImportBtn'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  todayCard: document.getElementById('todayCard'),
  todayDateText: document.getElementById('todayDateText'),
  todayWeekdayText: document.getElementById('todayWeekdayText'),
  todayShiftChip: document.getElementById('todayShiftChip'),
  todayTimeText: document.getElementById('todayTimeText'),
  tomorrowPreviewText: document.getElementById('tomorrowPreviewText'),
  todayMemoLine: document.getElementById('todayMemoLine'),
  weatherToggleBtn: document.getElementById('weatherToggleBtn'),
  zhuhaiWeatherLine: document.getElementById('zhuhaiWeatherLine'),
  macaoWeatherLine: document.getElementById('macaoWeatherLine'),
  weatherRefreshBtn: document.getElementById('weatherRefreshBtn'),
  weatherStatusText: document.getElementById('weatherStatusText'),
  weatherDetail: document.getElementById('weatherDetail'),
  weatherDetailBody: document.getElementById('weatherDetailBody'),
  calendarGrid: document.getElementById('calendarGrid'),
  statsSummaryText: document.getElementById('statsSummaryText'),
  daySheetBackdrop: document.getElementById('daySheetBackdrop'),
  sheetDateTitle: document.getElementById('sheetDateTitle'),
  sheetShiftMeta: document.getElementById('sheetShiftMeta'),
  closeDaySheetBtn: document.getElementById('closeDaySheetBtn'),
  dayShiftKeypad: document.getElementById('dayShiftKeypad'),
  dayMemoInput: document.getElementById('dayMemoInput'),
  clearMemoBtn: document.getElementById('clearMemoBtn'),
  clearDayShiftBtn: document.getElementById('clearDayShiftBtn'),
  sheetOriginalHint: document.getElementById('sheetOriginalHint'),
  importModal: document.getElementById('importModal'),
  closeImportBtn: document.getElementById('closeImportBtn'),
  tabImageBtn: document.getElementById('tabImageBtn'),
  tabTextBtn: document.getElementById('tabTextBtn'),
  importMonthBadge: document.getElementById('importMonthBadge'),
  imageImporterTab: document.getElementById('imageImporterTab'),
  textImporterTab: document.getElementById('textImporterTab'),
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
  rapidCurrentDay: document.getElementById('rapidCurrentDay'),
  rapidProgressText: document.getElementById('rapidProgressText'),
  rapidDayStrip: document.getElementById('rapidDayStrip'),
  rapidShiftKeypad: document.getElementById('rapidShiftKeypad'),
  rapidPrevBtn: document.getElementById('rapidPrevBtn'),
  rapidSkipBtn: document.getElementById('rapidSkipBtn'),
  rapidClearBtn: document.getElementById('rapidClearBtn'),
  rapidDoneBtn: document.getElementById('rapidDoneBtn'),
  textImportInput: document.getElementById('textImportInput'),
  textImportPreview: document.getElementById('textImportPreview'),
  parseTextBtn: document.getElementById('parseTextBtn'),
  applyTextImportBtn: document.getElementById('applyTextImportBtn'),
  settingsBackdrop: document.getElementById('settingsBackdrop'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  shiftDefList: document.getElementById('shiftDefList'),
  resetShiftDefsBtn: document.getElementById('resetShiftDefsBtn'),
  saveShiftDefsBtn: document.getElementById('saveShiftDefsBtn'),
  copyBackupBtn: document.getElementById('copyBackupBtn'),
  downloadBackupBtn: document.getElementById('downloadBackupBtn'),
  restoreBackupInput: document.getElementById('restoreBackupInput'),
  restoreBackupBtn: document.getElementById('restoreBackupBtn'),
  clearCurrentMonthBtn: document.getElementById('clearCurrentMonthBtn'),
  settingsWeatherInfo: document.getElementById('settingsWeatherInfo'),
  toast: document.getElementById('toast')
};

let appState = loadState();
const todayParts = getZhuhaiDateParts();
let viewYear = todayParts.year;
let viewMonth = todayParts.month;
let editingDate = null; // { year, month, day }
let rapidDay = 1;
let pendingParsedTextDays = null;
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

function renderAll() {
  renderHeader();
  renderTodaySummary();
  renderCalendar();
  renderWeather();
}

function renderHeader() {
  els.monthTitle.textContent = `${viewYear}年${viewMonth}月`;
  const isCurrentMonth = viewYear === todayParts.year && viewMonth === todayParts.month;
  els.backTodayBtn.hidden = isCurrentMonth;
}

function renderTodaySummary() {
  const nowParts = getZhuhaiDateParts();
  const todayMonthKey = formatMonthKey(nowParts.year, nowParts.month);
  const todayDays = getMonthDays(appState, todayMonthKey);
  const todayEntry = todayDays[String(nowParts.day)];
  const todayCode = todayEntry?.code || '';
  const todayDef = getShiftDef(todayCode, appState.shiftDefs);

  const tomorrow = getAdjacentDate(nowParts.year, nowParts.month, nowParts.day, 1);
  const tomorrowEntry = getMonthDays(appState, tomorrow.monthKey)[String(tomorrow.day)];
  const tomorrowCode = tomorrowEntry?.code || '';

  els.todayDateText.textContent = `${nowParts.month}月${nowParts.day}日`;
  els.todayWeekdayText.textContent = getWeekdayLabel(nowParts.weekday);

  els.todayShiftChip.textContent = getShiftChipText(todayCode, appState.shiftDefs);
  els.todayShiftChip.className = `today-shift-chip ${getShiftCssClass(todayDef)}`;

  els.todayTimeText.textContent = todayDef
    ? formatShiftTimeRange(todayDef)
    : '点击此处或下方日期设置今日班次';

  els.tomorrowPreviewText.textContent = tomorrowCode
    ? `明日 ${tomorrowCode}`
    : '明日 未排';

  if (todayEntry?.memo) {
    els.todayMemoLine.textContent = todayEntry.memo;
    els.todayMemoLine.hidden = false;
  } else {
    els.todayMemoLine.hidden = true;
  }
}

function renderCalendar() {
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const daysMap = getMonthDays(appState, monthKey);
  const cells = buildMonthGrid(viewYear, viewMonth);
  const nowParts = getZhuhaiDateParts();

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
    const def = getShiftDef(code, appState.shiftDefs);
    const isToday =
      cell.year === nowParts.year &&
      cell.month === nowParts.month &&
      cell.day === nowParts.day;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'day-cell tabular';
    if (isToday) btn.classList.add('day-cell--today');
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
    shiftSpan.className = `day-shift ${getShiftCssClass(def)}`;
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

    btn.addEventListener('click', () => openDaySheet(viewYear, viewMonth, cell.day));
    fragment.appendChild(btn);
  }

  els.calendarGrid.replaceChildren(fragment);

  const stats = computeMonthStats(daysMap, appState.shiftDefs);
  const parts = [`已排 <strong>${stats.scheduled}</strong> 天`];
  if (stats.work > 0) parts.push(`上班 <strong>${stats.work}</strong>`);
  if (stats.night > 0) parts.push(`夜班 <strong>${stats.night}</strong>`);
  if (stats.off > 0) parts.push(`休 <strong>${stats.off}</strong>`);
  if (stats.leave > 0) parts.push(`假 <strong>${stats.leave}</strong>`);
  els.statsSummaryText.innerHTML = parts.join(' · ');
}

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
          : '当前网络暂未连上天气接口，不影响班次使用'
      );
    }
  }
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
  const { year, month, day } = editingDate;
  const monthKey = formatMonthKey(year, month);
  const entry = getMonthDays(appState, monthKey)[String(day)];
  const currentCode = entry?.code || '';
  const currentDef = getShiftDef(currentCode, appState.shiftDefs);

  const weekday = getWeekdayLabel(getWeekdayOfDate(year, month, day));
  els.sheetDateTitle.textContent = `${month}月${day}日 ${weekday}`;
  els.sheetShiftMeta.textContent = currentDef
    ? `${getShiftChipText(currentCode, appState.shiftDefs)} · ${formatShiftTimeRange(currentDef)}`
    : '未排班';

  els.dayMemoInput.value = entry?.memo || '';
  els.sheetOriginalHint.textContent =
    entry?.originalCode && entry.originalCode !== currentCode
      ? `已调班（原：${entry.originalCode} → 现：${currentCode || '清空'}）`
      : '';

  const keypadFrag = document.createDocumentFragment();
  for (const def of appState.shiftDefs) {
    const keyBtn = document.createElement('button');
    keyBtn.type = 'button';
    keyBtn.className = 'shift-key';
    if (def.type === 'night') keyBtn.classList.add('is-night');
    if (def.type === 'leave') keyBtn.classList.add('is-leave');
    if (def.code === currentCode) keyBtn.classList.add('is-active');
    keyBtn.textContent = def.code;
    keyBtn.addEventListener('click', () => {
      setDayShift(appState, monthKey, day, def.code);
      appState = saveState(appState);
      renderDaySheet();
      renderAll();
    });
    keypadFrag.appendChild(keyBtn);
  }
  els.dayShiftKeypad.replaceChildren(keypadFrag);
}

/* Importer Modal */
function openImportModal() {
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const daysMap = getMonthDays(appState, monthKey);
  // Start cursor on first empty day so user can continue seamlessly.
  let firstUnfilled = 1;
  for (let d = 1; d <= daysInMonth; d += 1) {
    if (!daysMap[String(d)]?.code) {
      firstUnfilled = d;
      break;
    }
  }
  rapidDay = firstUnfilled;
  els.importMonthBadge.textContent = monthKey;
  els.importModal.hidden = false;
  switchImportTab('image');
  renderRapidPanel();
}

function closeImportModal() {
  els.importModal.hidden = true;
  renderAll();
}

function switchImportTab(tab) {
  const isImage = tab === 'image';
  els.tabImageBtn.classList.toggle('is-active', isImage);
  els.tabTextBtn.classList.toggle('is-active', !isImage);
  els.tabImageBtn.setAttribute('aria-selected', String(isImage));
  els.tabTextBtn.setAttribute('aria-selected', String(!isImage));
  els.imageImporterTab.hidden = !isImage;
  els.textImporterTab.hidden = isImage;
}

function renderRapidPanel() {
  const monthKey = formatMonthKey(viewYear, viewMonth);
  const totalDays = getDaysInMonth(viewYear, viewMonth);
  rapidDay = Math.max(1, Math.min(totalDays, rapidDay));
  const daysMap = getMonthDays(appState, monthKey);
  const filledCount = Object.values(daysMap).filter((e) => e && e.code).length;
  const weekday = getWeekdayLabel(getWeekdayOfDate(viewYear, viewMonth, rapidDay));

  els.rapidCurrentDay.textContent = `正在填：${viewMonth}月${rapidDay}日 ${weekday}`;
  els.rapidProgressText.textContent = `已填 ${filledCount} / ${totalDays}`;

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
  const activeChip = els.rapidDayStrip.querySelector('.is-current');
  activeChip?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });

  const keypadFrag = document.createDocumentFragment();
  const currentCode = daysMap[String(rapidDay)]?.code || '';
  for (const def of appState.shiftDefs) {
    const keyBtn = document.createElement('button');
    keyBtn.type = 'button';
    keyBtn.className = 'shift-key';
    if (def.type === 'night') keyBtn.classList.add('is-night');
    if (def.type === 'leave') keyBtn.classList.add('is-leave');
    if (def.code === currentCode) keyBtn.classList.add('is-active');
    keyBtn.textContent = def.code;
    keyBtn.addEventListener('click', () => {
      setDayShift(appState, monthKey, rapidDay, def.code, { isInitialImport: true });
      appState = saveState(appState);
      if (rapidDay < totalDays) {
        rapidDay += 1;
      } else {
        showToast(`${viewMonth}月已填到最后一天`);
      }
      renderRapidPanel();
      renderCalendar();
      renderTodaySummary();
    });
    keypadFrag.appendChild(keyBtn);
  }
  els.rapidShiftKeypad.replaceChildren(keypadFrag);
}

function handleImageSelected(file) {
  if (!file) return;
  if (currentImageUrl) {
    URL.revokeObjectURL(currentImageUrl);
  }
  currentImageUrl = URL.createObjectURL(file);
  els.rosterPreviewImg.onload = () => {
    stageController.reset();
  };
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
    <div>共识别 <strong>${result.count}</strong> 天排班（将写入 ${viewYear}年${viewMonth}月）：</div>
    ${warningHtml}
    <div class="preview-grid">${cellsHtml}</div>
  `;
}

/* Settings Modal */
function openSettings() {
  renderShiftDefEditor();
  renderWeather();
  els.settingsBackdrop.classList.add('is-open');
  els.settingsBackdrop.setAttribute('aria-hidden', 'false');
}

function closeSettings() {
  els.settingsBackdrop.classList.remove('is-open');
  els.settingsBackdrop.setAttribute('aria-hidden', 'true');
}

function renderShiftDefEditor() {
  const frag = document.createDocumentFragment();
  for (const def of appState.shiftDefs) {
    const row = document.createElement('div');
    row.className = 'shift-def-row';
    row.dataset.code = def.code;
    row.innerHTML = `
      <span class="shift-def-code">${escapeHtml(def.code)}</span>
      <input class="shift-def-input tabular" data-field="start" value="${escapeHtml(
        def.start
      )}" placeholder="开始 07:00" />
      <input class="shift-def-input tabular" data-field="end" value="${escapeHtml(
        def.end
      )}" placeholder="结束 15:30" />
      <select class="shift-def-input" data-field="type">
        <option value="day"${def.type === 'day' ? ' selected' : ''}>白/中</option>
        <option value="night"${def.type === 'night' ? ' selected' : ''}>夜班</option>
        <option value="off"${def.type === 'off' ? ' selected' : ''}>休息</option>
        <option value="leave"${def.type === 'leave' ? ' selected' : ''}>请假</option>
      </select>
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
    renderAll();
  });

  els.nextMonthBtn.addEventListener('click', () => {
    const next = shiftMonth(viewYear, viewMonth, 1);
    viewYear = next.year;
    viewMonth = next.month;
    renderAll();
  });

  els.backTodayBtn.addEventListener('click', () => {
    const now = getZhuhaiDateParts();
    viewYear = now.year;
    viewMonth = now.month;
    renderAll();
  });

  els.todayCard.addEventListener('click', () => {
    const now = getZhuhaiDateParts();
    viewYear = now.year;
    viewMonth = now.month;
    renderAll();
    openDaySheet(now.year, now.month, now.day);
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
    setDayMemo(appState, monthKey, editingDate.day, els.dayMemoInput.value);
    appState = saveState(appState);
    renderAll();
  });

  els.clearMemoBtn.addEventListener('click', () => {
    if (!editingDate) return;
    els.dayMemoInput.value = '';
    const monthKey = formatMonthKey(editingDate.year, editingDate.month);
    setDayMemo(appState, monthKey, editingDate.day, '');
    appState = saveState(appState);
    renderAll();
  });

  els.clearDayShiftBtn.addEventListener('click', () => {
    if (!editingDate) return;
    const monthKey = formatMonthKey(editingDate.year, editingDate.month);
    setDayShift(appState, monthKey, editingDate.day, '');
    appState = saveState(appState);
    renderDaySheet();
    renderAll();
  });

  els.openImportBtn.addEventListener('click', openImportModal);
  els.closeImportBtn.addEventListener('click', closeImportModal);
  els.rapidDoneBtn.addEventListener('click', closeImportModal);
  els.tabImageBtn.addEventListener('click', () => switchImportTab('image'));
  els.tabTextBtn.addEventListener('click', () => switchImportTab('text'));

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
    setDayShift(appState, monthKey, rapidDay, '', { isInitialImport: true });
    appState = saveState(appState);
    renderRapidPanel();
    renderCalendar();
    renderTodaySummary();
  });

  els.parseTextBtn.addEventListener('click', handleParseTextImport);
  els.applyTextImportBtn.addEventListener('click', () => {
    if (!pendingParsedTextDays) return;
    const monthKey = formatMonthKey(viewYear, viewMonth);
    bulkSetMonthShifts(appState, monthKey, pendingParsedTextDays);
    appState = saveState(appState);
    pendingParsedTextDays = null;
    els.textImportInput.value = '';
    els.textImportPreview.hidden = true;
    els.applyTextImportBtn.disabled = true;
    showToast(`已导入 ${viewYear}年${viewMonth}月排班`);
    closeImportModal();
  });

  els.openSettingsBtn.addEventListener('click', openSettings);
  els.closeSettingsBtn.addEventListener('click', closeSettings);
  els.settingsBackdrop.addEventListener('click', (e) => {
    if (e.target === els.settingsBackdrop) closeSettings();
  });

  els.saveShiftDefsBtn.addEventListener('click', () => {
    const rows = els.shiftDefList.querySelectorAll('.shift-def-row');
    const updated = [];
    rows.forEach((row) => {
      const code = row.dataset.code;
      const prev = getShiftDef(code, appState.shiftDefs);
      const start = row.querySelector('[data-field="start"]').value.trim();
      const end = row.querySelector('[data-field="end"]').value.trim();
      const type = row.querySelector('[data-field="type"]').value;
      updated.push({
        code,
        label: prev?.label || code,
        start,
        end,
        type
      });
    });
    appState.shiftDefs = updated;
    appState = saveState(appState);
    renderAll();
    showToast('班次时间已保存');
  });

  els.resetShiftDefsBtn.addEventListener('click', () => {
    appState.shiftDefs = cloneDefaultShiftDefs();
    appState = saveState(appState);
    renderShiftDefEditor();
    renderAll();
    showToast('已恢复默认班次时间');
  });

  els.copyBackupBtn.addEventListener('click', async () => {
    const json = exportBackupJson(appState);
    try {
      await navigator.clipboard.writeText(json);
      showToast('备份口令已复制');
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
    renderShiftDefEditor();
    renderAll();
    showToast(`已恢复 ${parsed.monthCount} 个月份数据`);
  });

  els.clearCurrentMonthBtn.addEventListener('click', () => {
    const monthKey = formatMonthKey(viewYear, viewMonth);
    if (!window.confirm(`确定清空 ${viewYear}年${viewMonth}月 的排班和备忘吗？`)) {
      return;
    }
    clearMonth(appState, monthKey);
    appState = saveState(appState);
    renderAll();
    showToast(`已清空 ${viewYear}年${viewMonth}月`);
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
      renderTodaySummary();
      refreshWeather({ force: false, silent: true });
    }
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

bindEvents();
renderAll();
refreshWeather({ force: false, silent: true });
registerServiceWorker();
