import { dateKey, parseDate } from './dates';

// Study-plan arithmetic (P0-01, P1-06). Pure: callers pass `today`, so tests
// can pin midnight, rest days and timezone changes.
//
// Vocabulary used across the app:
//   study day   a local calendar day that is not one of the learner's rest days
//   ended day   a study day strictly before today (today is still in progress)
//   behind      work planned for ENDED days that is not done yet. Today's own
//               lesson never counts as late — on day 1 nothing can be late.

export const DEFAULT_REST_DAYS = [0]; // Sunday, the app's long-standing default

export function normalizeRestDays(v): number[] {
  if (!Array.isArray(v)) return DEFAULT_REST_DAYS.slice();
  var out = v.filter(function(n) { return typeof n === 'number' && n >= 0 && n <= 6; });
  out = out.filter(function(n, i) { return out.indexOf(n) === i; });
  // Seven rest days would freeze the plan forever — keep at least one study day.
  return out.length >= 7 ? DEFAULT_REST_DAYS.slice() : out;
}

export function isRestDay(d: Date, restDays?: number[]) {
  return (restDays || DEFAULT_REST_DAYS).indexOf(d.getDay()) !== -1;
}

function startOfDay(d: Date) {
  var x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

// Study days in [from, to], both inclusive. 0 when to < from.
export function countStudyDays(from: Date, to: Date, restDays?: number[]) {
  var d = startOfDay(from), end = startOfDay(to), n = 0, guard = 0;
  while (d <= end && guard++ < 4000) {
    if (!isRestDay(d, restDays)) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

// ---- Pace -----------------------------------------------------------------
// 'group' is the plan every learner had before paces existed: one whole
// group (batch) of the course per study day. It stays the default so nobody's
// schedule moves until they choose a pace themselves.
// The per-day numbers for the three named paces are a starting hypothesis
// (see the product brief), not measured data — the UI labels time as an
// estimate until the learner's own timing is available (lib/time-log.ts).
export var PACES = {
  light:     { id: 'light',     label: 'Light',     perDay: 4,  time: '5\u201310 min' },
  regular:   { id: 'regular',   label: 'Regular',   perDay: 6,  time: '15\u201325 min' },
  intensive: { id: 'intensive', label: 'Intensive', perDay: 10, time: '30\u201360 min' },
};

export type Pace = {
  mode: 'group' | 'light' | 'regular' | 'intensive';
  // Day the pace took effect and how much was already done then, so a change
  // never rewrites the past ("you are suddenly 40 words behind").
  since?: string;
  base?: number;
  // "Just for today" override: {date, perDay}
  today?: { date: string; perDay: number } | null;
};

export function defaultPace(): Pace { return { mode: 'group' }; }

export function normalizePace(p): Pace {
  if (!p || typeof p !== 'object') return defaultPace();
  if (p.mode !== 'light' && p.mode !== 'regular' && p.mode !== 'intensive') return { mode: 'group' };
  return {
    mode: p.mode,
    since: typeof p.since === 'string' ? p.since : undefined,
    base: typeof p.base === 'number' ? p.base : 0,
    today: p.today && typeof p.today.perDay === 'number' ? p.today : null,
  };
}

// New items per study day for this pace. null = "one whole group".
export function pacePerDay(pace: Pace, todayKey?: string): number | null {
  if (pace.today && todayKey && pace.today.date === todayKey) return pace.today.perDay;
  if (pace.mode === 'group') return null;
  return PACES[pace.mode].perDay;
}

// The words of `batch` to introduce in one sitting: the not-yet-practised
// ones, in the course's own order (ids never change), capped at `perDay`.
// A leftover of one card is folded into the sitting rather than left alone.
export function nextLearnChunk(batch: number[], isDone: (wi: number) => boolean, perDay: number | null) {
  var todo = batch.filter(function(wi) { return !isDone(wi); });
  if (!todo.length) todo = batch.slice(); // whole group already seen: re-learn it as a set
  if (perDay === null || todo.length <= perDay + 1) return todo;
  return todo.slice(0, perDay);
}

export type PlanInput = {
  startDate: Date;
  today: Date;
  restDays?: number[];
  pace: Pace;
  groupsDone: number; groupsTotal: number;
  itemsDone: number; itemsTotal: number;
};

export function planStatus(o: PlanInput) {
  var today = startOfDay(o.today), start = startOfDay(o.startDate);
  var todayKey = dateKey(today);
  var unit = o.pace.mode === 'group' ? 'group' : 'item';
  var perDay = unit === 'group' ? 1 : (PACES[o.pace.mode].perDay);
  var done = unit === 'group' ? o.groupsDone : o.itemsDone;
  var total = unit === 'group' ? o.groupsTotal : o.itemsTotal;
  var restToday = isRestDay(today, o.restDays);

  var base = { unit: unit, perDay: perDay, restToday: restToday, startsOn: start, done: done, total: total,
    behindBy: 0, aheadBy: 0, expected: 0, todayQuota: 0, todayDone: false, dayNumber: 0 };

  if (today < start) return Object.assign(base, { state: 'future' });
  if (total > 0 && done >= total) return Object.assign(base, { state: 'finished' });

  // The pace anchor never predates the start date.
  var anchor = start, baseDone = 0;
  if (o.pace.mode !== 'group' && o.pace.since) {
    var since = startOfDay(parseDate(o.pace.since));
    if (since > start) anchor = since;
    baseDone = o.pace.base || 0;
  }
  var yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  var ended = today > anchor ? countStudyDays(anchor, yesterday, o.restDays) : 0;
  var remainingAtAnchor = Math.max(0, total - baseDone);
  var expected = Math.min(ended * perDay, remainingAtAnchor);
  var doneSince = Math.max(0, done - baseDone);
  var todayPerDay = pacePerDay(o.pace, todayKey);
  var quota = restToday ? 0 : Math.min(unit === 'group' ? 1 : (todayPerDay || perDay), Math.max(0, remainingAtAnchor - expected));

  var behindBy = Math.max(0, expected - doneSince);
  var surplus = doneSince - expected;
  var todayDone = behindBy === 0 && quota > 0 && surplus >= quota;
  var aheadBy = Math.max(0, surplus - quota);
  var dayNumber = countStudyDays(start, today, o.restDays);

  var state = behindBy > 0 ? 'behind' : aheadBy > 0 ? 'ahead' : 'on_track';
  // First lesson: nothing done yet and no study day has ended since the start.
  if (done === 0 && countStudyDays(start, yesterday, o.restDays) === 0) state = 'first';

  return Object.assign(base, { state: state, behindBy: behindBy, aheadBy: aheadBy, expected: expected,
    todayQuota: quota, todayDone: todayDone, dayNumber: dayNumber });
}

// First study day on or after `from`.
export function nextStudyDate(from: Date, restDays?: number[]) {
  var d = startOfDay(from), guard = 0;
  while (isRestDay(d, restDays) && guard++ < 8) d.setDate(d.getDate() + 1);
  return d;
}

// Day the last new item would be introduced at `itemsPerDay`, starting today.
// A projection, not a promise — callers label it "about".
export function projectFinish(today: Date, remainingItems: number, itemsPerDay: number, restDays?: number[]) {
  if (remainingItems <= 0 || !(itemsPerDay > 0)) return null;
  var daysNeeded = Math.ceil(remainingItems / itemsPerDay);
  var d = startOfDay(today), guard = 0;
  while (guard++ < 6000) {
    if (!isRestDay(d, restDays)) { daysNeeded--; if (daysNeeded <= 0) return d; }
    d.setDate(d.getDate() + 1);
  }
  return null;
}

// Monday of the calendar week containing `d` (weeks run Mon–Sun in the app).
export function weekStart(d: Date) {
  var x = startOfDay(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
export function weekKey(d: Date) { return dateKey(weekStart(d)); }
