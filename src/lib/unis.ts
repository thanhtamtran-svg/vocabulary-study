import { dateKey } from './dates';
import { DayStat } from './stats';

// Connection to Unis World (the learner's OKR space).
//
// There is no Unis World API available to this app, so nothing is ever sent
// anywhere from here. What exists is an honest, versioned export file the
// learner downloads and hands over themselves, plus a mock receiver used in
// tests to prove the file can be applied twice without double counting.
// The interface never says "Synced".
//
// Privacy: the file holds daily counts only. No email, no notes, no audio,
// no word list.

export const UNIS_SCHEMA = 'vocabulary-study.key-result-progress';
export const UNIS_VERSION = 1;

export type UnisUnit = 'unique_items' | 'practice_count' | 'minutes';
export var UNIS_UNITS: { id: UnisUnit; label: string; desc: string }[] = [
  { id: 'unique_items', label: 'New items practised', desc: 'Each word or sentence counts once, on the day you first practised it.' },
  { id: 'practice_count', label: 'Answers given', desc: 'Every rated card counts, including reviews and extra practice.' },
  { id: 'minutes', label: 'Active minutes', desc: 'Time measured on this device while a card was open (idle time is not counted).' },
];

export type UnisEvent = { id: string; date: string; unit: UnisUnit; value: number };

// One event per (course, key result, unit, day). The id is stable, and the
// value is that day's TOTAL, so a receiver replaces rather than adds: sending
// the same file twice, or a later file after an Undo, cannot double count.
export function buildUnisEvents(o: { course: string; krId: string; unit: UnisUnit;
  byDay: Record<string, DayStat>; minutesByDay: Record<string, number>; fromDate?: string }): UnisEvent[] {
  var days = {};
  Object.keys(o.byDay || {}).forEach(function(d) { days[d] = 1; });
  if (o.unit === 'minutes') Object.keys(o.minutesByDay || {}).forEach(function(d) { days[d] = 1; });
  return Object.keys(days).sort().filter(function(d) { return !o.fromDate || d >= o.fromDate; }).map(function(d) {
    var s = o.byDay[d];
    var value = o.unit === 'unique_items' ? (s ? s.newItems : 0)
      : o.unit === 'practice_count' ? (s ? s.ratings : 0)
      : Math.round((o.minutesByDay[d] || 0));
    return { id: [o.course, o.krId || 'kr', o.unit, d].join(':'), date: d, unit: o.unit, value: value };
  });
}

export function buildUnisExport(o: { course: string; courseTitle: string; krId: string; krName: string; unit: UnisUnit;
  byDay: Record<string, DayStat>; minutesByDay: Record<string, number>; now: Date }) {
  var events = buildUnisEvents(o);
  return {
    schema: UNIS_SCHEMA,
    version: UNIS_VERSION,
    generatedAt: o.now.toISOString(),
    generatedOn: dateKey(o.now),
    source: { app: 'Vocabulary Study', course: o.course, courseTitle: o.courseTitle },
    keyResult: { id: o.krId, name: o.krName, unit: o.unit },
    mode: 'daily-totals',   // each event REPLACES that day's value for its id
    // The file is always the complete picture for this course + key result +
    // unit. A receiver first clears every event whose id starts with `scope`,
    // so a day that an Undo emptied does not keep its old value.
    scope: [o.course, o.krId || 'kr', o.unit, ''].join(':'),
    total: events.reduce(function(a, e) { return a + e.value; }, 0),
    events: events,
  };
}

// Mock receiver: what a Unis World importer has to do with the file. Used by
// tests (and by the "check this file" preview) — it is not a network call.
export function mockUnisReceive(store: Record<string, UnisEvent>, file) {
  if (!file || file.schema !== UNIS_SCHEMA) throw new Error('Not a Vocabulary Study key-result file.');
  if (file.version > UNIS_VERSION) throw new Error('This file is from a newer version.');
  var next: Record<string, UnisEvent> = {}, changed = 0;
  Object.keys(store || {}).forEach(function(id) {
    if (file.scope && id.indexOf(file.scope) === 0) return; // replaced by this file
    next[id] = store[id];
  });
  (file.events || []).forEach(function(e: UnisEvent) {
    if (!store || !store[e.id] || store[e.id].value !== e.value) changed++;
    next[e.id] = e;
  });
  Object.keys(store || {}).forEach(function(id) { if (!next[id]) changed++; });
  var total = Object.keys(next).reduce(function(a, k) { return a + next[k].value; }, 0);
  return { store: next, changed: changed, total: total };
}
