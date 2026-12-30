import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { secPerItem, estimateMinutes, minutesByDay, loadAdvice, loadTimeLog, appendTimeSample, timeLogKey,
  DEFAULT_SEC_PER_ITEM, MIN_SESSIONS, MIN_ITEMS, TimeSample } from './time-log';

// One sitting: `n` items of `kind` on day `d`, at `secEach` seconds per item.
var sitting = (d: string, kind: string, n: number, secEach: number): TimeSample => ({ d: d, k: kind, n: n, ms: n * secEach * 1000 });
var day = (i: number) => '2026-12-' + String(i).padStart(2, '0');
// `count` sittings of `n` items each, on consecutive days.
var sittings = (count: number, kind: string, n: number, secEach: number) => {
  var out: TimeSample[] = [];
  for (var i = 0; i < count; i++) out.push(sitting(day(i + 1), kind, n, secEach));
  return out;
};

describe('secPerItem', () => {
  it('no data: the labelled default for each kind, marked as not measured', () => {
    expect(secPerItem([], 'learn')).toEqual({ sec: DEFAULT_SEC_PER_ITEM.learn, measured: false, sessions: 0 });
    expect(secPerItem([], 'review')).toEqual({ sec: DEFAULT_SEC_PER_ITEM.review, measured: false, sessions: 0 });
    expect(secPerItem([], 'speak').sec).toBe(DEFAULT_SEC_PER_ITEM.speak);
    expect(secPerItem([], 'practice').sec).toBe(DEFAULT_SEC_PER_ITEM.practice);
    expect(secPerItem([], 'something else')).toEqual({ sec: 20, measured: false, sessions: 0 });
  });

  it('stays on the default until BOTH enough sittings and enough items exist', () => {
    // Enough sittings, one item short.
    var fewItems = sittings(MIN_SESSIONS, 'learn', 1, 10).concat([]);
    fewItems[0] = sitting(day(1), 'learn', MIN_ITEMS - MIN_SESSIONS, 10); // total = MIN_ITEMS - 1
    expect(fewItems.reduce((a, s) => a + s.n, 0)).toBe(MIN_ITEMS - 1);
    expect(secPerItem(fewItems, 'learn')).toEqual({ sec: DEFAULT_SEC_PER_ITEM.learn, measured: false, sessions: MIN_SESSIONS });
    // Plenty of items, one sitting short.
    var fewSittings = sittings(MIN_SESSIONS - 1, 'learn', MIN_ITEMS * 2, 10);
    expect(secPerItem(fewSittings, 'learn')).toEqual({ sec: DEFAULT_SEC_PER_ITEM.learn, measured: false, sessions: MIN_SESSIONS - 1 });
  });

  it('exactly at both thresholds: measured', () => {
    var log = sittings(MIN_SESSIONS, 'learn', MIN_ITEMS / MIN_SESSIONS, 12);
    expect(log.reduce((a, s) => a + s.n, 0)).toBe(MIN_ITEMS);
    expect(secPerItem(log, 'learn')).toEqual({ sec: 12, measured: true, sessions: MIN_SESSIONS });
  });

  it('only sittings of the asked kind count', () => {
    var log = sittings(5, 'review', 10, 8);
    expect(secPerItem(log, 'review').measured).toBe(true);
    expect(secPerItem(log, 'learn')).toEqual({ sec: DEFAULT_SEC_PER_ITEM.learn, measured: false, sessions: 0 });
  });

  it('uses the median of per-sitting averages, so one odd sitting barely moves it', () => {
    var log = [sitting(day(1), 'learn', 8, 10), sitting(day(2), 'learn', 8, 12), sitting(day(3), 'learn', 8, 300)];
    expect(secPerItem(log, 'learn').sec).toBe(12);
    // Even count: mean of the middle two.
    log.push(sitting(day(4), 'learn', 8, 14));
    expect(secPerItem(log, 'learn').sec).toBe(13);
  });

  it('looks at the last 20 sittings only', () => {
    var log = sittings(10, 'review', 10, 60).concat(sittings(20, 'review', 10, 6));
    expect(secPerItem(log, 'review')).toEqual({ sec: 6, measured: true, sessions: 20 });
  });

  it('never goes below 3 seconds per item', () => {
    expect(secPerItem(sittings(4, 'review', 10, 1), 'review')).toEqual({ sec: 3, measured: true, sessions: 4 });
  });
});

describe('estimateMinutes', () => {
  var learnMeasured = sittings(3, 'learn', 8, 30);   // 30 s per new item
  var reviewMeasured = sittings(3, 'review', 10, 12); // 12 s per review

  it('no data: an estimate from defaults, flagged as not measured', () => {
    var e = estimateMinutes([], { learn: 8, review: 20 });
    expect(e.measured).toBe(false);
    expect(e.learnSec).toBe(DEFAULT_SEC_PER_ITEM.learn);
    expect(e.reviewSec).toBe(DEFAULT_SEC_PER_ITEM.review);
    expect(e.minutes).toBe(Math.round((8 * DEFAULT_SEC_PER_ITEM.learn + 20 * DEFAULT_SEC_PER_ITEM.review) / 60));
  });

  it('measured only when every part that contributes is measured', () => {
    var both = learnMeasured.concat(reviewMeasured);
    expect(estimateMinutes(both, { learn: 8, review: 20 })).toEqual({ minutes: 8, measured: true, learnSec: 30, reviewSec: 12 });
    // Reviews measured, new items not: the mix is still an estimate.
    expect(estimateMinutes(reviewMeasured, { learn: 8, review: 20 }).measured).toBe(false);
    expect(estimateMinutes(learnMeasured, { learn: 8, review: 20 }).measured).toBe(false);
  });

  it('a part with nothing to do does not need data', () => {
    expect(estimateMinutes(reviewMeasured, { learn: 0, review: 20 })).toMatchObject({ minutes: 4, measured: true });
    expect(estimateMinutes(learnMeasured, { learn: 8, review: 0 })).toMatchObject({ minutes: 4, measured: true });
  });

  it('any work at all is at least 1 minute; no work is 0', () => {
    expect(estimateMinutes(reviewMeasured, { learn: 0, review: 1 }).minutes).toBe(1);
    expect(estimateMinutes([], { learn: 0, review: 0 }).minutes).toBe(0);
  });

  it('can time new items under another kind (speaking course)', () => {
    var speak = sittings(3, 'speak', 6, 50);
    var e = estimateMinutes(speak, { learn: 6, review: 0 }, 'speak');
    expect(e).toMatchObject({ minutes: 5, measured: true, learnSec: 50 });
    expect(estimateMinutes([], { learn: 6, review: 0 }, 'speak').learnSec).toBe(DEFAULT_SEC_PER_ITEM.speak);
  });
});

describe('minutesByDay', () => {
  it('adds up all sittings of a day, in the order asked, 0 for days without study', () => {
    var log = [
      { d: day(1), k: 'learn', n: 8, ms: 4 * 60000 },
      { d: day(1), k: 'review', n: 10, ms: 2.4 * 60000 },
      { d: day(3), k: 'practice', n: 5, ms: 90000 },
    ];
    expect(minutesByDay(log, [day(1), day(2), day(3)])).toEqual([6, 0, 2]);
    expect(minutesByDay(log, [day(3), day(1)])).toEqual([2, 6]);
    expect(minutesByDay([], [day(1)])).toEqual([0]);
    expect(minutesByDay(log, [])).toEqual([]);
  });
});

describe('loadAdvice', () => {
  // `n` study days of `min` minutes each.
  var days = (n: number, min: number, from?: number) => {
    var out: TimeSample[] = [];
    for (var i = 0; i < n; i++) out.push({ d: day((from || 1) + i), k: 'review', n: 10, ms: min * 60000 });
    return out;
  };

  it('says nothing until 5 study days exist, however heavy today looks', () => {
    expect(loadAdvice([], { minutes: 90 }, 90)).toBeNull();
    expect(loadAdvice(days(4, 10), { minutes: 90 }, 90)).toBeNull();
    expect(loadAdvice(days(5, 10), { minutes: 90 }, 90)).not.toBeNull();
  });

  it('several sittings on one day are one study day', () => {
    // Four distinct days, the fourth with three sittings: still four days.
    var fourDays = days(4, 10).concat([{ d: day(4), k: 'learn', n: 8, ms: 600000 }, { d: day(4), k: 'practice', n: 8, ms: 600000 }]);
    expect(loadAdvice(fourDays, { minutes: 90 }, 90)).toBeNull();
    var log = fourDays.concat(days(1, 10, 5)); // a fifth day
    expect(loadAdvice(log, { minutes: 90 }, 90)).not.toBeNull();
  });

  it('a normal day gets no suggestion', () => {
    var log = days(6, 10); // budget 10 min
    expect(loadAdvice(log, { minutes: 10 }, 4)).toBeNull();
    expect(loadAdvice(log, { minutes: 14 }, 7)).toBeNull();   // below both thresholds
  });

  it('reviews alone fill the usual time (>= 80% of budget): suggest reviews only', () => {
    var log = days(6, 10);
    expect(loadAdvice(log, { minutes: 12 }, 8)).toEqual({ kind: 'reviews_only', budget: 10 });
    expect(loadAdvice(log, { minutes: 12 }, 7.9)).toBeNull();
    // Reviews win over the whole-plan rule when both apply.
    expect(loadAdvice(log, { minutes: 40 }, 30)).toEqual({ kind: 'reviews_only', budget: 10 });
  });

  it('the whole plan is >= 150% of budget: suggest the lighter day', () => {
    var log = days(6, 10);
    expect(loadAdvice(log, { minutes: 15 }, 3)).toEqual({ kind: 'lighter', budget: 10 });
    expect(loadAdvice(log, { minutes: 14 }, 3)).toBeNull();
  });

  it('budget is the median of the last 10 study days', () => {
    // 6 old long days, then 10 recent short ones: only the recent ones count.
    var log = days(6, 60).concat(days(10, 10, 7));
    expect(loadAdvice(log, { minutes: 15 }, 0)).toEqual({ kind: 'lighter', budget: 10 });
    // One unusually long day does not raise the budget.
    var withSpike = days(5, 10).concat([{ d: day(6), k: 'learn', n: 50, ms: 120 * 60000 }]);
    expect(loadAdvice(withSpike, { minutes: 15 }, 0)).toEqual({ kind: 'lighter', budget: 10 });
  });

  it('no suggestion when the usual time is under 2 minutes (too little to go on)', () => {
    expect(loadAdvice(days(8, 1.5), { minutes: 30 }, 30)).toBeNull();
  });
});

describe('stored log', () => {
  var data: Record<string, string>;
  beforeEach(() => {
    data = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => (k in data ? data[k] : null),
      setItem: (k: string, v: string) => { data[k] = String(v); },
      removeItem: (k: string) => { delete data[k]; },
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('append then load, per course', () => {
    expect(loadTimeLog('schritte_a11')).toEqual([]);
    appendTimeSample('schritte_a11', sitting(day(1), 'learn', 8, 30));
    appendTimeSample('schritte_a11', sitting(day(2), 'review', 5, 10));
    expect(loadTimeLog('schritte_a11')).toEqual([sitting(day(1), 'learn', 8, 30), sitting(day(2), 'review', 5, 10)]);
    expect(Object.keys(data)).toEqual([timeLogKey('schritte_a11')]);
    expect(loadTimeLog('german1500')).toEqual([]);
  });

  it('ignores empty sittings (no items or no active time)', () => {
    appendTimeSample('k', { d: day(1), k: 'learn', n: 0, ms: 5000 });
    appendTimeSample('k', { d: day(1), k: 'learn', n: 3, ms: 0 });
    appendTimeSample('k', null as any);
    expect(loadTimeLog('k')).toEqual([]);
  });

  it('keeps only the most recent 200 sittings', () => {
    for (var i = 0; i < 205; i++) appendTimeSample('k', { d: day(1), k: 'review', n: 1, ms: 1000 + i });
    var log = loadTimeLog('k');
    expect(log).toHaveLength(200);
    expect(log[0].ms).toBe(1005);
    expect(log[199].ms).toBe(1204);
  });

  it('a damaged log reads as empty', () => {
    data[timeLogKey('k')] = '{not json';
    expect(loadTimeLog('k')).toEqual([]);
    data[timeLogKey('k')] = JSON.stringify({ not: 'a list' });
    expect(loadTimeLog('k')).toEqual([]);
    data[timeLogKey('k')] = JSON.stringify([null, { d: day(1), k: 'learn', n: 0, ms: 5 }, sitting(day(1), 'learn', 2, 5)]);
    expect(loadTimeLog('k')).toEqual([sitting(day(1), 'learn', 2, 5)]);
  });
});
