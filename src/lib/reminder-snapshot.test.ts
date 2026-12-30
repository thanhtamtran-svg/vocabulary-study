import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { reminderText, ReminderSnapshot } from './reminder-snapshot';

function snap(over: Partial<ReminderSnapshot>): ReminderSnapshot {
  return Object.assign({ day: '2026-03-02', secured: false, streak: 5, nextLeft: 2, nextName: 'One Week', restDays: [0],
    vacations: [], paused: 0, due: {}, item: 'word' }, over);
}
// The service worker cannot import modules, so it carries its own copy.
var sw = fs.readFileSync('public/sw.js', 'utf8');
var body = sw.slice(sw.indexOf('// REMINDER-TEXT-START'), sw.indexOf('// REMINDER-TEXT-END'));
var swText = new Function('function pl(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }\n' + body + '\nreturn reminderText;')();

var CASES: [string, ReminderSnapshot | null, string, number][] = [
  ['no note yet', null, '2026-03-03', 2],
  ['on a break', snap({ vacations: [{ from: '2026-03-03', to: '2026-03-08' }], paused: 4 }), '2026-03-04', 3],
  ['secured today', snap({ secured: true, paused: 3 }), '2026-03-02', 1],
  ['secured yesterday is not today', snap({ secured: true, paused: 3 }), '2026-03-03', 2],
  ['rest day', snap({ paused: 2 }), '2026-03-08', 0],
  ['paused lesson', snap({ paused: 4 }), '2026-03-03', 2],
  ['one day to a milestone', snap({ secured: true, nextLeft: 1, nextName: 'One Week' }), '2026-03-03', 2],
  ['reviews waiting', snap({ due: { '2026-03-02': 3, '2026-03-03': 5, '2026-03-04': 9 } }), '2026-03-03', 2],
  ['nothing known', snap({}), '2026-03-03', 2],
];

describe('reminder words (ST-11)', function() {
  it('says what is really waiting, and asks for nothing when nothing is needed', function() {
    var out = CASES.map(function(c) { return reminderText(c[1], c[2], c[3]); });
    expect(out[0].quiet).toBe(false);
    expect(out[1]).toEqual({ body: 'You are on a break. Nothing is expected today.', quiet: true });
    expect(out[2].quiet).toBe(true);
    expect(out[3].body).toBe('3 cards left in your lesson.');
    expect(out[4]).toEqual({ body: 'Rest day: nothing is needed today.', quiet: true });
    expect(out[5].body).toBe('4 cards left in your lesson.');
    expect(out[6].body).toBe('One study day to reach One Week.');
    expect(out[7].body).toBe('8 words ready for review.');
    expect(out[8].body).toBe('A few minutes of practice keeps your streak going.');
  });
  it('the service worker copy gives the same words', function() {
    CASES.forEach(function(c) { expect(swText(c[1], c[2], c[3]), c[0]).toEqual(reminderText(c[1], c[2], c[3])); });
  });
});
