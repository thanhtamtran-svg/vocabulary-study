import { describe, it, expect } from 'vitest';
import { planStatus, countStudyDays, nextLearnChunk, projectFinish, normalizeRestDays, isRestDay, weekKey, pacePerDay, normalizePace } from './plan';
import { dateKey } from './dates';

var D = function(y, m, d, h?) { return new Date(y, m - 1, d, h || 0); };
var base = { restDays: [0], pace: { mode: 'group' as const }, groupsTotal: 180, itemsTotal: 1413, groupsDone: 0, itemsDone: 0 };

describe('planStatus — P0-01 / T01', () => {
  it('day one is "first", never behind', () => {
    var s = planStatus({ ...base, startDate: D(2026, 12, 30), today: D(2026, 12, 30) });
    expect(s.state).toBe('first');
    expect(s.behindBy).toBe(0);
  });
  it('a start date in the future reports the date and nothing late', () => {
    var s = planStatus({ ...base, startDate: D(2026, 12, 31), today: D(2026, 12, 30) });
    expect(s.state).toBe('future');
    expect(dateKey(s.startsOn)).toBe('2026-12-31');
    expect(s.behindBy).toBe(0);
  });
  it('only ENDED study days can be overdue', () => {
    // Started Mon 28 Dec, today Wed 30 Dec, nothing done: Mon + Tue ended.
    var s = planStatus({ ...base, startDate: D(2026, 12, 28), today: D(2026, 12, 30) });
    expect(s.state).toBe('behind');
    expect(s.behindBy).toBe(2);
    // Today's own group done on top of the two → on track, today done.
    var ok = planStatus({ ...base, groupsDone: 3, startDate: D(2026, 12, 28), today: D(2026, 12, 30) });
    expect(ok.state).toBe('on_track');
    expect(ok.todayDone).toBe(true);
    var ahead = planStatus({ ...base, groupsDone: 5, startDate: D(2026, 12, 28), today: D(2026, 12, 30) });
    expect(ahead.state).toBe('ahead');
    expect(ahead.aheadBy).toBe(2);
  });
  it('does not change across midnight until the calendar day changes', () => {
    var late = planStatus({ ...base, startDate: D(2026, 12, 30), today: D(2026, 12, 30, 23) });
    expect(late.state).toBe('first');
    var next = planStatus({ ...base, startDate: D(2026, 12, 30), today: D(2026, 12, 31, 0) });
    expect(next.state).toBe('behind');
    expect(next.behindBy).toBe(1);
  });
  it('a rest day (Sunday by default) is never counted as missed', () => {
    // Start Sat 2 Jan 2027, today Mon 4 Jan: only Saturday ended as a study day.
    var s = planStatus({ ...base, startDate: D(2027, 1, 2), today: D(2027, 1, 4) });
    expect(s.behindBy).toBe(1);
    // On the Sunday itself nothing new is planned.
    var sun = planStatus({ ...base, groupsDone: 1, startDate: D(2027, 1, 2), today: D(2027, 1, 3) });
    expect(sun.restToday).toBe(true);
    expect(sun.todayQuota).toBe(0);
    expect(sun.state).toBe('on_track');
  });
  it("uses the learner's own rest days", () => {
    // Rest on Mon+Tue: started Mon 28 Dec, today Wed 30 Dec → nothing ended.
    var s = planStatus({ ...base, restDays: [1, 2], startDate: D(2026, 12, 28), today: D(2026, 12, 30) });
    expect(s.state).toBe('first');
  });
  it('a pace change starts counting from its own day, not from the start date', () => {
    // 100 days in, 40 words done, switches to Light (4/day) today.
    var pace = { mode: 'light' as const, since: '2026-12-30', base: 40 };
    var s = planStatus({ ...base, pace, itemsDone: 40, startDate: D(2026, 9, 1), today: D(2026, 12, 30) });
    expect(s.behindBy).toBe(0);
    expect(s.unit).toBe('item');
    var later = planStatus({ ...base, pace, itemsDone: 44, startDate: D(2026, 9, 1), today: D(2027, 1, 2) });
    // Wed 30, Thu 31, Fri 1 ended → 12 expected, 4 done since.
    expect(later.behindBy).toBe(8);
  });
  it('finished when everything is introduced', () => {
    expect(planStatus({ ...base, groupsDone: 180, startDate: D(2026, 1, 1), today: D(2026, 12, 30) }).state).toBe('finished');
  });
  it('timezone change: status depends only on local calendar dates passed in', () => {
    // Same instant seen as two local days gives the two expected answers.
    var a = planStatus({ ...base, startDate: D(2026, 12, 30), today: D(2026, 12, 30, 22) });
    var b = planStatus({ ...base, startDate: D(2026, 12, 30), today: D(2026, 12, 31, 5) });
    expect([a.state, b.state]).toEqual(['first', 'behind']);
  });
});

describe('plan helpers', () => {
  it('countStudyDays skips rest days and handles empty ranges', () => {
    expect(countStudyDays(D(2026, 12, 28), D(2027, 1, 3), [0])).toBe(6);
    expect(countStudyDays(D(2026, 12, 30), D(2026, 12, 29), [0])).toBe(0);
  });
  it('normalizeRestDays never allows seven rest days', () => {
    expect(normalizeRestDays([0, 1, 2, 3, 4, 5, 6])).toEqual([0]);
    expect(normalizeRestDays([6, 6, 0])).toEqual([6, 0]);
    expect(normalizeRestDays('x')).toEqual([0]);
    expect(isRestDay(D(2027, 1, 3), [0])).toBe(true);
  });
  it('nextLearnChunk keeps order, takes only unseen cards, folds a single leftover in', () => {
    var batch = [10, 11, 12, 13, 14, 15, 16, 17, 18];
    expect(nextLearnChunk(batch, () => false, null)).toEqual(batch);
    expect(nextLearnChunk(batch, () => false, 4)).toEqual([10, 11, 12, 13]);
    expect(nextLearnChunk(batch, wi => wi < 14, 4)).toEqual([14, 15, 16, 17, 18]); // 5 left = 4 + 1 leftover
    expect(nextLearnChunk(batch, wi => wi < 11, null)).toEqual([11, 12, 13, 14, 15, 16, 17, 18]);
    expect(nextLearnChunk(batch, () => true, 4)).toEqual([10, 11, 12, 13]); // all seen: re-learn in the same chunks
  });
  it('projectFinish skips rest days', () => {
    // 12 items at 6/day from Sat 2 Jan 2027 → Sat + Mon (Sunday rests).
    expect(dateKey(projectFinish(D(2027, 1, 2), 12, 6, [0]))).toBe('2027-01-04');
    expect(projectFinish(D(2027, 1, 2), 0, 6, [0])).toBeNull();
  });
  it('weeks run Monday to Sunday', () => {
    expect(weekKey(D(2026, 12, 30))).toBe('2026-12-28');
    expect(weekKey(D(2027, 1, 3))).toBe('2026-12-28');
    expect(weekKey(D(2027, 1, 4))).toBe('2027-01-04');
  });
  it('a one-day override applies to that day only', () => {
    var p = normalizePace({ mode: 'regular', since: '2026-12-01', base: 0, today: { date: '2026-12-30', perDay: 3 } });
    expect(pacePerDay(p, '2026-12-30')).toBe(3);
    expect(pacePerDay(p, '2026-12-31')).toBe(6);
    expect(pacePerDay(normalizePace(null), '2026-12-30')).toBeNull();
  });
});
