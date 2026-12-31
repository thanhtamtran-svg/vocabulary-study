import { dateKey, parseDate, addDays } from './dates';
import { getMemoryStage } from './memory-stages';

// Streak and daily-habit rules (ST-01 … ST-18). ONE source for every screen:
// Courses, Today, Progress, the session summary, the calendar and the
// reminder snapshot all read computeHabit().
//
// Nothing here stores a streak number. The streak, the Freeze balance, the
// badges and the calendar are REPLAYED from the learning history that the
// app already keeps (one review record per answer, with its local date).
// That is why the usual ways a counter goes wrong cannot happen:
//   - reload / several tabs: replaying twice gives the same answer;
//   - Undo: the record is gone, so the day is re-judged at once;
//   - two devices: histories merge as sets of records, numbers are never added;
//   - offline data arriving late: the day is re-judged and a Freeze that was
//     spent on it comes back on its own.
//
// Days are LOCAL calendar days: a record carries the date the learner's
// device showed when they answered. A session that crosses midnight puts
// each answer on its own day. Changing time zone or daylight saving never
// rewrites a stored date.

export const HABIT_VERSION = 1;
export const THRESHOLD = 15;                       // points that secure a day
export const POINTS = { word: 3, sentence: 5 };
export const START_FREEZES = 1;
export const MAX_FREEZES = 3;
export const FREEZE_EVERY = 7;                     // real study days per Freeze

export var MILESTONES: [number, string][] = [
  [1, 'First Step'], [3, 'Getting Started'], [7, 'One Week'], [14, 'Finding Your Rhythm'],
  [21, 'Showing Up'], [30, 'One Month'], [50, 'Halfway to 100'], [75, 'Going Strong'],
  [100, 'Century Club'], [180, 'Half a Year'], [365, 'A Year of Learning'],
];
// The milestone after n days. Past one year it keeps going every 100 days.
export function milestoneAfter(n: number) {
  for (var i = 0; i < MILESTONES.length; i++) if (MILESTONES[i][0] > n) return { days: MILESTONES[i][0], name: MILESTONES[i][1] };
  var next = (Math.floor(n / 100) + 1) * 100;
  return { days: next, name: next + ' Days' };
}

export type HabitCourse = { id: string; lang: 'de' | 'en'; unit: 'word' | 'sentence'; storageKey: string;
  datesKey: string; exKey: string; name: string };
export var HABIT_COURSES: HabitCourse[] = [
  { id: 'german', lang: 'de', unit: 'word', storageKey: 'german1500', datesKey: 'vocab_study_dates', exKey: 'vocab_exercise_progress', name: 'German Vocabulary' },
  { id: 'german_a11', lang: 'de', unit: 'word', storageKey: 'schritte_a11', datesKey: 'schritte_a11_study_dates', exKey: 'schritte_a11_exercise_progress', name: 'Schritte A1' },
  { id: 'german_patterns', lang: 'de', unit: 'sentence', storageKey: 'patterns_a1', datesKey: 'patterns_a1_study_dates', exKey: 'patterns_a1_exercise_progress', name: 'H\u00F6ren & Sprechen A1' },
  { id: 'english', lang: 'en', unit: 'word', storageKey: 'english_ielts', datesKey: 'english_study_dates', exKey: 'english_exercise_progress', name: 'IELTS Speaking' },
];
export var LANG_NAMES = { de: 'German', en: 'English' };
export function habitCourse(id: string) { return HABIT_COURSES.filter(function(c) { return c.id === id; })[0] || null; }

// ---- what is kept next to the history ------------------------------------
// Only things the history cannot tell: when the new rules began on this
// device, the rest-day rule over time, vacations, which day plans were
// completed, and what has already been shown to the learner.
export type Vacation = { id: string; from: string; to: string; created: string };
export type Ledger = {
  v: number;
  cutover: string;                                  // first day judged by the points rule
  // Had the old rule ALREADY recorded the cutover day when this version first
  // ran? Only then is that day kept as earned. Without this, any single answer
  // on the update day kept the day, and an Undo could not take it back
  // (review 2026-12-31, finding 01). Absent in ledgers made before this field:
  // those keep the earlier, more generous reading for their one cutover day.
  cutoverEarned?: boolean;
  legacyRest: number[];                             // rest days in force before the cutover
  rest: { from: string; days: number[] }[];         // rest-day rule, by effective date
  vacations: Vacation[];
  planDone: Record<string, Record<string, 1>>;      // date -> course -> the day's main plan was finished
  exDays: Record<string, Record<string, number>>;   // date -> course -> exercise items answered
  // Study days already earned when a course was reset on this device: the
  // reset clears that course's history, never the days the learner showed up.
  kept: Record<string, 1>;
  keptLegacy: { de: string[]; en: string[] };
  seen: { secured?: string; badges?: Record<string, string>; awards?: number; ack?: string; hourTip?: string };
};

export function newLedger(todayKey: string, restDays: number[], cutoverEarned?: boolean): Ledger {
  return { v: HABIT_VERSION, cutover: todayKey, cutoverEarned: !!cutoverEarned, legacyRest: (restDays || [0]).slice(),
    rest: [{ from: todayKey, days: (restDays || [0]).slice() }], vacations: [], planDone: {}, exDays: {}, kept: {}, keptLegacy: { de: [], en: [] }, seen: {} };
}

export function normalizeLedger(x): Ledger | null {
  if (!x || typeof x !== 'object' || typeof x.cutover !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.cutover)) return null;
  var days = function(v) { return Array.isArray(v) ? v.filter(function(n) { return n >= 0 && n <= 6; }) : [0]; };
  var obj = function(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  var isDate = function(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); };
  return {
    v: HABIT_VERSION, cutover: x.cutover, cutoverEarned: typeof x.cutoverEarned === 'boolean' ? x.cutoverEarned : undefined, legacyRest: days(x.legacyRest),
    rest: (Array.isArray(x.rest) ? x.rest : []).filter(function(r) { return r && isDate(r.from); })
      .map(function(r) { return { from: r.from, days: days(r.days) }; })
      .sort(function(a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; }),
    vacations: (Array.isArray(x.vacations) ? x.vacations : []).filter(function(v) { return v && isDate(v.from) && isDate(v.to) && v.to >= v.from; })
      .map(function(v) { return { id: String(v.id || v.from + '_' + v.to), from: v.from, to: v.to, created: isDate(v.created) ? v.created : v.from }; }),
    planDone: obj(x.planDone), exDays: obj(x.exDays), seen: obj(x.seen), kept: obj(x.kept),
    keptLegacy: { de: (obj(x.keptLegacy).de || []).filter(isDate), en: (obj(x.keptLegacy).en || []).filter(isDate) },
  };
}

// Two copies of the ledger (a backup, another tab) become one. Nothing is
// added up: dates are unioned, counters take the larger value, and the
// earlier cutover wins so no day is judged twice by different rules.
export function mergeLedger(a: Ledger, b: Ledger | null): Ledger {
  if (!b) return a;
  var out = normalizeLedger(JSON.parse(JSON.stringify(a)));
  var first = b.cutover < a.cutover ? b : a;
  out.cutover = first.cutover; out.cutoverEarned = first.cutoverEarned; out.legacyRest = first.legacyRest.slice();
  var restSeen = {};
  out.rest = a.rest.concat(b.rest).filter(function(r) {
    var k = r.from + ':' + r.days.join(','); if (restSeen[k]) return false; restSeen[k] = 1; return true;
  }).sort(function(x, y) { return x.from < y.from ? -1 : x.from > y.from ? 1 : 0; });
  var vac = {};
  a.vacations.concat(b.vacations).forEach(function(v) { if (!vac[v.id] || v.to < vac[v.id].to) vac[v.id] = v; });
  out.vacations = Object.keys(vac).map(function(k) { return vac[k]; });
  Object.keys(b.planDone).forEach(function(d) { out.planDone[d] = Object.assign({}, b.planDone[d], out.planDone[d]); });
  Object.keys(b.exDays).forEach(function(d) {
    var mine = out.exDays[d] = Object.assign({}, out.exDays[d]);
    Object.keys(b.exDays[d]).forEach(function(c) { mine[c] = Math.max(mine[c] || 0, b.exDays[d][c] || 0); });
  });
  out.kept = Object.assign({}, b.kept, a.kept);
  out.keptLegacy = { de: Array.from(new Set(a.keptLegacy.de.concat(b.keptLegacy.de))).sort(), en: Array.from(new Set(a.keptLegacy.en.concat(b.keptLegacy.en))).sort() };
  var sa = a.seen || {}, sb = b.seen || {};
  var later = function(x, y) { return !x ? y : !y ? x : (x > y ? x : y); };
  out.seen = { secured: later(sa.secured, sb.secured), ack: later(sa.ack, sb.ack), hourTip: later(sa.hourTip, sb.hourTip),
    awards: Math.max(sa.awards || 0, sb.awards || 0), badges: Object.assign({}, sb.badges, sa.badges) };
  return out;
}

export function restDaysOn(l: Ledger, day: string): number[] {
  var days = l.legacyRest;
  for (var i = 0; i < l.rest.length; i++) if (l.rest[i].from <= day) days = l.rest[i].days;
  return days;
}
export function vacationOn(l: Ledger, day: string): Vacation | null {
  for (var i = 0; i < l.vacations.length; i++) if (l.vacations[i].from <= day && day <= l.vacations[i].to) return l.vacations[i];
  return null;
}

// ---- learning history -> days --------------------------------------------
export type CourseDay = { items: number; pts: number; learn: number; review: number; practice: number; exercise: number };
export type DayAgg = { pts: { de: number; en: number }; courses: Record<string, CourseDay>;
  skills: Record<string, number>; ats: number[] };
export type Mark = { date: string; course: string; key: string };
export type History = { days: Record<string, DayAgg>; news: Mark[]; mastered: Mark[]; recovered: Mark[] };

function emptyCourseDay(): CourseDay { return { items: 0, pts: 0, learn: 0, review: 0, practice: 0, exercise: 0 }; }

// One pass over every course's progress. A day's points count each
// (language, item, skill) once: answering the same word again in the same
// skill is kept in the history but does not multiply the points. A sentence
// practised in Listen and in Speak counts for both skills. A word that two
// German courses share counts once.
export function buildHistory(sources: { id: string; progress: any }[], exDays?: Ledger['exDays']): History {
  var days: Record<string, DayAgg> = {}, seen: Record<string, 1> = {};
  var news: Mark[] = [], mastered: Mark[] = [], recovered: Mark[] = [];
  function day(d: string) {
    return days[d] || (days[d] = { pts: { de: 0, en: 0 }, courses: {}, skills: {}, ats: [] });
  }
  sources.forEach(function(src) {
    var c = habitCourse(src.id), p = src.progress || {};
    if (!c) return;
    var per = POINTS[c.unit];
    Object.keys(p).forEach(function(key) {
      var wp = p[key];
      if (!wp || !Array.isArray(wp.reviews)) return;
      var undone = wp.undone || [];
      var sched = [];
      wp.reviews.forEach(function(r) {
        if (!r || typeof r.date !== 'string' || (r.rid && undone.indexOf(r.rid) !== -1)) return;
        var d = day(r.date), cd = d.courses[c.id] || (d.courses[c.id] = emptyCourseDay());
        var type = r.type === 'learn' || r.type === 'review' ? r.type : 'practice';
        cd[type]++;
        if (type !== 'practice') sched.push(r);
        var skill = c.unit === 'sentence' ? (r.skill || 'unknown') : 'word';
        if (c.unit === 'sentence') d.skills[skill] = (d.skills[skill] || 0) + 1;
        if (typeof r.at === 'number') d.ats.push(r.at);
        var id = r.date + '|' + c.lang + '|' + c.unit + '|' + key + '|' + skill;
        if (seen[id]) return;
        seen[id] = 1;
        cd.items++; cd.pts += per; d.pts[c.lang] += per;
      });
      if (!sched.length) return;
      sched.sort(function(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0); });
      news.push({ date: sched[0].date, course: c.id, key: key });
      for (var i = 1; i < sched.length; i++) {
        if (sched[i - 1].conf === 1 && sched[i].conf >= 3 && sched[i].date > sched[i - 1].date) {
          recovered.push({ date: sched[i].date, course: c.id, key: key });
        }
      }
      // When did it first reach Mastered? Asked of the real stage function,
      // on the history as it stood after each scheduled answer.
      if (wp.learned && getMemoryStage(wp) === 5) {
        for (var n = 1; n <= sched.length; n++) {
          if (getMemoryStage({ learned: true, reviews: sched.slice(0, n), exerciseCorrect: wp.exerciseCorrect }) === 5) {
            mastered.push({ date: sched[n - 1].date, course: c.id, key: key });
            break;
          }
        }
      }
    });
  });
  // Exercise answers (fill-in, listening…): counted per day while that day
  // is "today", because the exercise store only remembers the latest date.
  Object.keys(exDays || {}).forEach(function(d) {
    Object.keys(exDays[d] || {}).forEach(function(id) {
      var c = habitCourse(id), n = exDays[d][id] || 0;
      if (!c || !(n > 0)) return;
      var dd = day(d), cd = dd.courses[id] || (dd.courses[id] = emptyCourseDay());
      cd.exercise += n; cd.items += n; cd.pts += n * POINTS[c.unit]; dd.pts[c.lang] += n * POINTS[c.unit];
    });
  });
  return { days: days, news: news, mastered: mastered, recovered: recovered };
}

// ---- streaks from before the points rule ----------------------------------
// The rule every existing streak was built under (lib/streak.ts): rest days
// never count as missed, and up to three missed days in a row keep the run.
function isRestDate(d: Date, rest: number[]) { return rest.indexOf(d.getDay()) !== -1; }
function missedBetween(fromKey: string, toKey: string, rest: number[]) {  // exclusive both ends
  var n = 0, d = addDays(parseDate(fromKey), 1), end = parseDate(toKey);
  while (d < end) { if (!isRestDate(d, rest)) n++; d = addDays(d, 1); }
  return n;
}
export function legacyRuns(dates: string[], rest: number[], cutover: string) {
  var sorted = Array.from(new Set(dates.filter(function(d) { return d < cutover; }))).sort();
  var runs: { start: string; end: string; length: number }[] = [];
  sorted.forEach(function(d) {
    var last = runs[runs.length - 1];
    if (last && missedBetween(last.end, d, rest) <= 3) { last.end = d; last.length++; }
    else runs.push({ start: d, end: d, length: 1 });
  });
  var tail = runs[runs.length - 1];
  var alive = !!tail && missedBetween(tail.end, cutover, rest) <= 3;
  return { runs: runs, alive: alive, days: sorted };
}

// ---- the replay -----------------------------------------------------------
export type DayStatus = 'done' | 'protected' | 'rest' | 'vacation' | 'missed' | 'none' | 'today' | 'future' | 'legacy';
export type DayInfo = { date: string; status: DayStatus; pts: number; partial: boolean; plan: boolean; why?: 'points' | 'plan' | 'kept' | 'earlier' | null };
export type HabitLog = { date: string; kind: 'freeze-used' | 'freeze-earned' | 'freeze-full' | 'ended' | 'badge'; value?: number };
export type Badge = { days: number; name: string; on: string | null; carried: boolean };

export function dayPoints(a: DayAgg | undefined) { return a ? a.pts.de + a.pts.en : 0; }

export function computeHabit(o: { ledger: Ledger; history: History; legacy: { de: string[]; en: string[] }; today: string }) {
  var l = o.ledger, hist = o.history, today = o.today;
  var legacyAll = o.legacy.de.concat(o.legacy.en);
  var old = legacyRuns(legacyAll, l.legacyRest, l.cutover);
  var legacySet = {};
  old.days.forEach(function(d) { legacySet[d] = 1; });
  // Only someone who already had a history under the old rule needs the
  // update day judged by it. A new learner starts on the points rule.
  var cutoverLegacy = old.days.length > 0 && legacyAll.indexOf(l.cutover) !== -1 && l.cutoverEarned !== false;
  var aliveRun = old.alive ? old.runs[old.runs.length - 1] : null;

  var streak = aliveRun ? aliveRun.length : 0;
  var streakStart: string | null = aliveRun ? aliveRun.start : null;
  var carried = streak;
  var past = old.runs.filter(function(r) { return r !== aliveRun; }).map(function(r) { return { start: r.start, end: r.end, length: r.length, legacy: true }; });
  var longest = old.runs.reduce(function(m, r) { return Math.max(m, r.length); }, 0);
  var freezes = START_FREEZES, real = 0;
  var lastDone: string | null = aliveRun ? aliveRun.end : null;
  var log: HabitLog[] = [];
  var days: Record<string, DayInfo> = {};
  var badges: Record<number, Badge> = {};
  MILESTONES.forEach(function(m) { if (m[0] <= longest) badges[m[0]] = { days: m[0], name: m[1], on: null, carried: true }; });

  // Per language: the same run, counting only that language's own days.
  var lang = { de: { current: 0, total: 0 }, en: { current: 0, total: 0 } };
  (['de', 'en'] as const).forEach(function(k) {
    var mine = Array.from(new Set(o.legacy[k].filter(function(d) { return d < l.cutover; })));
    lang[k].total = mine.length;
    if (aliveRun) lang[k].current = mine.filter(function(d) { return d >= aliveRun.start; }).length;
  });

  var end = today < l.cutover ? l.cutover : today;
  for (var d = parseDate(l.cutover); dateKey(d) <= end; d = addDays(d, 1)) {
    var k = dateKey(d), a = hist.days[k], pts = dayPoints(a);
    var planDone = !!(l.planDone[k] && Object.keys(l.planDone[k]).length) && pts > 0;
    // The day the update arrives is still judged by the old rule (any
    // answer keeps the day), so nobody loses a day they had already earned.
    var qualified = pts >= THRESHOLD || planDone || (k === l.cutover && cutoverLegacy) || !!l.kept[k];
    // Why the day counts, so every screen can say it in the same words.
    var why = !qualified ? null : pts >= THRESHOLD ? 'points' : planDone ? 'plan' : l.kept[k] ? 'kept' : 'earlier';
    var info: DayInfo = { date: k, status: 'none', pts: pts, partial: pts > 0 && !qualified, plan: planDone, why: why as DayInfo['why'] };
    if (qualified) {
      streak++; real++;
      if (streak === 1) streakStart = k;
      lastDone = k;
      info.status = 'done';
      (['de', 'en'] as const).forEach(function(g) {
        var own = (a ? a.pts[g] : 0) >= THRESHOLD || HABIT_COURSES.some(function(c) { return c.lang === g && l.planDone[k] && l.planDone[k][c.id]; });
        if (own) { lang[g].current++; lang[g].total++; }
      });
      if (real % FREEZE_EVERY === 0) {
        if (freezes < MAX_FREEZES) { freezes++; log.push({ date: k, kind: 'freeze-earned', value: freezes }); }
        else log.push({ date: k, kind: 'freeze-full' });
      }
      var crossed = MILESTONES.filter(function(m) { return m[0] === streak; })[0];
      if (crossed && !badges[crossed[0]]) {
        badges[crossed[0]] = { days: crossed[0], name: crossed[1], on: k, carried: false };
        log.push({ date: k, kind: 'badge', value: crossed[0] });
      }
      if (streak > longest) longest = streak;
    } else if (k === today) {
      info.status = 'today';                       // the day is not over: nothing is spent
    } else if (vacationOn(l, k)) {
      info.status = 'vacation';
    } else if (isRestDate(d, restDaysOn(l, k))) {
      info.status = 'rest';
    } else if (streak > 0) {
      if (freezes > 0) { freezes--; info.status = 'protected'; log.push({ date: k, kind: 'freeze-used', value: freezes }); }
      else {
        past.push({ start: streakStart, end: lastDone || k, length: streak, legacy: false });
        log.push({ date: k, kind: 'ended', value: streak });
        streak = 0; streakStart = null; lang.de.current = 0; lang.en.current = 0;
        info.status = 'missed';
      }
    }
    days[k] = info;
  }

  var t = days[today] || { date: today, status: 'today', pts: 0, partial: false, plan: false } as DayInfo;
  var secured = t.status === 'done';
  var next = milestoneAfter(streak);
  return {
    today: today, cutover: l.cutover, streak: streak, streakStart: streakStart, carried: carried,
    secured: secured, pts: t.pts, need: secured ? 0 : Math.max(0, THRESHOLD - t.pts),
    freezes: freezes, realDays: real, nextFreezeIn: freezes < MAX_FREEZES ? FREEZE_EVERY - (real % FREEZE_EVERY) : null,
    longest: longest, totalDays: old.days.length + real,
    past: past, log: log, days: days, legacySet: legacySet, lang: lang,
    badges: Object.keys(badges).map(function(n) { return badges[n]; }).sort(function(x, y) { return x.days - y.days; }),
    nextMilestone: { days: next.days, name: next.name, left: next.days - streak },
    restToday: isRestDate(parseDate(today), restDaysOn(l, today)) && !vacationOn(l, today),
    vacationToday: vacationOn(l, today),
  };
}
export type Habit = ReturnType<typeof computeHabit>;

// What a calendar cell shows for any date, including before the cutover.
export function statusOf(h: Habit, l: Ledger, day: string): DayStatus {
  if (day > h.today) return vacationOn(l, day) ? 'vacation' : isRestDate(parseDate(day), restDaysOn(l, day)) ? 'rest' : 'future';
  if (h.days[day]) return h.days[day].status;
  if (h.legacySet[day]) return 'legacy';
  return 'none';                                   // before the app kept this data: never "missed"
}

// "1 more word", "2 more sentences": the action still missing, in the unit
// of the course on screen, always rounded up.
export function missingItems(need: number, unit: 'word' | 'sentence') { return Math.ceil(Math.max(0, need) / POINTS[unit]); }

// What happened while the learner was away, as ONE message (ST-12).
export function welcomeBack(h: Habit, ack: string | undefined) {
  if (h.secured) return null;
  // Only what happened since the learner last studied: news about an older
  // gap they have already come back from is not repeated.
  var lastStudy = Object.keys(h.days).filter(function(d) { return d < h.today && h.days[d].status === 'done'; }).sort().pop() || '';
  var floor = ack && ack > lastStudy ? ack : lastStudy;
  var since = h.log.filter(function(e) { return !floor || e.date > floor; });
  var ended = since.filter(function(e) { return e.kind === 'ended'; }).pop();
  if (ended && h.streak === 0) return { kind: 'ended' as const, length: ended.value, longest: h.longest, total: h.totalDays, date: ended.date };
  var used = since.filter(function(e) { return e.kind === 'freeze-used'; });
  if (used.length && h.streak > 0) return { kind: 'protected' as const, used: used.length, left: h.freezes, streak: h.streak, date: used[used.length - 1].date };
  return null;
}

// Everything that became true since the learner was last told (ST-10): one
// combined message for the end-of-session screen, never repeated.
export function freshNews(h: Habit, seen: Ledger['seen']) {
  var s = seen || {};
  var badgeSeen = s.badges || {};
  var badge = h.badges.filter(function(b) { return !b.carried && b.on === h.today && !badgeSeen[b.days]; }).pop() || null;
  var earned = h.log.filter(function(e) { return e.kind === 'freeze-earned'; }).length;
  var freeze = h.log.some(function(e) { return e.kind === 'freeze-earned' && e.date === h.today; }) && earned > (s.awards || 0);
  return { secured: h.secured && s.secured !== h.today, badge: badge, freeze: freeze, earned: earned };
}

// ---- recaps (week / month / year share one definition) --------------------
export function recap(h: Habit, hist: History, minutes: Record<string, number>, from: string, to: string, course?: string) {
  var inRange = function(d: string) { return d >= from && d <= to; };
  var inCourse = function(m: Mark) { return inRange(m.date) && (!course || m.course === course); };
  var studyDays = 0, run = 0, longestRun = 0, ms = 0, learn = 0, review = 0, practice = 0, exercise = 0, activeDays = 0;
  var skills: Record<string, number> = {};
  for (var d = parseDate(from); dateKey(d) <= to && dateKey(d) <= h.today; d = addDays(d, 1)) {
    var k = dateKey(d), st = h.days[k] ? h.days[k].status : (h.legacySet[k] ? 'legacy' : 'none');
    if (st === 'done' || st === 'legacy') { studyDays++; run++; if (run > longestRun) longestRun = run; }
    else if (st === 'missed' || (st === 'none' && k >= h.cutover)) run = 0;
    ms += minutes[k] || 0;
    var a = hist.days[k];
    if (!a) continue;
    var any = false;
    Object.keys(a.courses).forEach(function(id) {
      if (course && id !== course) return;
      var c = a.courses[id]; any = true;
      review += c.review; practice += c.practice; exercise += c.exercise; learn += c.learn;
    });
    if (any) activeDays++;
    if (!course || course === 'german_patterns') Object.keys(a.skills).forEach(function(s) { skills[s] = (skills[s] || 0) + a.skills[s]; });
  }
  var uniq = function(list: Mark[]) { var s = {}; list.filter(inCourse).forEach(function(m) { s[m.course + '|' + m.key] = 1; }); return Object.keys(s).length; };
  return {
    from: from, to: to, studyDays: studyDays, activeDays: activeDays, longestRun: longestRun, ms: ms,
    newItems: uniq(hist.news), reviews: review, practice: practice, exercise: exercise,
    mastered: uniq(hist.mastered), recovered: uniq(hist.recovered), skills: skills,
    badges: h.badges.filter(function(b) { return b.on && inRange(b.on); }),
    ongoing: to >= h.today,
  };
}

// The hour the learner usually studies, from the times of real answers
// (ST-16). Needs study on at least `minDays` different days in the window;
// vacation days are left out. Returns null when there is not enough to say.
export function usualHour(hist: History, l: Ledger, today: string, minDays?: number, windowDays?: number) {
  var need = minDays || 7, span = windowDays || 28;
  var from = dateKey(addDays(parseDate(today), -span));
  var hours: number[] = [];
  Object.keys(hist.days).forEach(function(d) {
    if (d <= from || d > today || vacationOn(l, d)) return;
    var ats = hist.days[d].ats;
    if (!ats.length) return;
    hours.push(new Date(Math.min.apply(null, ats)).getHours());   // when that day's study began
  });
  if (hours.length < need) return null;
  hours.sort(function(a, b) { return a - b; });
  return { hour: hours[Math.floor(hours.length / 2)], days: hours.length };
}
