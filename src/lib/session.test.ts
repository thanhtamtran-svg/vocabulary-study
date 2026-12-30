import { describe, it, expect } from 'vitest';
import { createSession, applyRating, undoRating, restartSession, validateSession, summarizeSession, hasActivityOn } from './session';
import { getMemoryStage } from './memory-stages';
import { mergeProgress, progressHasNews } from './sync';

var ctx = (now, extra?) => Object.assign({ todayKey: '2026-12-30', now: now }, extra || {});
var keys = ['ich', 'heißen', 'der name'];

describe('card session — T03 / T04', () => {
  it('rating records exactly one entry and moves to the next card', () => {
    var s = createSession('learn', keys, 1000, { batchIdx: 1 });
    var r = applyRating({}, s, 2, ctx(2000));
    expect(r.session.pos).toBe(1);
    expect(r.progress.ich.reviews).toHaveLength(1);
    expect(r.progress.ich).toMatchObject({ learned: true, confidence: 2, lastReview: '2026-12-30' });
    expect(r.progress.ich.reviews[0]).toMatchObject({ conf: 2, type: 'learn', rid: s.id + ':0' });
  });
  it('a saved session resumes at the same card with the same order', () => {
    var s = createSession('learn', keys, 1000, { batchIdx: 1 });
    var r = applyRating({}, s, 2, ctx(2000));
    var restored = validateSession(JSON.parse(JSON.stringify(r.session)), k => keys.indexOf(k) !== -1);
    expect(restored.pos).toBe(1);
    expect(restored.keys).toEqual(keys);
    expect(restored.keys[restored.pos]).toBe('heißen');
  });
  it('Start over never duplicates: re-rating replaces the earlier record', () => {
    var s = createSession('learn', keys, 1000);
    var r1 = applyRating({}, s, 2, ctx(2000));
    var again = restartSession(r1.session, 3000);
    expect(again.pos).toBe(0);
    expect(r1.progress.ich.reviews).toHaveLength(1); // history untouched by restarting
    var r2 = applyRating(r1.progress, again, 4, ctx(4000));
    expect(r2.progress.ich.reviews).toHaveLength(1);
    expect(r2.progress.ich.confidence).toBe(4);
    expect(r2.session.answers).toHaveLength(1);
  });
  it('a finished session cannot be rated again (stray second tap)', () => {
    var s = createSession('review', ['ich'], 1000);
    var r = applyRating({ ich: { learned: true, lastReview: '2026-12-20', reviews: [{ date: '2026-12-20', conf: 3, type: 'learn' }] } }, s, 3, ctx(2000));
    expect(r.completed).toBe(true);
    expect(applyRating(r.progress, r.session, 3, ctx(2001))).toBeNull();
    expect(validateSession(r.session, () => true)).toBeNull(); // not resumable
  });
  it('undo restores the word exactly, including on the last card', () => {
    var before = { ich: { learned: true, confidence: 4, lastReview: '2026-12-20', exerciseCorrect: 3,
      reviews: [{ date: '2026-12-20', conf: 4, type: 'learn' }] } };
    var s = createSession('review', ['ich'], 1000);
    var r = applyRating(before, s, 1, ctx(2000));
    expect(getMemoryStage(r.progress.ich)).toBe(1);
    var u = undoRating(r.progress, r.session, 3000);
    expect(u.wasCompleted).toBe(true);
    expect(u.session.pos).toBe(0);
    expect(u.session.done).toBe(false);
    expect(u.progress.ich).toMatchObject({ learned: true, confidence: 4, lastReview: '2026-12-20', exerciseCorrect: 3 });
    expect(u.progress.ich.reviews).toEqual(before.ich.reviews);
    expect(getMemoryStage(u.progress.ich)).toBe(getMemoryStage(before.ich));
  });
  it('undo of a first-ever rating makes the word unlearned again; other words untouched', () => {
    var s = createSession('learn', keys, 1000);
    var a = applyRating({}, s, 3, ctx(2000));
    var b = applyRating(a.progress, a.session, 3, ctx(3000));
    var u = undoRating(b.progress, b.session, 4000);
    expect(u.progress['heißen'].learned).toBeUndefined();
    expect(u.progress['heißen'].reviews).toEqual([]);
    expect(u.progress.ich.reviews).toHaveLength(1);
    expect(u.session.pos).toBe(1);
    // rate again → exactly one live record
    var c = applyRating(u.progress, u.session, 4, ctx(5000));
    expect(c.progress['heißen'].reviews).toHaveLength(1);
    expect(c.progress['heißen'].undone).toBeUndefined();
    expect(undoRating({}, createSession('learn', keys, 1), 2)).toBeNull(); // nothing to undo
  });
  it('rate fast, undo, rate again, repeated on the last card: still one record per card', () => {
    var p = {}, s = createSession('learn', ['a', 'b'], 1);
    var r = applyRating(p, s, 3, ctx(10)); p = r.progress; s = r.session;
    for (var i = 0; i < 5; i++) {
      r = applyRating(p, s, 2, ctx(20 + i)); p = r.progress; s = r.session;
      expect(s.done).toBe(true);
      var u = undoRating(p, s, 30 + i); p = u.progress; s = u.session;
    }
    r = applyRating(p, s, 4, ctx(99)); p = r.progress; s = r.session;
    expect(p['a'].reviews).toHaveLength(1);
    expect(p['b'].reviews).toHaveLength(1);
    expect(p['b'].confidence).toBe(4);
    expect(summarizeSession(s)).toMatchObject({ rated: 2, total: 2, good: 1, easy: 1, again: 0, hard: 0 });
  });
  it('custom practice is logged but never changes the schedule (P2-01)', () => {
    var before = { ich: { learned: true, confidence: 3, lastReview: '2026-12-20', reviews: [{ date: '2026-12-20', conf: 3, type: 'learn' }] } };
    var s = createSession('custom', ['ich', 'neu'], 1000);
    var a = applyRating(before, s, 1, ctx(2000));
    expect(a.progress.ich.lastReview).toBe('2026-12-20');
    expect(a.progress.ich.confidence).toBe(3);
    expect(a.progress.ich.reviews[1].type).toBe('practice');
    expect(getMemoryStage(a.progress.ich)).toBe(getMemoryStage(before.ich));
    var b = applyRating(a.progress, a.session, 4, ctx(3000));
    expect(b.progress.neu.learned).toBeUndefined(); // never "introduced" by practice
    expect(hasActivityOn(b.progress, {}, '2026-12-30')).toBe(true);
    expect(hasActivityOn(before, {}, '2026-12-30')).toBe(false);
  });
  it('validateSession drops a session whose cards left the course', () => {
    var s = createSession('learn', keys, 1000);
    expect(validateSession(s, k => k !== 'der name')).toBeNull();
    expect(validateSession({ v: 99 }, () => true)).toBeNull();
    expect(validateSession(null, () => true)).toBeNull();
  });
});

describe('undo survives sync (the cloud only ever adds reviews)', () => {
  it('an undone rating that already reached the cloud does not come back', () => {
    var s = createSession('learn', ['ich'], 1000);
    var rated = applyRating({}, s, 2, ctx(2000));
    var cloud = JSON.parse(JSON.stringify(rated.progress)); // pushed before the undo
    var undone = undoRating(rated.progress, rated.session, 3000);
    var merged = mergeProgress(undone.progress, cloud);
    expect(merged.ich.reviews).toEqual([]);
    expect(merged.ich.learned).toBeFalsy();
    expect(merged.ich.lastReview).toBeUndefined();
    // ...and merging the other way round (cloud first) agrees.
    var other = mergeProgress(cloud, undone.progress);
    expect(other.ich.reviews).toEqual([]);
    expect(other.ich.learned).toBeFalsy();
  });
  it('a newer rating from another device still wins over the tombstone side', () => {
    var s = createSession('review', ['ich'], 1000);
    var before = { ich: { learned: true, confidence: 3, lastReview: '2026-12-20', reviews: [{ date: '2026-12-20', conf: 3, type: 'learn' }] } };
    var undone = undoRating(applyRating(before, s, 1, ctx(2000)).progress, applyRating(before, s, 1, ctx(2000)).session, 3000);
    var phone = { ich: { learned: true, confidence: 4, lastReview: '2026-12-31',
      reviews: [{ date: '2026-12-20', conf: 3, type: 'learn' }, { date: '2026-12-31', conf: 4, type: 'review', rid: 'x:0' }] } };
    var merged = mergeProgress(undone.progress, phone);
    expect(merged.ich.lastReview).toBe('2026-12-31');
    expect(merged.ich.reviews).toHaveLength(2);
  });
  it('merge keeps exerciseCorrect (it was silently dropped before 2026-12)', () => {
    var m = mergeProgress({ a: { learned: true, exerciseCorrect: 4, reviews: [] } }, { a: { learned: true, exerciseCorrect: 2, reviews: [] } });
    expect(m.a.exerciseCorrect).toBe(4);
  });
  it('progressHasNews is false for a copy and true for new information', () => {
    var s = createSession('learn', ['ich', 'du'], 1000);
    var a = applyRating({}, s, 3, ctx(2000));
    expect(progressHasNews(a.progress, JSON.parse(JSON.stringify(a.progress)))).toBe(false);
    var b = applyRating(a.progress, a.session, 3, ctx(3000));
    expect(progressHasNews(a.progress, b.progress)).toBe(true);
    expect(progressHasNews(b.progress, a.progress)).toBe(false);
    var u = undoRating(b.progress, b.session, 4000);
    expect(progressHasNews(b.progress, u.progress)).toBe(true);  // the undo is news
    expect(progressHasNews(u.progress, b.progress)).toBe(false); // the undone rating is not
  });
});
