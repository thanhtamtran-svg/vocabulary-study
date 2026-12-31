import { describe, it, expect } from 'vitest';
import { pickQuick } from './quick';
import { createSession, applyRating, undoRating, validateSession } from './session';
import { mergeProgress } from './sync';
import { parseDate } from './dates';

var TODAY = parseDate('2027-03-10');
function item(last: string, confs: number[], dates?: string[]) {
  return { learned: true, confidence: confs[confs.length - 1], lastReview: last,
    reviews: confs.map(function(c, i) { return { date: dates ? dates[i] : last, conf: c, type: i === 0 ? 'learn' : 'review' }; }) };
}

describe('A10 Quick Practice: what goes in', function() {
  var progress = {
    due1: item('2027-03-01', [3]),                     // long overdue
    again: item('2027-03-09', [1, 4], ['2027-03-05', '2027-03-09']),
    hard: item('2027-03-09', [2, 4], ['2027-03-05', '2027-03-09']),
    fresh: item('2027-03-09', [4, 4], ['2027-03-08', '2027-03-09']),
    old: item('2027-02-20', [4, 4, 4, 4, 4, 4, 4], ['2027-01-01', '2027-01-02', '2027-01-05', '2027-01-12', '2027-01-25', '2027-02-10', '2027-02-20']),
    unseen: undefined,
  };
  var keys = ['old', 'fresh', 'hard', 'again', 'due1', 'unseen'];

  it('due first, then Again, then Hard, and never a new item', function() {
    var q = pickQuick({ progress: progress, keys: keys, today: TODAY, size: 5 });
    expect(q.keys.indexOf('unseen')).toBe(-1);
    expect(q.keys[0]).toBe('due1');
    expect(q.types[0]).toBe('review');
    expect(q.keys.indexOf('again')).toBeLessThan(q.keys.indexOf('hard'));
    expect(q.keys.indexOf('hard')).toBeLessThan(q.keys.indexOf('fresh'));
    expect(new Set(q.keys).size).toBe(q.keys.length);
    q.keys.forEach(function(k, i) { if (k !== 'due1' && k !== 'old') expect(q.types[i]).toBe('practice'); });
  });
  it('says how many there really are, and leaves out cards waiting in the paused lesson', function() {
    var q = pickQuick({ progress: progress, keys: keys, today: TODAY, size: 5, exclude: { due1: 1, again: 1, hard: 1 } });
    expect(q.keys.length).toBe(2);
    expect(q.available).toBe(2);
    expect(pickQuick({ progress: {}, keys: keys, today: TODAY, size: 5 }).keys).toEqual([]);
  });
});

describe('A10 Quick Practice: what an answer does', function() {
  var base = { due1: item('2027-03-01', [3]), extra: item('2027-03-09', [4]) };
  function run() {
    var s = createSession('quick', ['due1', 'extra'], 1000, { types: ['review', 'practice'] });
    var a = applyRating(base, s, 4, { todayKey: '2027-03-10', now: 2000 });
    var b = applyRating(a.progress, a.session, 1, { todayKey: '2027-03-10', now: 3000 });
    return { a: a, b: b };
  }
  it('a due card is a real review (once), a card that is not due is extra practice', function() {
    var r = run();
    expect(r.a.progress.due1.lastReview).toBe('2027-03-10');
    expect(r.a.progress.due1.reviews[1].type).toBe('review');
    expect(r.b.progress.extra.lastReview).toBe('2027-03-09');       // date untouched
    expect(r.b.progress.extra.confidence).toBe(4);                  // an "Again" in extra practice does not reset it
    expect(r.b.progress.extra.reviews[1].type).toBe('practice');
    expect(r.b.session.done).toBe(true);
  });
  it('a card reviewed elsewhere in the meantime is downgraded to extra practice', function() {
    var s = createSession('quick', ['due1'], 1000, { types: ['review'] });
    var reviewed = { due1: Object.assign({}, base.due1, { lastReview: '2027-03-10', reviews: (base.due1.reviews as any[]).concat([{ date: '2027-03-10', conf: 3, type: 'review', rid: 'other:0' }]) }) };
    var r = applyRating(reviewed, s, 4, { todayKey: '2027-03-10', now: 2000, type: 'practice' });
    expect(r.progress.due1.reviews.filter(function(x) { return x.type === 'review'; }).length).toBe(1);
    expect(r.progress.due1.confidence).toBe(reviewed.due1.confidence);
  });
  it('Undo puts both kinds back exactly, and sync cannot bring the undone answer back', function() {
    var r = run();
    var u1 = undoRating(r.b.progress, r.b.session, 4000);
    expect(u1.progress.extra.reviews.length).toBe(1);
    var u2 = undoRating(u1.progress, u1.session, 5000);
    expect(u2.progress.due1.lastReview).toBe('2027-03-01');
    expect(u2.progress.due1.confidence).toBe(3);
    var merged = mergeProgress(u2.progress, r.b.progress);
    expect(merged.due1.reviews.filter(function(x) { return x.date === '2027-03-10'; }).length).toBe(0);
  });
  it('a paused quick round reloads with its per-card kinds', function() {
    var r = run();
    var back = validateSession(JSON.parse(JSON.stringify(r.a.session)), function() { return true; });
    expect(back.kind).toBe('quick');
    expect(back.types).toEqual(['review', 'practice']);
    expect(back.pos).toBe(1);
  });
});

describe('review what is due first, while a lesson is paused', function() {
  it('dueOnly takes real reviews only and never fills up with extra practice', function() {
    var progress = { d1: item('2027-03-01', [3]), d2: item('2027-03-02', [3]), fresh: item('2027-03-09', [4]) };
    var q = pickQuick({ progress: progress, keys: ['fresh', 'd1', 'd2'], today: TODAY, size: 5, dueOnly: true });
    expect(q.keys.slice().sort()).toEqual(['d1', 'd2']);
    expect(q.types).toEqual(['review', 'review']);
    expect(pickQuick({ progress: { fresh: progress.fresh }, keys: ['fresh'], today: TODAY, size: 5, dueOnly: true }).keys).toEqual([]);
  });
});
