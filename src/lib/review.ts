import { dateKey, parseDate, addDays } from './dates';
import { sweepUndone } from './undone';
import { getMemoryStage, getReviewInterval } from './memory-stages';

// Review scheduling read-model (P0-05). The algorithm itself is unchanged and
// still lives in memory-stages.ts: a word's stage (1–5) is derived from its
// rating history, and it comes due `interval(stage)` days after lastReview.
// This file only answers questions ABOUT that schedule, so every screen gives
// the same answer.

// resolve(key) -> word index in the current course, or undefined to skip the
// entry (key from another course variant, background-only category, …).
export function computeReviewsDue(progress, today: Date, resolve: (key: string) => number | undefined) {
  var due = [];
  Object.keys(progress || {}).forEach(function(k) {
    var wp = sweepUndone(progress[k]);
    if (!wp || !wp.learned || !wp.lastReview) return;
    var idx = resolve(k);
    if (idx === undefined) return;
    var stage = getMemoryStage(wp);
    if (stage === 0) return;
    var interval = getReviewInterval(stage);
    var daysSince = Math.round((today.getTime() - parseDate(wp.lastReview).getTime()) / 86400000);
    if (daysSince >= interval) {
      due.push({ idx: idx, stage: stage, daysSince: daysSince, daysOverdue: daysSince - interval });
    }
  });
  // Most overdue first, then weakest stage first.
  due.sort(function(a, b) {
    if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
    return a.stage - b.stage;
  });
  return due;
}

// Is this one item due on `today`? Same rule as the list above, for a single
// card (Quick Practice re-checks it at the moment of rating).
export function isDueOn(wpRaw, today: Date) {
  var wp = sweepUndone(wpRaw);
  if (!wp || !wp.learned || !wp.lastReview) return false;
  var stage = getMemoryStage(wp);
  if (stage === 0) return false;
  return Math.round((today.getTime() - parseDate(wp.lastReview).getTime()) / 86400000) >= getReviewInterval(stage);
}

// The five things the Home screen must tell apart:
//   none        nothing has a review scheduled yet (nothing practised)
//   due         reviews are waiting (some may be from earlier days)
//   done_today  the learner reviewed today and nothing is left
//   not_due     reviews exist but none falls due today
export function reviewOverview(progress, today: Date, resolve: (key: string) => number | undefined) {
  var todayKey = dateKey(today);
  var due = computeReviewsDue(progress, today, resolve);
  var scheduled = 0, reviewedToday = 0, practisedToday = 0, newToday = 0;
  var nextDue: string | null = null, nextDueCount = 0;
  Object.keys(progress || {}).forEach(function(k) {
    var wp = progress[k];
    if (!wp) return;
    var idx = resolve(k);
    if (idx === undefined) return;
    var reviews = wp.reviews || [];
    var hadToday = false, reviewToday = false, firstLearn: string | null = null;
    reviews.forEach(function(r) {
      if (!r) return;
      if (r.date === todayKey) { hadToday = true; if (r.type === 'review') reviewToday = true; }
      if ((r.type === 'learn' || r.type === 'review') && (firstLearn === null || r.date < firstLearn)) firstLearn = r.date;
    });
    if (hadToday) practisedToday++;
    if (reviewToday) reviewedToday++;
    if (firstLearn === todayKey) newToday++;
    if (!wp.learned || !wp.lastReview) return;
    var stage = getMemoryStage(wp);
    if (stage === 0) return;
    scheduled++;
    var dueKey = dateKey(addDays(parseDate(wp.lastReview), getReviewInterval(stage)));
    if (dueKey > todayKey) {
      if (nextDue === null || dueKey < nextDue) { nextDue = dueKey; nextDueCount = 1; }
      else if (dueKey === nextDue) nextDueCount++;
    }
  });
  var state = scheduled === 0 ? 'none' : due.length > 0 ? 'due' : reviewedToday > 0 ? 'done_today' : 'not_due';
  var overdue = due.filter(function(d) { return d.daysOverdue > 0; }).length;
  return { state: state, due: due, dueCount: due.length, overdueCount: overdue, scheduled: scheduled,
    reviewedToday: reviewedToday, practisedToday: practisedToday, newToday: newToday,
    nextDue: nextDue, nextDueCount: nextDueCount };
}

// What the schedule would say right after rating this word `conf` today.
// Uses the real stage function on a copy of the history, so the "next review
// in N days" hint under the rating buttons can never drift from the algorithm.
// Returns null for practice-only ratings (they do not move the schedule).
export function previewNextReview(wp, conf: number, todayKey: string, type: string) {
  if (type !== 'learn' && type !== 'review') return null;
  var prev = wp || {};
  var next = Object.assign({}, prev, {
    learned: true, confidence: conf, lastReview: todayKey,
    reviews: (prev.reviews || []).concat([{ date: todayKey, conf: conf, type: type }]),
  });
  var stage = getMemoryStage(next);
  return { stage: stage, days: getReviewInterval(stage) };
}

// "Words that need your attention" (P1-07): only claims the data supports.
// A word qualifies when recent self-ratings were Again/Hard or recent exercise
// answers were mostly wrong; the reason says exactly which.
export function attentionList(progress, exerciseProgress, resolve: (key: string) => number | undefined, limit?: number) {
  var out = [];
  Object.keys(progress || {}).forEach(function(k) {
    var wp = progress[k];
    if (!wp || !wp.learned) return;
    var idx = resolve(k);
    if (idx === undefined) return;
    var rated = (wp.reviews || []).filter(function(r) { return r && (r.type === 'learn' || r.type === 'review'); });
    var recent = rated.slice(-4);
    var low = recent.filter(function(r) { return r.conf <= 2; }).length;
    var again = recent.filter(function(r) { return r.conf === 1; }).length;
    var ep = (exerciseProgress || {})[k];
    var wrong = 0, answered = 0;
    if (ep && Array.isArray(ep.recent)) {
      answered = ep.recent.length;
      wrong = ep.recent.filter(function(x) { return !x; }).length;
    }
    var last = rated[rated.length - 1];
    var reasons = [];
    if (low >= 2) reasons.push(again >= 2 ? 'Marked Again ' + again + ' times recently'
      : 'Marked Again or Hard ' + low + ' times recently');
    else if (last && last.conf <= 2 && rated.length >= 2) reasons.push(last.conf === 1 ? 'Marked Again last time' : 'Marked Hard last time');
    if (answered >= 3 && wrong * 2 > answered) reasons.push('Missed ' + wrong + ' of the last ' + answered + ' exercise answers');
    if (!reasons.length) return;
    out.push({ idx: idx, key: k, reasons: reasons, score: low * 2 + wrong + (last && last.conf <= 2 ? 1 : 0) });
  });
  out.sort(function(a, b) { return b.score - a.score || a.idx - b.idx; });
  return limit ? out.slice(0, limit) : out;
}

// When each of these cards comes back, from the saved schedule (not from the
// ratings): [{ days, count }] sorted by days. Cards with no schedule yet
// (never rated in a lesson or review) are counted in `unscheduled`.
export function dueSummary(progress, keys: string[], today: Date) {
  var by: Record<number, number> = {}, unscheduled = 0;
  var todayMs = parseDate(dateKey(today)).getTime();
  keys.forEach(function(k) {
    var wp = sweepUndone((progress || {})[k]);
    var stage = wp && wp.learned && wp.lastReview ? getMemoryStage(wp) : 0;
    if (!stage) { unscheduled++; return; }
    var due = addDays(parseDate(wp.lastReview), getReviewInterval(stage));
    var days = Math.max(0, Math.round((due.getTime() - todayMs) / 86400000));
    by[days] = (by[days] || 0) + 1;
  });
  var groups = Object.keys(by).map(function(d) { return { days: parseInt(d, 10), count: by[d] }; })
    .sort(function(a, b) { return a.days - b.days; });
  return { groups: groups, unscheduled: unscheduled };
}
// "2 words tomorrow · 3 in 3 days · 1 later". At most three parts.
export function dueSummaryText(sum: { groups: { days: number; count: number }[] }, noun: (n: number) => string) {
  var parts = [], later = 0;
  sum.groups.forEach(function(g, i) {
    if (i >= 2 && sum.groups.length > 3) { later += g.count; return; }
    parts.push(noun(g.count) + ' ' + (g.days <= 0 ? 'today' : g.days === 1 ? 'tomorrow' : 'in ' + g.days + ' days'));
  });
  if (later) parts.push(noun(later) + ' later');
  return parts.join(' \u00B7 ');
}
