import { isKnownShiftCode, normalizeShiftCode } from './shifts.js';

export function parseShiftText(rawText, daysInMonth, shiftDefs) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, days: {}, unknownTokens: [], error: '请先粘贴排班文本' };
  }

  const days = {};
  const unknownTokens = [];

  // 1. JSON array or day-map object
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        parsed.slice(0, daysInMonth).forEach((item, idx) => {
          const code = normalizeShiftCode(String(item || ''));
          if (!code || code === '-' || code === '_' || code === 'NA') return;
          if (!isKnownShiftCode(code, shiftDefs)) {
            unknownTokens.push(`第${idx + 1}日:${item}`);
          } else {
            days[idx + 1] = code;
          }
        });
        return finalizeSingleParse(days, unknownTokens);
      }
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          const dayNum = Number(k);
          if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > daysInMonth) continue;
          const code = normalizeShiftCode(String(v || ''));
          if (!code || code === 'NA') continue;
          if (!isKnownShiftCode(code, shiftDefs)) {
            unknownTokens.push(`${dayNum}日:${v}`);
          } else {
            days[dayNum] = code;
          }
        }
        return finalizeSingleParse(days, unknownTokens);
      }
    } catch {
      // Fall through to plain text parsing.
    }
  }

  // 2. Plain text tokens: keyed ("1:C 2:M 15=DO") or sequential ("C C J1 DO ...")
  // Note: keep "/" inside tokens so "DO/AL" and "AL/NP" stay intact.
  const tokens = trimmed
    .split(/[\s,，、;|]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const keyedPattern = /^(\d{1,2})[:=：.](.+)$/;
  const hasKeyed = tokens.some((t) => keyedPattern.test(t));

  if (hasKeyed) {
    for (const token of tokens) {
      const match = token.match(keyedPattern);
      if (!match) continue;
      const dayNum = Number(match[1]);
      if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > daysInMonth) continue;
      const code = normalizeShiftCode(match[2]);
      if (!code || code === '-' || code === '_' || code === 'NA') continue;
      if (!isKnownShiftCode(code, shiftDefs)) {
        unknownTokens.push(`${dayNum}日:${match[2]}`);
      } else {
        days[dayNum] = code;
      }
    }
    return finalizeSingleParse(days, unknownTokens);
  }

  tokens.slice(0, daysInMonth).forEach((token, idx) => {
    const dayNum = idx + 1;
    if (token === '-' || token === '_' || token === '空' || token.toUpperCase() === 'NA') return;
    const code = normalizeShiftCode(token);
    if (!isKnownShiftCode(code, shiftDefs)) {
      unknownTokens.push(`第${dayNum}日:${token}`);
    } else {
      days[dayNum] = code;
    }
  });

  return finalizeSingleParse(days, unknownTokens);
}

function finalizeSingleParse(days, unknownTokens) {
  const count = Object.keys(days).length;
  if (count === 0 && unknownTokens.length === 0) {
    return { ok: false, days: {}, unknownTokens: [], error: '未识别到有效班次' };
  }
  return {
    ok: count > 0,
    days,
    count,
    unknownTokens,
    error: count === 0 ? '所有班次代号均不在前厅班次表中' : ''
  };
}

// 批量同事名单解析：支持每行「姓名: C C J1 DO ...」（加 * 或 [名单] 标记为仅同班名单）
export function parseBatchRosterText(rawText, daysInMonth, shiftDefs) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, entries: [], warnings: [], error: '请先粘贴同事名单文本' };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries = [];
  const warnings = [];

  for (const line of lines) {
    const match = line.match(/^([^:：|\t]+?)[:：|\t]+(.+)$/);
    if (!match) {
      warnings.push(`跳过格式不符行：${line.slice(0, 18)}`);
      continue;
    }
    let rawName = match[1].trim();
    const rawShifts = match[2].trim();
    let role = 'primary';
    let showAlarms = false;

    if (rawName.endsWith('*') || rawName.includes('[名单]')) {
      role = 'roster';
      rawName = rawName.replace(/\*$/, '').replace(/\[名单\]/g, '').trim();
    } else if (rawName.includes('[闹钟]')) {
      showAlarms = true;
      rawName = rawName.replace(/\[闹钟\]/g, '').trim();
    }

    if (!rawName) continue;
    const parsed = parseShiftText(rawShifts, daysInMonth, shiftDefs);
    if (!parsed.ok) {
      warnings.push(`${rawName}：${parsed.error}`);
      continue;
    }
    if (parsed.unknownTokens.length > 0) {
      warnings.push(`${rawName} 忽略：${parsed.unknownTokens.slice(0, 3).join('、')}`);
    }
    entries.push({
      name: rawName.slice(0, 16),
      role,
      showAlarms,
      days: parsed.days,
      count: parsed.count
    });
  }

  if (entries.length === 0) {
    return {
      ok: false,
      entries: [],
      warnings,
      error: '未解析到有效行，请用「姓名: C C J1 DO ...」格式（每行一人）'
    };
  }

  return { ok: true, entries, warnings, error: '' };
}

export function createImageStageController(stageEl, imgEl) {
  const state = {
    scale: 1,
    x: 0,
    y: 0,
    pointers: new Map(),
    lastPanX: 0,
    lastPanY: 0,
    lastPinchDist: 0
  };

  function applyTransform() {
    imgEl.style.transform = `translate3d(${state.x}px, ${state.y}px, 0) scale(${state.scale})`;
  }

  function clampScale(next) {
    return Math.min(6, Math.max(0.6, next));
  }

  function reset() {
    state.scale = 1;
    state.x = 0;
    state.y = 0;
    applyTransform();
  }

  function zoomBy(factor) {
    state.scale = clampScale(state.scale * factor);
    applyTransform();
  }

  function getPinchDistance() {
    const pts = Array.from(state.pointers.values());
    if (pts.length < 2) return 0;
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return Math.hypot(dx, dy);
  }

  function onPointerDown(e) {
    if (e.target.closest('button')) return;
    stageEl.setPointerCapture?.(e.pointerId);
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (state.pointers.size === 1) {
      state.lastPanX = e.clientX;
      state.lastPanY = e.clientY;
    } else if (state.pointers.size === 2) {
      state.lastPinchDist = getPinchDistance();
    }
  }

  function onPointerMove(e) {
    if (!state.pointers.has(e.pointerId)) return;
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (state.pointers.size === 1) {
      const dx = e.clientX - state.lastPanX;
      const dy = e.clientY - state.lastPanY;
      state.x += dx;
      state.y += dy;
      state.lastPanX = e.clientX;
      state.lastPanY = e.clientY;
      applyTransform();
    } else if (state.pointers.size === 2) {
      const dist = getPinchDistance();
      if (state.lastPinchDist > 0 && dist > 0) {
        state.scale = clampScale(state.scale * (dist / state.lastPinchDist));
        applyTransform();
      }
      state.lastPinchDist = dist;
    }
  }

  function onPointerUp(e) {
    state.pointers.delete(e.pointerId);
    if (state.pointers.size === 1) {
      const remaining = Array.from(state.pointers.values())[0];
      state.lastPanX = remaining.x;
      state.lastPanY = remaining.y;
    }
    if (state.pointers.size < 2) {
      state.lastPinchDist = 0;
    }
  }

  function onWheel(e) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomBy(factor);
  }

  stageEl.addEventListener('pointerdown', onPointerDown);
  stageEl.addEventListener('pointermove', onPointerMove);
  stageEl.addEventListener('pointerup', onPointerUp);
  stageEl.addEventListener('pointercancel', onPointerUp);
  stageEl.addEventListener('wheel', onWheel, { passive: false });

  return {
    reset,
    zoomIn: () => zoomBy(1.25),
    zoomOut: () => zoomBy(0.8),
    getState: () => ({ scale: state.scale, x: state.x, y: state.y })
  };
}
