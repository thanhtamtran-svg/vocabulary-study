import { dateKey, parseDate } from './dates';
import { computeReviewsDue } from './review';

// Quick Practice (ST-03): a short round the learner can start with one
// press. It only ever uses items the learner has ALREADY met, so it can
// never quietly take words out of the next lesson.
//
// Order of choice:  due for review -> often rated Again -> often rated Hard
//                   -> learned in the last week -> not practised for longest.
// Items that have not yet counted toward today's streak come first within
// each step, and no item appears twice.
//
// Each card is classified when the round is built:
//   'review'    it is due: the answer is a real review and moves its date
//   'practice'  it is not due: extra practice, its review date stays put

export var QUICK_SIZE = { word: 5, sentence: 3 };

export function pickQuick(o: { progress: any; keys: string[]; today: Date; exclude?: Record<string, any>; size: number; dueOnly?: boolean }) {
  var todayKey = dateKey(o.today), p = o.progress || {}, skip = o.exclude || {};
  var index = {};
  o.keys.forEach(function(k, i) { index[k] = i; });
  var due = computeReviewsDue(p, o.today, function(k) { return index[k]; });
  var dueRank = {};
  due.forEach(function(d, i) { dueRank[o.keys[d.idx]] = i; });
  var weekAgo = o.today.getTime() - 7 * 86400000;

  var cands = [];
  o.keys.forEach(function(k) {
    var wp = p[k];
    if (!wp || !wp.learned || skip[k]) return;
    var reviews = (wp.reviews || []).filter(function(r) { return r && typeof r.date === 'string'; });
    var sched = reviews.filter(function(r) { return r.type === 'learn' || r.type === 'review'; });
    var recent = sched.slice(-4);
    var last = reviews.reduce(function(m, r) { return r.date > m ? r.date : m; }, wp.lastReview || '');
    var first = sched.length ? sched[0].date : (wp.lastReview || '');
    var isDue = dueRank[k] !== undefined;
    var tier = isDue ? 0
      : recent.some(function(r) { return r.conf === 1; }) ? 1
      : recent.some(function(r) { return r.conf === 2; }) ? 2
      : first && parseDate(first).getTime() >= weekAgo ? 3 : 4;
    cands.push({ key: k, due: isDue, tier: tier, doneToday: reviews.some(function(r) { return r.date === todayKey; }),
      rank: isDue ? dueRank[k] : 0, last: last, first: first });
  });
  // "Review what is due first": only real reviews, nothing added to fill up.
  if (o.dueOnly) cands = cands.filter(function(c) { return c.due; });
  cands.sort(function(a, b) {
    if (a.doneToday !== b.doneToday) return a.doneToday ? 1 : -1;
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.tier === 0) return a.rank - b.rank;
    if (a.tier === 3) return a.first < b.first ? 1 : a.first > b.first ? -1 : 0;      // newest first
    return a.last < b.last ? -1 : a.last > b.last ? 1 : 0;                              // longest unseen first
  });
  var picked = cands.slice(0, Math.max(0, o.size));
  return { keys: picked.map(function(c) { return c.key; }), types: picked.map(function(c) { return c.due ? 'review' : 'practice'; }),
    due: picked.filter(function(c) { return c.due; }).length, available: cands.length };
}
