import { dateKey, addDays } from './dates';
import { sweepUndone } from './undone';
import { getMemoryStage } from './memory-stages';
import { weekStart } from './plan';

// Numbers shown on Progress, the weekly reflection and the Learning Garden.
// One definition per number, shared by every screen and both courses:
//
//   practised   the learner has rated the item at least once in a lesson or
//               review (the saved `learned` flag). It does NOT mean "knows".
//   stage 1-5   memory stage from lib/memory-stages (New ... Mastered).
//   mastered    stage 5.
//   new on a day  the item's first lesson/review rating is dated that day.
//   reviews on a day  ratings of type 'review' dated that day.
//   extra practice  ratings of type 'practice' (never moves the schedule).

export type DayStat = { newItems: number; reviews: number; practice: number; again: number; ratings: number };

export function emptyDay(): DayStat { return { newItems: 0, reviews: 0, practice: 0, again: 0, ratings: 0 }; }

// Per-day activity for the items `resolve` accepts (i.e. this course).
export function dayStats(progress, resolve: (key: string) => number | undefined): Record<string, DayStat> {
  var by: Record<string, DayStat> = {};
  function day(d) { return by[d] || (by[d] = emptyDay()); }
  Object.keys(progress || {}).forEach(function(k) {
    var wp = sweepUndone(progress[k]);
    if (!wp || resolve(k) === undefined) return;
    var first: string | null = null;
    (wp.reviews || []).forEach(function(r) {
      if (!r || !r.date) return;
      var d = day(r.date);
      d.ratings++;
      // Only lesson and review ratings introduce an item or move its schedule
      // (same rule as memory-stages.ts). Everything else is extra practice:
      // 'practice', and the 'custom' / 'lookup' / 'exam' records older
      // versions of the app wrote.
      if (r.type && r.type !== 'learn' && r.type !== 'review') d.practice++;
      else {
        if (r.type === 'review') d.reviews++;
        if (first === null || r.date < first) first = r.date;
      }
      if (r.conf === 1) d.again++;
    });
    if (first) day(first).newItems++;
  });
  // The first rating was counted as a review if its type says so; a first
  // 'learn' rating is the new item itself, so it is not double counted.
  return by;
}

// The seven days of the calendar week (Monday first) that contains `ref`.
export function weekDays(ref: Date) {
  var start = weekStart(ref), out = [];
  for (var i = 0; i < 7; i++) out.push(addDays(start, i));
  return out;
}

export function weekSummary(by: Record<string, DayStat>, ref: Date) {
  var sum = emptyDay(), daysStudied = 0;
  weekDays(ref).forEach(function(d) {
    var s = by[dateKey(d)];
    if (!s) return;
    if (s.ratings > 0) daysStudied++;
    sum.newItems += s.newItems; sum.reviews += s.reviews; sum.practice += s.practice;
    sum.again += s.again; sum.ratings += s.ratings;
  });
  return Object.assign(sum, { daysStudied: daysStudied, week: dateKey(weekStart(ref)) });
}

// Stage counts over distinct progress keys. `keys` = every key of the course.
export function stageCounts(progress, keys: string[]) {
  var c = [0, 0, 0, 0, 0, 0];
  keys.forEach(function(k) { c[getMemoryStage(progress[k])]++; });
  return c;
}

// Distinct progress keys of a course, in course order, with their first index.
export function uniqueKeys(wordCount: number, keyFor: (wi: number) => string) {
  var seen = {}, keys: string[] = [], firstIdx: number[] = [];
  for (var wi = 0; wi < wordCount; wi++) {
    var k = keyFor(wi);
    if (seen[k]) continue;
    seen[k] = 1; keys.push(k); firstIdx.push(wi);
  }
  return { keys: keys, firstIdx: firstIdx };
}

// ---- Learning Garden ---------------------------------------------------
// One plot per topic (Lektion / situation / topic). The plant's growth is
// read straight from the same memory stages as the Progress bars: nothing is
// earned by tapping, and nothing wilts. growth 0-4:
//   0 bare soil   nothing practised yet
//   1 seed        something practised
//   2 sprout      at least a quarter of the topic practised
//   3 plant       at least half at stage 3+ ("Practicing" or better)
//   4 in bloom    at least 80% at stage 4+ ("Strong" or "Mastered")
export function gardenPlots(progress, cats: string[], catOf: (wi: number) => number, wordCount: number, keyFor: (wi: number) => string) {
  var plots = cats.map(function(name, ci) { return { cat: ci, name: name, total: 0, practised: 0, s3: 0, s4: 0, growth: 0 }; });
  var u = uniqueKeys(wordCount, keyFor);
  u.keys.forEach(function(k, i) {
    var p = plots[catOf(u.firstIdx[i])];
    if (!p) return;
    p.total++;
    var st = getMemoryStage(progress[k]);
    if (st >= 1) p.practised++;
    if (st >= 3) p.s3++;
    if (st >= 4) p.s4++;
  });
  plots.forEach(function(p) {
    if (!p.total || !p.practised) p.growth = 0;
    else if (p.s4 / p.total >= 0.8) p.growth = 4;
    else if (p.s3 / p.total >= 0.5) p.growth = 3;
    else if (p.practised / p.total >= 0.25) p.growth = 2;
    else p.growth = 1;
  });
  return plots.filter(function(p) { return p.total > 0; });
}
export var GROWTH_NAMES = ['Not started', 'Seed', 'Sprout', 'Growing', 'In bloom'];

// ---- Weekly reflection -----------------------------------------------------
export var REFLECTION_QUESTIONS = [
  'What went well this week?',
  'What got in the way?',
  'What is one small thing you will do next week?',
];

// Which week (Monday key) the learner should be invited to reflect on, or
// null. From Friday the current week is offered; before that, last week.
// Only weeks with real activity are offered, and never a week already
// answered or dismissed.
export function reflectionWeek(extras, by: Record<string, DayStat>, today: Date): string | null {
  var day = today.getDay(); // 0 Sun .. 6 Sat
  var ref = day === 5 || day === 6 || day === 0 ? today : addDays(today, -7);
  var s = weekSummary(by, ref);
  if (s.daysStudied === 0) return null;
  if (extras.reflectionSkipped === s.week) return null;
  var done = (extras.reflections || []).some(function(r) { return r.week === s.week && !r.draft; });
  return done ? null : s.week;
}

// How many scheduled or practice answers were given in each skill. Answers
// from before the skill was recorded stay "unknown": they are never guessed.
export function skillCounts(progress, keys: string[]) {
  var out = { speak: 0, listen: 0, respond: 0, unknown: 0 };
  keys.forEach(function(k) {
    var wp = sweepUndone((progress || {})[k]);
    ((wp && wp.reviews) || []).forEach(function(r) {
      if (!r || (r.type !== 'learn' && r.type !== 'review' && r.type !== 'practice')) return;
      if (r.skill === 'speak' || r.skill === 'listen' || r.skill === 'respond') out[r.skill]++; else out.unknown++;
    });
  });
  return out;
}
