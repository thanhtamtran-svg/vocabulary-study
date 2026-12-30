import { describe, it, expect } from 'vitest';
import { getMemoryStage } from './memory-stages';
import { dueSummary, dueSummaryText } from './review';
import { pickContinue, pausedSession } from './continue';
import { normalizeExtras } from './prefs';
import { plural } from './text';

function rec(date: string, conf: number, type?: string) { return { date: date, conf: conf, type: type || 'review' }; }
function word(reviews, last?: string) { return { learned: true, reviews: reviews, lastReview: last || reviews[reviews.length - 1].date }; }

describe('V01: extra practice never moves the schedule', function() {
  var four = [rec('2026-01-01', 3, 'learn'), rec('2026-01-02', 3), rec('2026-01-05', 3), rec('2026-01-12', 3)];
  it('a practice Again on a Strong word keeps its stage', function() {
    var before = getMemoryStage(word(four));
    var after = getMemoryStage(word(four.concat([rec('2026-01-13', 1, 'practice')]), '2026-01-12'));
    expect(before).toBe(4);
    expect(after).toBe(before);
  });
  it('a practice Easy cannot promote a word to Mastered', function() {
    var six = four.concat([rec('2026-01-26', 3), rec('2026-02-25', 3)]);
    var before = getMemoryStage(word(six));
    var after = getMemoryStage(word(six.concat([rec('2026-02-26', 4, 'practice')]), '2026-02-25'));
    expect(after).toBe(before);
    expect(after).not.toBe(5);
  });
  it('every stage x every practice rating leaves the stage unchanged', function() {
    for (var n = 1; n <= 7; n++) {
      var base = [];
      for (var i = 0; i < n; i++) base.push(rec('2026-01-' + (10 + i), i === n - 1 && n >= 6 ? 4 : 3, i ? 'review' : 'learn'));
      var s0 = getMemoryStage(word(base));
      [1, 2, 3, 4].forEach(function(conf) {
        expect(getMemoryStage(word(base.concat([rec('2026-02-01', conf, 'practice')]), base[base.length - 1].date))).toBe(s0);
      });
    }
  });
  it('a scheduled Again still sends a Strong word back to stage 1 (the real schedule is unchanged)', function() {
    expect(getMemoryStage(word(four.concat([rec('2026-01-26', 1)])))).toBe(1);
  });
});

describe('V01: the summary states the real due dates', function() {
  var today = new Date(2026, 0, 12);
  it('groups cards by when they really come back', function() {
    var progress = {
      a: word([rec('2026-01-12', 2, 'learn')]),                                   // Hard: stage 1 -> 1 day
      a2: word([rec('2026-01-12', 1, 'learn')]),                                  // Again: stage 1 -> 1 day
      b: word([rec('2026-01-12', 3, 'learn')]),                                   // Good: stage 2 -> 3 days
      c: word([rec('2026-01-10', 3, 'learn'), rec('2026-01-12', 3)]),             // stage 3 -> 7 days
      d: { learned: false, reviews: [rec('2026-01-12', 1, 'practice')] },         // never scheduled
    };
    var s = dueSummary(progress, ['a', 'a2', 'b', 'c', 'd'], today);
    expect(s.unscheduled).toBe(1);
    expect(dueSummaryText(s, function(n) { return plural(n, 'word'); })).toBe('2 words tomorrow \u00B7 1 word in 3 days \u00B7 1 word in 7 days');
  });
  it('says nothing when no card has a schedule', function() {
    expect(dueSummary({}, ['x'], today).groups.length).toBe(0);
  });
});

describe('V02 / V03: what "Continue" points at', function() {
  var paused = { keys: ['a', 'b', 'c'], pos: 1, answers: [{ key: 'a' }], updatedAt: 100 };
  it('a course that was only opened does not steal the block', function() {
    var t = pickContinue([
      { id: 'a11', started: true, session: paused },
      { id: 'patterns', started: true, session: { keys: ['x', 'y'], pos: 0, answers: [], updatedAt: 999 } },
    ], 'a11');
    expect(t).toEqual({ id: 'a11', kind: 'resume', pos: 1, total: 3 });
  });
  it('with two paused lessons the most recently answered wins', function() {
    var t = pickContinue([
      { id: 'a11', started: true, session: paused },
      { id: 'patterns', started: true, session: Object.assign({}, paused, { updatedAt: 200, pos: 2 }) },
    ], 'a11');
    expect(t.id).toBe('patterns');
    expect(t.pos).toBe(2);
  });
  it('falls back to the course last answered in, then to nothing', function() {
    expect(pickContinue([{ id: 'a11', started: true, session: null }], 'a11')).toEqual({ id: 'a11', kind: 'course' });
    expect(pickContinue([{ id: 'a11', started: true, session: null }], null)).toBe(null);
    expect(pickContinue([{ id: 'a11', started: false, session: paused }], 'a11')).toBe(null);
  });
  it('a finished or broken record is not a paused lesson', function() {
    expect(pausedSession(Object.assign({}, paused, { done: true }))).toBe(null);
    expect(pausedSession(Object.assign({}, paused, { pos: 3 }))).toBe(null);
    expect(pausedSession({ pos: 1 })).toBe(null);
    expect(pausedSession('junk')).toBe(null);
  });
});

describe('Independent scope: the retired link field', function() {
  it('old stored extras with the field still load, and it is not deleted', function() {
    var old = { v: 1, favorites: { ich: 1 }, notes: { ich: 'I' }, unis: { enabled: true, krId: 'KR-1', krName: 'x', unit: 'minutes' } };
    var x: any = normalizeExtras(old);
    expect(x.favorites).toEqual({ ich: 1 });
    expect(x.notes.ich).toBe('I');
    expect(x.unis.krId).toBe('KR-1');
  });
  it('new extras do not create the field', function() {
    expect('unis' in (normalizeExtras(null) as any)).toBe(false);
  });
});

import { createSession, applyRating, undoRating } from './session';
import { previewNextReview } from './review';
import { getReviewInterval } from './memory-stages';
import { skillCounts } from './stats';
import { ratingQuestion, SKILL_RATING } from '../components/ConfidenceButtons';
import { mergeProgress } from './sync';

describe('V06: the skill actually practised is recorded', function() {
  it('stores the skill on the rating, and Undo removes it again', function() {
    var s = createSession('learn', ['a', 'b'], 1000);
    var r1 = applyRating({}, s, 3, { todayKey: '2026-01-12', now: 2000, skill: 'listen' });
    expect(r1.progress.a.reviews[0].skill).toBe('listen');
    var r2 = applyRating(r1.progress, r1.session, 2, { todayKey: '2026-01-12', now: 3000, skill: 'speak' });
    expect(skillCounts(r2.progress, ['a', 'b'])).toEqual({ speak: 1, listen: 1, respond: 0, unknown: 0 });
    var u = undoRating(r2.progress, r2.session, 4000);
    expect(skillCounts(u.progress, ['a', 'b'])).toEqual({ speak: 0, listen: 1, respond: 0, unknown: 0 });
  });
  it('old answers without a skill stay undetermined', function() {
    var old = { a: word([rec('2026-01-01', 3, 'learn'), rec('2026-01-02', 3)]) };
    expect(skillCounts(old, ['a'])).toEqual({ speak: 0, listen: 0, respond: 0, unknown: 2 });
  });
  it('the skill survives a sync merge', function() {
    var s = createSession('learn', ['a'], 1000);
    var r = applyRating({}, s, 3, { todayKey: '2026-01-12', now: 2000, skill: 'respond' });
    var merged = mergeProgress(r.progress, { a: word([rec('2026-01-10', 3, 'learn')]) });
    expect(merged.a.reviews.some(function(x) { return x.skill === 'respond'; })).toBe(true);
  });
  it('asks a question that fits the skill, with four descriptions each', function() {
    expect(ratingQuestion(undefined, 'word')).toBe('How well did you remember this word?');
    expect(ratingQuestion('listen', 'sentence')).toMatch(/understand/);
    expect(ratingQuestion('speak', 'sentence')).toMatch(/say the sentence/);
    expect(ratingQuestion('respond', 'sentence')).toMatch(/reply/);
    ['listen', 'speak', 'respond'].forEach(function(k) { expect(SKILL_RATING[k].desc.length).toBe(4); });
  });
});

describe('V09: what each button shows is what the schedule then does', function() {
  // One history per starting stage (0 = never learned).
  var histories = [
    null,
    word([rec('2026-01-01', 2, 'learn')]),
    word([rec('2026-01-01', 3, 'learn')]),
    word([rec('2026-01-01', 3, 'learn'), rec('2026-01-02', 3)]),
    word([rec('2026-01-01', 3, 'learn'), rec('2026-01-02', 3), rec('2026-01-05', 3), rec('2026-01-12', 3)]),
    word([rec('2026-01-01', 3, 'learn'), rec('2026-01-02', 3), rec('2026-01-05', 3), rec('2026-01-12', 3), rec('2026-01-26', 3), rec('2026-02-25', 4)]),
  ];
  it('starting stages are 0 to 5', function() {
    expect(histories.map(function(h) { return getMemoryStage(h); })).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('preview equals the saved result for every stage and rating', function() {
    var table = [];
    histories.forEach(function(h, stage) {
      var row = [];
      [1, 2, 3, 4].forEach(function(conf) {
        var kind: any = stage === 0 ? 'learn' : 'review';
        var shown = previewNextReview(h, conf, '2026-03-30', kind);
        var s = createSession(kind, ['k'], 1000);
        var res = applyRating(h ? { k: h } : {}, s, conf, { todayKey: '2026-03-30', now: 2000 });
        var actual = getMemoryStage(res.progress.k);
        expect(shown.stage).toBe(actual);
        expect(shown.days).toBe(getReviewInterval(actual));
        row.push(shown.days);
      });
      table.push(row);
    });
    // Days until the next review, by starting stage (rows) and Again/Hard/Good/Easy.
    expect(table).toEqual([
      [1, 1, 3, 3],
      [1, 1, 3, 3],
      [1, 1, 7, 7],
      [1, 1, 7, 7],
      [1, 1, 14, 14],
      [1, 1, 14, 30],
    ]);
  });
});

import { buildBackup, parseBackup, applyBackup } from './backup';

describe('Independent scope: backups', function() {
  var oldFile = JSON.stringify({
    backupVersion: 2, course: 'german_a11', startDate: '2026-12-01', started: true,
    progress: { ich: word([rec('2026-12-20', 3, 'learn')]) }, exerciseProgress: {},
    todayCompleted: { learnCount: 0, learnedBatches: [], reviews: {} }, completedDate: '2026-12-20',
    studyDates: ['2026-12-20'],
    extras: { v: 1, favorites: { ich: 1 }, notes: { ich: { text: 'I', at: 1 } }, reflections: [],
      unis: { enabled: true, krId: 'KR-7', krName: 'Learn 300 words', unit: 'minutes' } },
    exportDate: '2026-12-20T08:00:00.000Z',
  });
  it('an old backup with the retired link still imports its learning data', function() {
    var b = parseBackup(oldFile);
    expect(b.progress.ich.learned).toBe(true);
    expect(b.extras.favorites).toEqual({ ich: 1 });
    expect(b.extras.notes.ich.text).toBe('I');
    expect('unis' in (b.extras as any)).toBe(false);
    var merged = applyBackup({ progress: {}, exerciseProgress: {}, studyDates: [], extras: normalizeExtras(null), startDate: '2026-12-10' }, b, 'merge');
    expect(merged.progress.ich.learned).toBe(true);
    expect(merged.extras.notes.ich.text).toBe('I');
  });
  it('a new backup does not carry the retired field, even if the device still stores it', function() {
    var stored: any = normalizeExtras({ notes: { a: { text: 'n', at: 1 } }, unis: { enabled: true, krId: 'KR-7' } });
    expect(stored.unis.krId).toBe('KR-7');               // still on the device, untouched
    var file: any = buildBackup({ course: 'german_a11', startDate: '2026-12-01', started: true, progress: {}, exerciseProgress: {},
      todayCompleted: {}, completedDate: '2026-12-20', studyDates: [], extras: stored, now: new Date(2026, 11, 30) });
    expect(JSON.stringify(file)).not.toMatch(/unis|KR-7/);
    expect(file.extras.notes.a.text).toBe('n');
  });
});
