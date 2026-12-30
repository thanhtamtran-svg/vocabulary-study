import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BACKUP_VERSION, buildBackup, parseBackup, applyBackup, saveRecovery, loadRecovery, recoveryKey } from './backup';
import { defaultExtras, normalizeExtras } from './prefs';

// Minimal in-memory localStorage (tests run in the node environment).
function memoryStorage() {
  var data: Record<string, string> = {};
  return {
    getItem: (k: string) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k: string, v: string) => { data[k] = String(v); },
    removeItem: (k: string) => { delete data[k]; },
    clear: () => { data = {}; },
    _data: () => data,
  };
}

var clone = (x) => JSON.parse(JSON.stringify(x));

var progressA = () => ({
  ich: { learned: true, confidence: 3, lastReview: '2026-12-20', reviews: [
    { date: '2026-12-20', conf: 3, type: 'learn', rid: 's1:0', at: 1 },
  ] },
  'heißen': { learned: true, confidence: 2, lastReview: '2026-12-21', reviews: [
    { date: '2026-12-21', conf: 2, type: 'learn', rid: 's2:0', at: 2 },
  ] },
});

// The file: knows `ich` with the same record plus a later review, and a word
// this device has never seen.
var progressFile = () => ({
  ich: { learned: true, confidence: 4, lastReview: '2026-12-23', reviews: [
    { date: '2026-12-20', conf: 3, type: 'learn', rid: 's1:0', at: 1 },
    { date: '2026-12-23', conf: 4, type: 'review', rid: 's3:0', at: 3 },
  ] },
  'der name': { learned: true, confidence: 4, lastReview: '2026-12-22', reviews: [
    { date: '2026-12-22', conf: 4, type: 'learn', rid: 's4:0', at: 4 },
    { date: '2026-12-22', conf: 3, type: 'practice', rid: 's5:0', at: 5 },
  ] },
});

var extrasFile = () => normalizeExtras({
  favorites: { 'der name': 1 },
  notes: { ich: { text: 'from the file', at: 50 }, 'der name': { text: 'file only', at: 60 } },
  reflections: [{ week: '2026-12-14', answers: ['a', 'b', 'c'] }, { week: '2026-12-21', answers: ['file', '', ''] }],
  imageOverrides: { 'der name': { none: true, at: 1 } },
});

var fileV2 = () => JSON.stringify(buildBackup({
  course: 'german_a11', startDate: '2026-12-01', started: true, progress: progressFile(),
  exerciseProgress: { ich: { recent: [true, false], attempts: 2, correct: 1, streak: 0, lastExercise: '2026-12-23' } },
  todayCompleted: { learnCount: 1, learnedBatches: [1], reviews: {} }, completedDate: '2026-12-23',
  studyDates: ['2026-12-22', '2026-12-20', '2026-12-23'], extras: extrasFile(), now: new Date('2026-12-23T10:00:00Z'),
}));

var currentState = () => ({
  progress: progressA(),
  exerciseProgress: { ich: { recent: [true], attempts: 1, correct: 1, streak: 1, lastExercise: '2026-12-20' } },
  studyDates: ['2026-12-20', '2026-12-21'],
  extras: normalizeExtras({
    favorites: { ich: 1 },
    notes: { ich: { text: 'mine, newer', at: 99 } },
    reflections: [{ week: '2026-12-21', answers: ['mine', '', ''] }],
  }),
  startDate: '2026-12-10',
});

describe('parseBackup', () => {
  it('accepts a v1 file (no backupVersion)', () => {
    var v1 = JSON.stringify({ startDate: '2026-11-02', started: true, progress: progressFile(),
      todayCompleted: { learnCount: 0, learnedBatches: [], reviews: {} }, completedDate: '2026-11-30',
      exportDate: '2026-11-30T08:00:00.000Z' });
    var b = parseBackup(v1);
    expect(b.version).toBe(1);
    expect(b.course).toBeNull();
    expect(b.startDate).toBe('2026-11-02');
    expect(b.started).toBe(true);
    expect(b.completedDate).toBe('2026-11-30');
    expect(b.progress).toEqual(progressFile());
    expect(b.exerciseProgress).toEqual({});
    expect(b.studyDates).toEqual([]);
    expect(b.extras).toBeNull();
    expect(b.wordCount).toBe(2); // learned words only
  });

  it('accepts a v2 file made by buildBackup', () => {
    var b = parseBackup(fileV2());
    expect(b.version).toBe(2);
    expect(BACKUP_VERSION).toBe(2);
    expect(b.course).toBe('german_a11');
    expect(b.startDate).toBe('2026-12-01');
    expect(b.progress).toEqual(progressFile());
    expect(b.exerciseProgress.ich.attempts).toBe(2);
    expect(b.studyDates).toEqual(['2026-12-22', '2026-12-20', '2026-12-23']);
    expect(b.extras.notes['der name'].text).toBe('file only');
    expect(b.extras.reflections).toHaveLength(2);
    expect(b.wordCount).toBe(2);
  });

  it('drops malformed dates instead of trusting them', () => {
    var b = parseBackup(JSON.stringify({ backupVersion: 2, progress: {}, startDate: '30/12/2026',
      completedDate: 5, studyDates: ['2026-12-20', 'yesterday', null, '2026-12-21'] }));
    expect(b.startDate).toBeNull();
    expect(b.completedDate).toBeNull();
    expect(b.started).toBe(false);
    expect(b.studyDates).toEqual(['2026-12-20', '2026-12-21']);
  });

  it('rejects text that is not JSON', () => {
    expect(() => parseBackup('this is not json')).toThrow('This file is not valid JSON.');
    expect(() => parseBackup('')).toThrow('This file is not valid JSON.');
  });

  it('rejects JSON that is not a backup', () => {
    expect(() => parseBackup('[1,2,3]')).toThrow('This file is not a Vocabulary Study backup.');
    expect(() => parseBackup('null')).toThrow('This file is not a Vocabulary Study backup.');
    expect(() => parseBackup('"hello"')).toThrow('This file is not a Vocabulary Study backup.');
  });

  it('rejects a file with no progress', () => {
    expect(() => parseBackup('{}')).toThrow('This file has no progress in it.');
    expect(() => parseBackup(JSON.stringify({ backupVersion: 2, startDate: '2026-12-01' }))).toThrow('This file has no progress in it.');
    expect(() => parseBackup(JSON.stringify({ progress: [] }))).toThrow('This file has no progress in it.');
    expect(() => parseBackup(JSON.stringify({ progress: 'lots' }))).toThrow('This file has no progress in it.');
  });

  it('rejects a file from a newer version, and says what to do', () => {
    var newer = JSON.stringify({ backupVersion: BACKUP_VERSION + 1, progress: {} });
    expect(() => parseBackup(newer)).toThrow(/newer version of the app/);
    expect(() => parseBackup(newer)).toThrow(/Update the app, then import again/);
  });

  it('every rejection is a readable sentence, not a raw parser error', () => {
    ['{oops', '[]', '{}', JSON.stringify({ backupVersion: 99, progress: {} })].forEach(text => {
      var msg = '';
      try { parseBackup(text); } catch (e) { msg = e.message; }
      expect(msg).toMatch(/^This (file|backup) .+\.$/);
      expect(msg).not.toMatch(/Unexpected|token|position|undefined/i);
    });
  });
});

describe('applyBackup — merge', () => {
  it('keeps everything on both sides', () => {
    var out = applyBackup(currentState(), parseBackup(fileV2()), 'merge');
    expect(Object.keys(out.progress).sort()).toEqual(['der name', 'heißen', 'ich']);
    expect(out.progress.ich.reviews.map(r => r.rid).sort()).toEqual(['s1:0', 's3:0']);
    expect(out.progress.ich).toMatchObject({ learned: true, confidence: 4, lastReview: '2026-12-23' });
    expect(out.progress['heißen']).toEqual(progressA()['heißen']);
    expect(out.progress['der name']).toEqual(progressFile()['der name']);
    expect(out.exerciseProgress.ich).toMatchObject({ attempts: 2, correct: 1, lastExercise: '2026-12-23', recent: [true, false] });
    expect(out.studyDates).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']);
    expect(out.startDate).toBe('2026-12-01'); // the earlier of the two
  });

  it('merges notes (newer wins), favourites, reflections (one per week, this device first)', () => {
    var out = applyBackup(currentState(), parseBackup(fileV2()), 'merge');
    expect(out.extras.favorites).toEqual({ ich: 1, 'der name': 1 });
    expect(out.extras.notes.ich.text).toBe('mine, newer');
    expect(out.extras.notes['der name'].text).toBe('file only');
    expect(out.extras.reflections.map(r => r.week).sort()).toEqual(['2026-12-14', '2026-12-21']);
    expect(out.extras.reflections.filter(r => r.week === '2026-12-21')[0].answers[0]).toBe('mine');
    expect(out.extras.imageOverrides['der name']).toEqual({ none: true, at: 1 });
  });

  it('importing the same file twice gives the same result as once', () => {
    var b = parseBackup(fileV2());
    var once = applyBackup(currentState(), b, 'merge');
    var snapshot = clone(once);
    var twice = applyBackup(once, parseBackup(fileV2()), 'merge');
    expect(clone(twice)).toEqual(snapshot);
    var thrice = applyBackup(twice, parseBackup(fileV2()), 'merge');
    expect(clone(thrice)).toEqual(snapshot);
  });

  // Was a bug (found by this test, fixed 2026-12-30): a word that is in the file and on the
  // device but was never rated in a lesson (extra practice only, so it has no
  // `confidence`) gains `confidence: 0` the first time both sides hold it —
  // sync.ts mergeWord: `confidence: Math.max(l.confidence || 0, r.confidence || 0)`.
  // So the second import of the same file is not a strict no-op for that word.
  it('fixed: second import adds confidence: 0 to a practice-only word', () => {
    var practiceOnly = { kommen: { reviews: [{ date: '2026-12-22', conf: 3, type: 'practice', rid: 's9:0', at: 9 }] } };
    var b = parseBackup(JSON.stringify({ backupVersion: 2, progress: practiceOnly }));
    var cur = Object.assign(currentState(), { progress: {} });
    var once = applyBackup(cur, b, 'merge');
    expect(once.progress.kommen).toEqual(practiceOnly.kommen);
    var twice = applyBackup(once, b, 'merge');
    expect(JSON.stringify(twice.progress)).toBe(JSON.stringify(once.progress));
  });
  it('...but the practice-only word keeps one record and stays unlearned on re-import', () => {
    var practiceOnly = { kommen: { reviews: [{ date: '2026-12-22', conf: 3, type: 'practice', rid: 's9:0', at: 9 }] } };
    var b = parseBackup(JSON.stringify({ backupVersion: 2, progress: practiceOnly }));
    var once = applyBackup(Object.assign(currentState(), { progress: {} }), b, 'merge');
    var twice = applyBackup(once, b, 'merge');
    expect(twice.progress.kommen.reviews).toEqual(practiceOnly.kommen.reviews);
    expect(!!twice.progress.kommen.learned).toBe(false);
  });

  it('review records are never duplicated (each rid appears once)', () => {
    var once = applyBackup(currentState(), parseBackup(fileV2()), 'merge');
    var twice = applyBackup(once, parseBackup(fileV2()), 'merge');
    Object.keys(twice.progress).forEach(k => {
      var rids = (twice.progress[k].reviews || []).map(r => r.rid);
      expect(new Set(rids).size).toBe(rids.length);
    });
    expect(twice.progress.ich.reviews).toHaveLength(2);
    expect(twice.progress['der name'].reviews).toHaveLength(2);
    expect(twice.progress['heißen'].reviews).toHaveLength(1);
    expect(twice.studyDates).toHaveLength(new Set(twice.studyDates).size);
    expect(twice.extras.reflections).toHaveLength(2);
  });

  it('importing your own export changes nothing', () => {
    var cur = currentState();
    var own = JSON.stringify(buildBackup({ course: 'german', startDate: cur.startDate, started: true, progress: cur.progress,
      exerciseProgress: cur.exerciseProgress, todayCompleted: null, completedDate: '', studyDates: cur.studyDates,
      extras: cur.extras, now: new Date('2026-12-30T10:00:00Z') }));
    var before = clone(cur);
    expect(clone(applyBackup(cur, parseBackup(own), 'merge'))).toEqual(before);
  });

  it('a v1 file (no extras, no study dates) leaves those untouched', () => {
    var cur = currentState();
    var b = parseBackup(JSON.stringify({ startDate: '2026-12-15', started: true, progress: progressFile() }));
    var out = applyBackup(cur, b, 'merge');
    expect(out.extras).toEqual(currentState().extras);
    expect(out.studyDates).toEqual(['2026-12-20', '2026-12-21']);
    expect(out.startDate).toBe('2026-12-10'); // this device started earlier
    expect(out.progress['der name'].learned).toBe(true);
  });

  it('does not modify the current state or the parsed file', () => {
    var cur = currentState(), b = parseBackup(fileV2());
    var curCopy = clone(cur), bCopy = clone(b);
    applyBackup(cur, b, 'merge');
    expect(cur).toEqual(curCopy);
    expect(clone(b)).toEqual(bCopy);
  });
});

describe('applyBackup — replace', () => {
  it('takes the file as is', () => {
    var b = parseBackup(fileV2());
    var out = applyBackup(currentState(), b, 'replace');
    expect(out.progress).toEqual(progressFile());
    expect(out.progress['heißen']).toBeUndefined(); // only on this device: gone
    expect(out.exerciseProgress).toEqual(b.exerciseProgress);
    expect(out.studyDates).toEqual(['2026-12-20', '2026-12-22', '2026-12-23']);
    expect(out.extras).toEqual(b.extras);
    expect(out.extras.notes.ich.text).toBe('from the file');
    expect(out.startDate).toBe('2026-12-01');
  });

  it('a v1 file replaces progress but keeps this device\'s extras; missing start date keeps the current one', () => {
    var b = parseBackup(JSON.stringify({ progress: progressFile() }));
    var out = applyBackup(currentState(), b, 'replace');
    expect(out.progress).toEqual(progressFile());
    expect(out.exerciseProgress).toEqual({});
    expect(out.studyDates).toEqual([]);
    expect(out.extras).toEqual(currentState().extras);
    expect(out.startDate).toBe('2026-12-10');
  });
});

describe('buildBackup — privacy', () => {
  var storage;
  beforeEach(() => { storage = memoryStorage(); vi.stubGlobal('localStorage', storage); });
  afterEach(() => { vi.unstubAllGlobals(); });

  // Every object key anywhere in the file, except the learner's own word keys.
  function fieldNames(x, skipKeysOf: string[], path?: string): string[] {
    if (!x || typeof x !== 'object') return [];
    var out: string[] = [];
    Object.keys(x).forEach(k => {
      var p = path ? path + '.' + k : k;
      if (!Array.isArray(x) && skipKeysOf.indexOf(path || '') === -1) out.push(k);
      out = out.concat(fieldNames(x[k], skipKeysOf, p));
    });
    return out;
  }

  it('has exactly the documented top-level fields', () => {
    var file = JSON.parse(fileV2());
    expect(Object.keys(file).sort()).toEqual(['backupVersion', 'completedDate', 'course', 'exerciseProgress', 'exportDate',
      'extras', 'progress', 'startDate', 'started', 'studyDates', 'todayCompleted']);
    expect(file.backupVersion).toBe(2);
    expect(file.exportDate).toBe('2026-12-23T10:00:00.000Z');
  });

  it('contains no email, token or unfinished-session field, even when the device holds them', () => {
    storage.setItem('schritte_a11_sync_email', 'learner@example.test');
    storage.setItem('vocab_auth_token', 'tok_SECRET_123');
    storage.setItem('schritte_a11_session', JSON.stringify({ id: 'sess-unfinished', keys: ['ich'] }));
    var text = fileV2();
    var names = fieldNames(JSON.parse(text), ['progress', 'exerciseProgress', 'extras.favorites', 'extras.notes', 'extras.imageOverrides']);
    names.forEach(n => expect(n).not.toMatch(/e-?mail|token|auth|password|session/i));
    expect(text).not.toContain('learner@example.test');
    expect(text).not.toContain('tok_SECRET_123');
    expect(text).not.toContain('sess-unfinished');
    expect(text).not.toMatch(/@/);
  });

  it('defaults missing optional parts to empty', () => {
    var file = buildBackup({ course: 'german', startDate: '2026-12-01', started: true, progress: {}, exerciseProgress: undefined,
      todayCompleted: null, completedDate: '', studyDates: undefined as any, extras: defaultExtras(), now: new Date(0) });
    expect(file.exerciseProgress).toEqual({});
    expect(file.studyDates).toEqual([]);
  });
});

describe('recovery copy', () => {
  var storage;
  beforeEach(() => { storage = memoryStorage(); vi.stubGlobal('localStorage', storage); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('round trip: what was saved is what comes back', () => {
    var snapshot = { progress: progressA(), studyDates: ['2026-12-20'], extras: defaultExtras(), startDate: '2026-12-10' };
    var now = new Date('2026-12-30T09:15:00Z');
    expect(saveRecovery('schritte_a11', snapshot, 'before import', now)).toBe(true);
    expect(loadRecovery('schritte_a11')).toEqual({ reason: 'before import', savedAt: '2026-12-30T09:15:00.000Z', snapshot: clone(snapshot) });
  });

  it('is stored per course under <storageKey>_recovery', () => {
    expect(recoveryKey('german1500')).toBe('german1500_recovery');
    saveRecovery('german1500', { progress: {} }, 'x', new Date(0));
    expect(Object.keys(storage._data())).toEqual(['german1500_recovery']);
    expect(loadRecovery('schritte_a11')).toBeNull();
  });

  it('a later save replaces the earlier copy', () => {
    saveRecovery('k', { n: 1 }, 'first', new Date(0));
    saveRecovery('k', { n: 2 }, 'second', new Date(1000));
    expect(loadRecovery('k')).toMatchObject({ reason: 'second', snapshot: { n: 2 } });
  });

  it('nothing saved, or a damaged copy: null', () => {
    expect(loadRecovery('k')).toBeNull();
    storage.setItem('k_recovery', '{not json');
    expect(loadRecovery('k')).toBeNull();
    storage.setItem('k_recovery', JSON.stringify({ reason: 'x' })); // no snapshot
    expect(loadRecovery('k')).toBeNull();
  });

  it('reports a failed write (storage full) instead of throwing', () => {
    storage.setItem = () => { throw new Error('QuotaExceededError'); };
    expect(saveRecovery('k', { n: 1 }, 'x', new Date(0))).toBe(false);
    expect(loadRecovery('k')).toBeNull();
  });
});

describe('streak ledger in backups (ST-07)', () => {
  const base = { course: 'german_a11', startDate: '2026-01-05', started: true, progress: { a: { learned: true, reviews: [] } },
    exerciseProgress: {}, todayCompleted: null, completedDate: '', studyDates: ['2026-01-05'], extras: defaultExtras(), now: new Date('2026-02-01T10:00:00Z') };
  it('a backup from before the streak system still imports, with no ledger', () => {
    const old = JSON.stringify({ backupVersion: 2, course: 'german_a11', startDate: '2026-01-05', progress: base.progress, studyDates: ['2026-01-05', '2026-01-06'] });
    const b = parseBackup(old);
    expect(b.habit).toBe(null);
    expect(b.studyDates).toEqual(['2026-01-05', '2026-01-06']);   // the old streak's days come along
  });
  it('a new backup carries the ledger out and back in unchanged', () => {
    const ledger = { v: 1, cutover: '2026-01-20', legacyRest: [0], rest: [{ from: '2026-01-20', days: [0] }],
      vacations: [{ id: 'v1', from: '2026-02-10', to: '2026-02-14', created: '2026-02-01' }], planDone: { '2026-01-21': { german_a11: 1 } },
      exDays: {}, kept: {}, keptLegacy: { de: [], en: [] }, seen: {} };
    const file = JSON.stringify(buildBackup({ ...base, habit: ledger }));
    expect(parseBackup(file).habit).toEqual(ledger);
    expect(parseBackup(JSON.stringify(buildBackup(base))).habit).toBe(null);
  });
  it('a broken ledger in the file is ignored, the rest still imports', () => {
    const b = parseBackup(JSON.stringify({ ...buildBackup(base), habit: 'nonsense' }));
    expect(b.habit).toBe(null);
    expect(b.wordCount).toBe(1);
  });
});
