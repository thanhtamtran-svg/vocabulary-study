import { writeJSON } from './prefs';

// Active study time, measured on this device only (P2-03).
//
// What counts: the time between a card appearing and its rating, while the
// tab is visible. What does not: time with the tab in the background, and
// anything beyond IDLE_CAP_MS on one card (the learner walked away).
// One sample is stored per finished or abandoned sitting.

export const IDLE_CAP_MS = 90 * 1000;
var MAX_SAMPLES = 200;

export type TimeSample = { d: string; k: string; n: number; ms: number };

// Labelled guesses used until the learner has enough samples of their own.
// These are assumptions (no measurement behind them) and are always shown
// with the word "estimate".
export var DEFAULT_SEC_PER_ITEM = { learn: 40, review: 15, speak: 30, practice: 20 };
// Enough data = at least this many sittings AND items for that kind.
export var MIN_SESSIONS = 3;
export var MIN_ITEMS = 15;

export function timeLogKey(storageKey: string) { return storageKey + '_timelog'; }

export function loadTimeLog(storageKey: string): TimeSample[] {
  try {
    var raw = JSON.parse(localStorage.getItem(timeLogKey(storageKey)) || '[]');
    return Array.isArray(raw) ? raw.filter(function(s) { return s && s.n > 0 && s.ms >= 0; }) : [];
  } catch (e) { return []; }
}

export function appendTimeSample(storageKey: string, sample: TimeSample) {
  if (!sample || !(sample.n > 0) || !(sample.ms > 0)) return;
  var log = loadTimeLog(storageKey).concat([sample]).slice(-MAX_SAMPLES);
  writeJSON(timeLogKey(storageKey), log);
}

function median(xs: number[]) {
  var s = xs.slice().sort(function(a, b) { return a - b; });
  if (!s.length) return 0;
  var m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Seconds per item for `kind`. The MEDIAN of per-sitting averages over the
// last 20 sittings, so one unusually slow or fast sitting barely moves it.
export function secPerItem(log: TimeSample[], kind: string) {
  var mine = log.filter(function(s) { return s.k === kind; }).slice(-20);
  var items = mine.reduce(function(a, s) { return a + s.n; }, 0);
  if (mine.length >= MIN_SESSIONS && items >= MIN_ITEMS) {
    var sec = median(mine.map(function(s) { return s.ms / 1000 / s.n; }));
    return { sec: Math.max(3, sec), measured: true, sessions: mine.length };
  }
  return { sec: DEFAULT_SEC_PER_ITEM[kind] || 20, measured: false, sessions: mine.length };
}

// Estimated minutes for today's work. `measured` is true only when BOTH parts
// that contribute are based on the learner's own timing.
export function estimateMinutes(log: TimeSample[], counts: { learn: number; review: number }, learnKind?: string) {
  var l = secPerItem(log, learnKind || 'learn'), r = secPerItem(log, 'review');
  var sec = counts.learn * l.sec + counts.review * r.sec;
  var measured = (counts.learn === 0 || l.measured) && (counts.review === 0 || r.measured);
  return { minutes: Math.max(sec > 0 ? 1 : 0, Math.round(sec / 60)), measured: measured,
    learnSec: l.sec, reviewSec: r.sec };
}

// Minutes of active time on each of the given day keys.
export function minutesByDay(log: TimeSample[], dayKeys: string[]) {
  var by = {};
  log.forEach(function(s) { by[s.d] = (by[s.d] || 0) + s.ms; });
  return dayKeys.map(function(d) { return Math.round((by[d] || 0) / 60000); });
}

// When today's reviews alone already fill the learner's usual time, suggest
// the lighter option. Thresholds: reviews >= 80% of the daily budget, or
// the whole plan >= 150% of it. Budget = median of the last 10 active days;
// no suggestion until 5 days exist.
export function loadAdvice(log: TimeSample[], estimate: { minutes: number }, reviewMinutes: number) {
  var perDay = {};
  log.forEach(function(s) { perDay[s.d] = (perDay[s.d] || 0) + s.ms; });
  var days = Object.keys(perDay).sort().slice(-10);
  if (days.length < 5) return null;
  var budget = median(days.map(function(d) { return perDay[d] / 60000; }));
  if (budget < 2) return null;
  if (reviewMinutes >= budget * 0.8) return { kind: 'reviews_only', budget: Math.round(budget) };
  if (estimate.minutes >= budget * 1.5) return { kind: 'lighter', budget: Math.round(budget) };
  return null;
}
