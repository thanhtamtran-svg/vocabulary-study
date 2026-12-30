import { describe, it, expect } from 'vitest';
import { UNIS_SCHEMA, UNIS_VERSION, UNIS_UNITS, buildUnisEvents, buildUnisExport, mockUnisReceive } from './unis';
import { dayStats } from './stats';
import { createSession, applyRating, undoRating } from './session';

var words = ['ich', 'heißen', 'der name', 'kommen'];
var resolve = (k: string) => { var i = words.indexOf(k); return i === -1 ? undefined : i; };

// What the learner's device holds; only the daily counts may leave it.
var progress = () => ({
  ich: { learned: true, lastReview: '2026-12-30', note: 'my private note', reviews: [
    { date: '2026-12-28', conf: 3, type: 'learn' }, { date: '2026-12-30', conf: 4, type: 'review' }] },
  'heißen': { learned: true, lastReview: '2026-12-28', reviews: [{ date: '2026-12-28', conf: 1, type: 'learn' }] },
  'der name': { learned: true, lastReview: '2026-12-30', reviews: [
    { date: '2026-12-30', conf: 3, type: 'learn' }, { date: '2026-12-30', conf: 3, type: 'practice' }] },
});

var opts = (over?) => Object.assign({
  course: 'german_a11', courseTitle: 'Schritte A1', krId: 'kr-7', krName: 'Learn 400 German words',
  unit: 'unique_items' as const, byDay: dayStats(progress(), resolve),
  minutesByDay: { '2026-12-28': 12.4, '2026-12-29': 3, '2026-12-30': 20.6 },
  now: new Date(2026, 11, 30, 21, 5),
}, over || {});

describe('buildUnisExport', () => {
  it('carries schema and version', () => {
    var file = buildUnisExport(opts());
    expect(file.schema).toBe(UNIS_SCHEMA);
    expect(file.schema).toBe('vocabulary-study.key-result-progress');
    expect(file.version).toBe(UNIS_VERSION);
    expect(file.version).toBe(1);
    expect(file.mode).toBe('daily-totals');
    expect(file.generatedOn).toBe('2026-12-30');
    expect(file.generatedAt).toBe(opts().now.toISOString());
    expect(file.source).toEqual({ app: 'Vocabulary Study', course: 'german_a11', courseTitle: 'Schritte A1' });
    expect(file.keyResult).toEqual({ id: 'kr-7', name: 'Learn 400 German words', unit: 'unique_items' });
  });

  it('one event per day with that day\'s total; file total is their sum', () => {
    var file = buildUnisExport(opts());
    expect(file.events).toEqual([
      { id: 'german_a11:kr-7:unique_items:2026-12-28', date: '2026-12-28', unit: 'unique_items', value: 2 },
      { id: 'german_a11:kr-7:unique_items:2026-12-30', date: '2026-12-30', unit: 'unique_items', value: 1 },
    ]);
    expect(file.total).toBe(3);
  });

  it('ids are stable: same day, same id, whenever the file is generated', () => {
    var a = buildUnisExport(opts());
    var b = buildUnisExport(opts({ now: new Date(2027, 0, 5, 8, 0) }));
    expect(b.events.map(e => e.id)).toEqual(a.events.map(e => e.id));
    expect(b.events).toEqual(a.events);
    expect(new Set(a.events.map(e => e.id)).size).toBe(a.events.length);
  });

  it('ids differ per course, key result and unit, so two exports never collide', () => {
    var id = (over) => buildUnisExport(opts(over)).events[0].id;
    var ids = [id({}), id({ course: 'german' }), id({ krId: 'kr-8' }), id({ unit: 'practice_count' })];
    expect(new Set(ids).size).toBe(4);
  });

  it('the three units count what their description says', () => {
    expect(UNIS_UNITS.map(u => u.id)).toEqual(['unique_items', 'practice_count', 'minutes']);
    var answers = buildUnisExport(opts({ unit: 'practice_count' }));
    expect(answers.events.map(e => [e.date, e.value])).toEqual([['2026-12-28', 2], ['2026-12-30', 3]]);
    expect(answers.total).toBe(5);
    var minutes = buildUnisExport(opts({ unit: 'minutes' }));
    // 29 Dec has measured time but no rating: it still gets a minutes event.
    expect(minutes.events.map(e => [e.date, e.value])).toEqual([['2026-12-28', 12], ['2026-12-29', 3], ['2026-12-30', 21]]);
    expect(minutes.total).toBe(36);
  });

  it('nothing studied: an empty, still valid file', () => {
    var file = buildUnisExport(opts({ byDay: {}, minutesByDay: {} }));
    expect(file.events).toEqual([]);
    expect(file.total).toBe(0);
    expect(mockUnisReceive({}, file)).toEqual({ store: {}, changed: 0, total: 0 });
  });

  it('buildUnisEvents can start from a date', () => {
    var ev = buildUnisEvents(Object.assign(opts(), { fromDate: '2026-12-29' }));
    expect(ev.map(e => e.date)).toEqual(['2026-12-30']);
  });
});

describe('buildUnisExport — privacy', () => {
  it('has only the documented fields', () => {
    var file = JSON.parse(JSON.stringify(buildUnisExport(opts())));
    expect(Object.keys(file).sort()).toEqual(['events', 'generatedAt', 'generatedOn', 'keyResult', 'mode', 'schema', 'scope', 'source', 'total', 'version']);
    expect(Object.keys(file.source).sort()).toEqual(['app', 'course', 'courseTitle']);
    expect(Object.keys(file.keyResult).sort()).toEqual(['id', 'name', 'unit']);
    file.events.forEach(e => expect(Object.keys(e).sort()).toEqual(['date', 'id', 'unit', 'value']));
  });

  it('contains no email, no notes and no word list, for every unit', () => {
    UNIS_UNITS.forEach(u => {
      // Extra fields a caller might pass by accident must not leak either.
      var text = JSON.stringify(buildUnisExport(opts({ unit: u.id, email: 'learner@example.test',
        notes: { ich: { text: 'my private note', at: 1 } }, progress: progress(), words: words } as any)));
      expect(text).not.toMatch(/e-?mail/i);
      expect(text).not.toContain('@');
      expect(text).not.toContain('learner');
      expect(text).not.toMatch(/note/i);
      words.forEach(w => expect(text).not.toContain(w));
      expect(text).not.toMatch(/"(progress|words|reviews|conf|token)"/);
    });
  });

  it('events hold numbers only: a date, a unit and a count', () => {
    buildUnisExport(opts()).events.forEach(e => {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof e.value).toBe('number');
      expect(Number.isInteger(e.value)).toBe(true);
    });
  });
});

describe('mockUnisReceive', () => {
  it('first receipt stores every event', () => {
    var file = buildUnisExport(opts());
    var r = mockUnisReceive({}, file);
    expect(r.changed).toBe(2);
    expect(r.total).toBe(3);
    expect(Object.keys(r.store).sort()).toEqual(file.events.map(e => e.id).sort());
  });

  it('receiving the same file twice does not double count', () => {
    var file = buildUnisExport(opts());
    var once = mockUnisReceive({}, file);
    var twice = mockUnisReceive(once.store, file);
    expect(twice.total).toBe(once.total);
    expect(twice.changed).toBe(0);
    expect(twice.store).toEqual(once.store);
    // Also when the file is regenerated later with nothing new.
    var thrice = mockUnisReceive(twice.store, buildUnisExport(opts({ now: new Date(2027, 0, 2) })));
    expect(thrice.total).toBe(3);
    expect(thrice.changed).toBe(0);
  });

  it('does not modify the store it was given', () => {
    var store = {};
    mockUnisReceive(store, buildUnisExport(opts()));
    expect(store).toEqual({});
  });

  it('a later export with more study replaces that day\'s value instead of adding to it', () => {
    var first = mockUnisReceive({}, buildUnisExport(opts()));
    var more = progress();
    more['kommen'] = { learned: true, lastReview: '2026-12-30', reviews: [{ date: '2026-12-30', conf: 3, type: 'learn' }] } as any;
    var second = mockUnisReceive(first.store, buildUnisExport(opts({ byDay: dayStats(more, resolve) })));
    expect(second.changed).toBe(1);
    expect(second.total).toBe(4); // 2 + 2, not 2 + 1 + 2
    expect(second.store['german_a11:kr-7:unique_items:2026-12-30'].value).toBe(2);
  });

  it('a later export after an Undo (lower value for the same day) replaces the earlier value', () => {
    // Real flow: two new words today, export, undo the second, export again.
    var s = createSession('learn', ['ich', 'heißen'], 1000);
    var a = applyRating({}, s, 3, { todayKey: '2026-12-30', now: 2000 });
    var b = applyRating(a.progress, a.session, 3, { todayKey: '2026-12-30', now: 3000 });
    var before = mockUnisReceive({}, buildUnisExport(opts({ byDay: dayStats(b.progress, resolve) })));
    expect(before.total).toBe(2);
    var u = undoRating(b.progress, b.session, 4000);
    var after = mockUnisReceive(before.store, buildUnisExport(opts({ byDay: dayStats(u.progress, resolve) })));
    expect(after.changed).toBe(1);
    expect(after.total).toBe(1);
    expect(after.store['german_a11:kr-7:unique_items:2026-12-30'].value).toBe(1);
  });

  // Was a bug (found by this test, fixed 2026-12-30). When the Undo takes back the ONLY
  // rating of a day, dayStats has no entry for that day any more, so
  // buildUnisEvents (unis.ts, `Object.keys(o.byDay)`) emits no event for it.
  // The receiver replaces per event id, so nothing replaces the earlier value
  // and the undone item stays counted. A zero-value event for the day (or a
  // "covers from..to" range the receiver clears first) would be needed.
  it('fixed: an Undo that empties a day leaves the earlier value at the receiver', () => {
    var s = createSession('learn', ['ich'], 1000);
    var a = applyRating({}, s, 3, { todayKey: '2026-12-30', now: 2000 });
    var before = mockUnisReceive({}, buildUnisExport(opts({ byDay: dayStats(a.progress, resolve) })));
    expect(before.total).toBe(1);
    var u = undoRating(a.progress, a.session, 3000);
    var after = mockUnisReceive(before.store, buildUnisExport(opts({ byDay: dayStats(u.progress, resolve) })));
    expect(after.total).toBe(0);
  });

  it('rejects files that are not ours, or from a newer version', () => {
    expect(() => mockUnisReceive({}, null)).toThrow('Not a Vocabulary Study key-result file.');
    expect(() => mockUnisReceive({}, { schema: 'something.else', version: 1, events: [] })).toThrow('Not a Vocabulary Study key-result file.');
    var newer = Object.assign(buildUnisExport(opts()), { version: UNIS_VERSION + 1 });
    expect(() => mockUnisReceive({}, newer)).toThrow('This file is from a newer version.');
  });
});
