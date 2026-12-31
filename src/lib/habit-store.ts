import { useEffect, useMemo, useState } from 'react';
import { dateKey, parseDate, addDays, todayDate } from './dates';
import { writeJSON } from './prefs';
import { loadTimeLog } from './time-log';
import { HABIT_COURSES, Ledger, newLedger, normalizeLedger, mergeLedger, buildHistory, computeHabit, Vacation } from './habit';

// Storage side of the streak system. The rules are in habit.ts (pure);
// this file only reads the learner's own data on this device and keeps the
// small ledger next to it.
//
//   voca_habit            the ledger (rules over time, vacations, seen marks)
//   voca_habit_backup     copy of the ledger taken before a version change
//
// The old streak keys (<course>_study_dates) are still read and still
// written by the courses, untouched: an older version of the app keeps
// working on the same data, which is the rollback path.

export const HABIT_KEY = 'voca_habit';

var listeners: (() => void)[] = [];
var version = 0;
function notify() { version++; listeners.slice().forEach(function(f) { f(); }); }

function read(key: string) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function parse(raw: string | null) { try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }

var ledgerCache: { raw: string | null; value: Ledger | null } = { raw: undefined as any, value: null };
export function loadLedger(): Ledger | null {
  var raw = read(HABIT_KEY);
  if (raw !== ledgerCache.raw) ledgerCache = { raw: raw, value: normalizeLedger(parse(raw)) };
  return ledgerCache.value;
}
export function saveLedger(l: Ledger, quiet?: boolean) {
  var ok = writeJSON(HABIT_KEY, l);
  ledgerCache = { raw: read(HABIT_KEY), value: l };
  if (!quiet) notify();
  return ok;
}

function restFromPrefs(): number[] {
  var p = parse(read('vocab_prefs'));
  return p && Array.isArray(p.restDays) ? p.restDays.filter(function(n) { return n >= 0 && n <= 6; }) : [0];
}

// First run of this version on this device: note the day the new rule
// begins. Safe to call again: an existing ledger is returned as it is.
export function ensureLedger(todayKey?: string): Ledger {
  var l = loadLedger();
  if (l) return l;
  var day = todayKey || dateKey(todayDate());
  // Was today already a study day under the old rule, before this version ran?
  var earned = HABIT_COURSES.some(function(c) { var d = parse(read(c.datesKey)); return Array.isArray(d) && d.indexOf(day) !== -1; });
  l = newLedger(day, restFromPrefs(), earned);
  saveLedger(l, true);
  return l;
}

export function updateLedger(fn: (l: Ledger) => Ledger | null, quiet?: boolean) {
  var cur = ensureLedger(), next = fn(cur);
  if (next && next !== cur) saveLedger(next, quiet);
}

// ---- reading every course's history ---------------------------------------
var blobCache: Record<string, { raw: string | null; value: any }> = {};
function cached(key: string) {
  var raw = read(key), c = blobCache[key];
  if (!c || c.raw !== raw) c = blobCache[key] = { raw: raw, value: parse(raw) };
  return c.value;
}

export type Live = { id: string; progress?: any; exerciseProgress?: any };

function countExercisedOn(ex, day: string) {
  var n = 0;
  if (ex && typeof ex === 'object') for (var k in ex) if (ex[k] && ex[k].lastExercise === day) n++;
  return n;
}

// `live` is the course on screen: its React state is newer than storage.
export function loadHabit(live?: Live | null, now?: Date) {
  var today = dateKey(now || todayDate());
  var ledger = ensureLedger(today);
  var sources = [], legacy = { de: [] as string[], en: [] as string[] }, minutes: Record<string, number> = {};
  var exToday: Record<string, number> = {};
  HABIT_COURSES.forEach(function(c) {
    var mine = live && live.id === c.id ? live : null;
    var blob = cached(c.storageKey);
    sources.push({ id: c.id, progress: mine && mine.progress ? mine.progress : (blob && blob.progress) || {} });
    var dates = cached(c.datesKey);
    if (Array.isArray(dates)) legacy[c.lang] = legacy[c.lang].concat(dates.filter(function(d) { return typeof d === 'string'; }));
    legacy[c.lang] = legacy[c.lang].concat(ledger.keptLegacy[c.lang]);
    var n = countExercisedOn(mine && mine.exerciseProgress ? mine.exerciseProgress : cached(c.exKey), today);
    if (n > 0) exToday[c.id] = n;
    loadTimeLog(c.storageKey).forEach(function(s) { minutes[s.d] = (minutes[s.d] || 0) + s.ms; });
  });
  // Exercise answers are only datable while it is still that day, so today's
  // count is written down now (never lowered: an exercise answer has no Undo).
  var known = ledger.exDays[today] || {};
  if (Object.keys(exToday).some(function(id) { return exToday[id] > (known[id] || 0); })) {
    var exDays = Object.assign({}, ledger.exDays);
    exDays[today] = Object.assign({}, known);
    Object.keys(exToday).forEach(function(id) { exDays[today][id] = Math.max(exToday[id], known[id] || 0); });
    ledger = Object.assign({}, ledger, { exDays: exDays });
    saveLedger(ledger, true);
  }
  var history = buildHistory(sources, ledger.exDays);
  var habit = computeHabit({ ledger: ledger, history: history, legacy: legacy, today: today });
  return { ledger: ledger, history: history, habit: habit, minutes: minutes, today: today };
}
export type HabitData = ReturnType<typeof loadHabit>;

// React: recomputed when the course's progress changes, when another tab
// writes, when the ledger changes, and when the day turns over.
export function useHabit(live?: Live | null): HabitData {
  var [tick, setTick] = useState(0);
  useEffect(function() {
    var bump = function() { setTick(function(n) { return n + 1; }); };
    listeners.push(bump);
    var onStorage = function(e: StorageEvent) { if (!e.key || e.key === HABIT_KEY || /study_dates|german1500|schritte_a11|patterns_a1|english_/.test(e.key)) bump(); };
    window.addEventListener('storage', onStorage);
    var onVisible = function() { if (document.visibilityState === 'visible') bump(); };
    document.addEventListener('visibilitychange', onVisible);
    return function() {
      listeners = listeners.filter(function(f) { return f !== bump; });
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  var today = dateKey(todayDate());
  return useMemo(function() { return loadHabit(live); },
    [tick, today, live && live.id, live && live.progress, live && live.exerciseProgress]);
}

// ---- changes the learner makes ---------------------------------------------
// Rest days changed in Settings: the new rule starts today. Days already
// behind us keep the rule they were judged by.
export function noteRestDays(days: number[], todayKey?: string) {
  var today = todayKey || dateKey(todayDate());
  updateLedger(function(l) {
    var rest = l.rest.filter(function(r) { return r.from !== today; }).concat([{ from: today, days: days.slice() }]);
    return Object.assign({}, l, { rest: rest });
  });
}

// The day's main plan in one course is finished (or, after an Undo, no
// longer finished). Only today can be changed.
export function setPlanDone(courseId: string, done: boolean, todayKey?: string) {
  var today = todayKey || dateKey(todayDate());
  updateLedger(function(l) {
    var has = !!(l.planDone[today] && l.planDone[today][courseId]);
    if (has === done) return null;
    var planDone = Object.assign({}, l.planDone), day = Object.assign({}, planDone[today]);
    if (done) day[courseId] = 1; else delete day[courseId];
    if (Object.keys(day).length) planDone[today] = day; else delete planDone[today];
    return Object.assign({}, l, { planDone: planDone });
  });
}

// A vacation never reaches back: it starts today at the earliest.
export function addVacation(from: string, to: string, todayKey?: string): string | null {
  var today = todayKey || dateKey(todayDate());
  if (!from || !to) return 'Choose both dates.';
  if (from < today) return 'A break can start today at the earliest.';
  if (to < from) return 'The last day must be on or after the first day.';
  if (parseDate(to).getTime() - parseDate(from).getTime() > 60 * 86400000) return 'A break can be up to 60 days long.';
  var clash = ensureLedger().vacations.some(function(v) { return v.to >= today && from <= v.to && v.from <= to; });
  if (clash) return 'These dates overlap a break you already planned.';
  updateLedger(function(l) {
    var v: Vacation = { id: from + '_' + to + '_' + Date.now().toString(36), from: from, to: to, created: today };
    return Object.assign({}, l, { vacations: l.vacations.concat([v]) });
  });
  return null;
}
// Cancel a break that has not begun, or end a running one: yesterday becomes
// its last day, so today is an ordinary day again.
export function endVacation(id: string, todayKey?: string) {
  var today = todayKey || dateKey(todayDate());
  updateLedger(function(l) {
    var vacations = [];
    l.vacations.forEach(function(v) {
      if (v.id !== id) { vacations.push(v); return; }
      if (v.from >= today) return;
      vacations.push(Object.assign({}, v, { to: dateKey(addDays(parseDate(today), -1)) }));
    });
    return Object.assign({}, l, { vacations: vacations });
  });
}

export function markSeen(patch: Partial<Ledger['seen']>) {
  updateLedger(function(l) {
    var seen = Object.assign({}, l.seen, patch);
    if (patch.badges) seen.badges = Object.assign({}, l.seen.badges, patch.badges);
    return Object.assign({}, l, { seen: seen });
  });
}

// Backup / restore: the ledger travels with every course backup.
export function ledgerForBackup(): Ledger { return ensureLedger(); }
// `exact` puts a safety copy back as it was (undoing an import); otherwise the
// two are merged, so importing the same file twice changes nothing.
export function restoreLedger(incoming, exact?: boolean) {
  var theirs = normalizeLedger(incoming);
  if (!theirs) return;
  var mine = loadLedger();
  if (mine) writeJSON(HABIT_KEY + '_backup', mine);
  saveLedger(mine && !exact ? mergeLedger(mine, theirs) : theirs);
}

// Before a course is reset: write down the study days already earned, so
// clearing that course's history does not take them away (ST-07).
export function keepDaysBeforeReset(courseId: string) {
  var data = loadHabit(null), c = HABIT_COURSES.filter(function(x) { return x.id === courseId; })[0];
  if (!c) return;
  var dates = cached(c.datesKey);
  updateLedger(function(l) {
    var kept = Object.assign({}, l.kept);
    Object.keys(data.habit.days).forEach(function(d) { if (data.habit.days[d].status === 'done') kept[d] = 1; });
    if (data.habit.secured) kept[data.today] = 1;
    var kl = { de: l.keptLegacy.de.slice(), en: l.keptLegacy.en.slice() };
    if (Array.isArray(dates)) kl[c.lang] = Array.from(new Set(kl[c.lang].concat(dates.filter(function(d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d); })))).sort();
    return Object.assign({}, l, { kept: kept, keptLegacy: kl });
  });
}
