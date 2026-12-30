import { describe, it, expect } from 'vitest';
import { computeReviewsDue, reviewOverview, previewNextReview, attentionList } from './review';
import { getMemoryStage, getReviewInterval } from './memory-stages';
import { createSession, applyRating, undoRating } from './session';
import { mergeProgress } from './sync';

// Wednesday 30 December 2026, local midnight.
var today = new Date(2026, 11, 30);
var TODAY = '2026-12-30';
var words = ['ich', 'heißen', 'der name', 'kommen', 'wohnen'];
var resolve = (k: string) => { var i = words.indexOf(k); return i === -1 ? undefined : i; };

// A word rated once in a lesson on `date`.
var learnedOn = (date: string, conf: number) => ({
  learned: true, confidence: conf, lastReview: date, reviews: [{ date: date, conf: conf, type: 'learn' }],
});

describe('computeReviewsDue', () => {
  it('nothing practised yet: nothing is due', () => {
    expect(computeReviewsDue({}, today, resolve)).toEqual([]);
    expect(computeReviewsDue(null, today, resolve)).toEqual([]);
  });

  it('a word comes due interval(stage) days after its last review, not before', () => {
    // conf 3 on first learn -> stage 2 -> 3 days.
    var wp = learnedOn('2026-12-27', 3);
    expect(getReviewInterval(getMemoryStage(wp))).toBe(3);
    expect(computeReviewsDue({ ich: wp }, today, resolve)).toEqual([{ idx: 0, stage: 2, daysSince: 3, daysOverdue: 0 }]);
    expect(computeReviewsDue({ ich: learnedOn('2026-12-28', 3) }, today, resolve)).toEqual([]);
  });

  it('a word learned today is not due today', () => {
    expect(computeReviewsDue({ ich: learnedOn(TODAY, 1) }, today, resolve)).toEqual([]);
  });

  it('sorts most overdue first, then weakest stage first', () => {
    var progress = {
      ich: learnedOn('2026-12-27', 3),        // stage 2, due today, 0 overdue
      'heißen': learnedOn('2026-12-20', 1),   // stage 1, 9 overdue
      'der name': learnedOn('2026-12-29', 2), // stage 1, due today, 0 overdue
    };
    var due = computeReviewsDue(progress, today, resolve);
    expect(due.map(d => d.idx)).toEqual([1, 2, 0]);
    expect(due[0]).toMatchObject({ stage: 1, daysSince: 10, daysOverdue: 9 });
  });

  it('skips keys the course does not resolve, and entries that are not learned', () => {
    var progress = {
      'other course word': learnedOn('2026-12-01', 3),
      ich: { reviews: [{ date: '2026-12-01', conf: 3, type: 'practice' }] }, // extra practice only
      'heißen': { learned: true, reviews: [] },                              // no lastReview
    };
    expect(computeReviewsDue(progress, today, resolve)).toEqual([]);
  });

  it('a card whose only rating was undone is not due (state left by undoRating)', () => {
    var s = createSession('learn', ['ich'], 1000);
    var rated = applyRating({}, s, 3, { todayKey: '2026-12-20', now: 2000 });
    expect(computeReviewsDue(rated.progress, today, resolve)).toHaveLength(1);
    var undone = undoRating(rated.progress, rated.session, 3000);
    expect(undone.progress.ich.undone).toEqual([s.id + ':0']);
    expect(computeReviewsDue(undone.progress, today, resolve)).toEqual([]);
    expect(reviewOverview(undone.progress, today, resolve)).toMatchObject({ state: 'none', dueCount: 0, scheduled: 0 });
  });

  // Was a bug (found by this test, fixed 2026-12-30). The cloud row keeps an undone rating:
  // the server merge (supabase/functions/_shared/merge-progress.ts) unions
  // reviews and ORs `learned`, and only carries the `undone` list along. A
  // device with NO local entry for that word takes the cloud entry verbatim
  // (sync.ts mergeProgress: `if (!merged[k]) { merged[k] = remote[k]; return; }`),
  // so the tombstoned record is never swept and the card shows up as due.
  var cloudRowAfterUndo = {
    ich: { learned: true, confidence: 3, lastReview: '2026-12-20', undone: ['s1:0'],
      reviews: [{ date: '2026-12-20', conf: 3, type: 'learn', rid: 's1:0' }] },
  };
  it('fixed: a tombstoned record pulled onto a device without that word is still due', () => {
    var local = mergeProgress({}, cloudRowAfterUndo);
    expect(computeReviewsDue(local, today, resolve)).toEqual([]);
  });
  it('fixed: computeReviewsDue itself does not ignore records listed in `undone`', () => {
    expect(computeReviewsDue(cloudRowAfterUndo, today, resolve)).toEqual([]);
  });
});

describe('reviewOverview', () => {
  it('none: nothing has a review scheduled yet', () => {
    var o = reviewOverview({}, today, resolve);
    expect(o).toMatchObject({ state: 'none', dueCount: 0, overdueCount: 0, scheduled: 0,
      reviewedToday: 0, practisedToday: 0, newToday: 0, nextDue: null, nextDueCount: 0 });
    expect(o.due).toEqual([]);
  });

  it('due: counts what is waiting and how much of it is from earlier days', () => {
    var progress = {
      ich: learnedOn('2026-12-27', 3),        // due exactly today
      'heißen': learnedOn('2026-12-20', 1),   // overdue
      'der name': learnedOn('2026-12-10', 2), // overdue
      kommen: learnedOn('2026-12-29', 3),     // stage 2 -> due 2027-01-01
    };
    var o = reviewOverview(progress, today, resolve);
    expect(o.state).toBe('due');
    expect(o.dueCount).toBe(3);
    expect(o.overdueCount).toBe(2);
    expect(o.scheduled).toBe(4);
    expect(o.nextDue).toBe('2027-01-01');
    expect(o.nextDueCount).toBe(1);
  });

  it('not_due: reviews exist, none today; reports the next date and how many fall on it', () => {
    var progress = {
      ich: learnedOn('2026-12-29', 3),        // 2027-01-01
      'heißen': learnedOn('2026-12-29', 4),   // 2027-01-01
      'der name': learnedOn('2026-12-28', 3), // 2026-12-31  <- earliest
    };
    var o = reviewOverview(progress, today, resolve);
    expect(o).toMatchObject({ state: 'not_due', dueCount: 0, overdueCount: 0, scheduled: 3,
      nextDue: '2026-12-31', nextDueCount: 1, reviewedToday: 0, practisedToday: 0 });
  });

  it('done_today: the learner reviewed today and nothing is left', () => {
    var progress = {
      ich: { learned: true, confidence: 3, lastReview: TODAY,
        reviews: [{ date: '2026-12-27', conf: 3, type: 'learn' }, { date: TODAY, conf: 3, type: 'review' }] },
    };
    var o = reviewOverview(progress, today, resolve);
    expect(o).toMatchObject({ state: 'done_today', dueCount: 0, reviewedToday: 1, practisedToday: 1, newToday: 0 });
    // 2 successful ratings -> stage 3 -> 7 days.
    expect(o.nextDue).toBe('2027-01-06');
  });

  it('new today vs practised today vs reviewed today are told apart', () => {
    var progress = {
      ich: learnedOn(TODAY, 3),                                   // new today
      'heißen': { learned: true, confidence: 3, lastReview: '2026-12-29',
        reviews: [{ date: '2026-12-29', conf: 3, type: 'learn' }, { date: TODAY, conf: 2, type: 'practice' }] }, // extra practice today
      'other course word': learnedOn(TODAY, 3),                   // not this course
    };
    var o = reviewOverview(progress, today, resolve);
    expect(o).toMatchObject({ newToday: 1, practisedToday: 2, reviewedToday: 0, state: 'not_due' });
  });
});

describe('previewNextReview', () => {
  it('first lesson rating: the hint equals the real stage interval', () => {
    [1, 2, 3, 4].forEach(conf => {
      var p = previewNextReview(undefined, conf, TODAY, 'learn');
      var real = getMemoryStage(learnedOn(TODAY, conf));
      expect(p).toEqual({ stage: real, days: getReviewInterval(real) });
    });
    expect(previewNextReview(undefined, 1, TODAY, 'learn')).toEqual({ stage: 1, days: 1 });
    expect(previewNextReview(undefined, 3, TODAY, 'learn')).toEqual({ stage: 2, days: 3 });
  });

  it('review rating: matches what applyRating + memory-stages then actually schedule', () => {
    var wp = { learned: true, confidence: 4, lastReview: '2026-12-20', reviews: [
      { date: '2026-12-01', conf: 3, type: 'learn' }, { date: '2026-12-04', conf: 4, type: 'review' },
      { date: '2026-12-20', conf: 4, type: 'review' },
    ] };
    [1, 2, 3, 4].forEach(conf => {
      var s = createSession('review', ['ich'], 1000);
      var after = applyRating({ ich: wp }, s, conf, { todayKey: TODAY, now: 2000 }).progress.ich;
      var stage = getMemoryStage(after);
      expect(previewNextReview(wp, conf, TODAY, 'review')).toEqual({ stage: stage, days: getReviewInterval(stage) });
    });
    // 4th successful rating -> stage 4 -> 14 days; Again -> back to stage 1 -> 1 day.
    expect(previewNextReview(wp, 4, TODAY, 'review')).toEqual({ stage: 4, days: 14 });
    expect(previewNextReview(wp, 1, TODAY, 'review')).toEqual({ stage: 1, days: 1 });
  });

  it('practice ratings do not move the schedule: null, and the word is not touched', () => {
    var wp = learnedOn('2026-12-20', 3);
    var copy = JSON.parse(JSON.stringify(wp));
    expect(previewNextReview(wp, 4, TODAY, 'practice')).toBeNull();
    expect(previewNextReview(wp, 1, TODAY, 'custom')).toBeNull();
    expect(previewNextReview(wp, 1, TODAY, 'browse')).toBeNull();
    expect(wp).toEqual(copy);
  });

  it('never mutates the word it previews', () => {
    var wp = learnedOn('2026-12-20', 3);
    var copy = JSON.parse(JSON.stringify(wp));
    previewNextReview(wp, 1, TODAY, 'review');
    expect(wp).toEqual(copy);
  });
});

describe('attentionList', () => {
  var rated = (confs: number[], type?: string) => ({
    learned: true, lastReview: '2026-12-2' + confs.length,
    reviews: confs.map((c, i) => ({ date: '2026-12-2' + i, conf: c, type: type || (i === 0 ? 'learn' : 'review') })),
  });

  it('lists nothing when there is no evidence', () => {
    var progress = {
      ich: rated([3, 4, 4]),        // doing fine
      'heißen': rated([1]),         // a single first Again is not a pattern
      'der name': { reviews: [{ date: TODAY, conf: 1, type: 'practice' }] }, // never learned
    };
    expect(attentionList(progress, {}, resolve)).toEqual([]);
    expect(attentionList({}, {}, resolve)).toEqual([]);
    expect(attentionList(null, null, resolve)).toEqual([]);
  });

  it('repeated Again: the reason states the count', () => {
    var out = attentionList({ ich: rated([3, 1, 1]) }, {}, resolve);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ idx: 0, key: 'ich', reasons: ['Marked Again 2 times recently'] });
  });

  it('Again + Hard: says "Again or Hard"', () => {
    var out = attentionList({ ich: rated([1, 2, 3]) }, {}, resolve);
    expect(out[0].reasons).toEqual(['Marked Again or Hard 2 times recently']);
  });

  it('one low rating last time, after an earlier rating', () => {
    expect(attentionList({ ich: rated([4, 2]) }, {}, resolve)[0].reasons).toEqual(['Marked Hard last time']);
    expect(attentionList({ ich: rated([4, 1]) }, {}, resolve)[0].reasons).toEqual(['Marked Again last time']);
    // An old low rating followed by good ones is no longer a reason.
    expect(attentionList({ ich: rated([2, 4, 4]) }, {}, resolve)).toEqual([]);
  });

  it('only the last four scheduled ratings count as "recent"', () => {
    expect(attentionList({ ich: rated([1, 1, 3, 4, 4, 4]) }, {}, resolve)).toEqual([]);
  });

  it('low ratings in extra practice are not counted as Again/Hard', () => {
    var wp = rated([3, 4]);
    wp.reviews.push({ date: '2026-12-28', conf: 1, type: 'practice' }, { date: '2026-12-29', conf: 1, type: 'practice' });
    expect(attentionList({ ich: wp }, {}, resolve)).toEqual([]);
  });

  it('missed exercises: needs at least 3 answers and more than half wrong', () => {
    var progress = { ich: rated([3, 4]), 'heißen': rated([3, 4]), 'der name': rated([3, 4]) };
    var ex = {
      ich: { recent: [false, false, true] },            // 2 of 3 wrong
      'heißen': { recent: [false, false] },             // too few answers
      'der name': { recent: [false, true, true, false] }, // exactly half: not "mostly wrong"
    };
    var out = attentionList(progress, ex, resolve);
    expect(out.map(o => o.key)).toEqual(['ich']);
    expect(out[0].reasons).toEqual(['Missed 2 of the last 3 exercise answers']);
  });

  it('both kinds of evidence give both reasons; every listed item has at least one', () => {
    var progress = { ich: rated([3, 1, 1]), 'heißen': rated([4, 2]), kommen: rated([4, 4]) };
    var ex = { ich: { recent: [false, false, false, true] } };
    var out = attentionList(progress, ex, resolve);
    expect(out.every(o => o.reasons.length > 0)).toBe(true);
    expect(out.map(o => o.key)).toEqual(['ich', 'heißen']); // highest score first
    expect(out[0].reasons).toEqual(['Marked Again 2 times recently', 'Missed 3 of the last 4 exercise answers']);
  });

  it('respects the limit and skips keys of other courses', () => {
    var progress = { ich: rated([3, 1, 1]), 'heißen': rated([4, 2]), 'other course word': rated([1, 1, 1]) };
    expect(attentionList(progress, {}, resolve)).toHaveLength(2);
    var top = attentionList(progress, {}, resolve, 1);
    expect(top).toHaveLength(1);
    expect(top[0].key).toBe('ich');
  });
});
