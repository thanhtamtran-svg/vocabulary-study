import { describe, it, expect } from 'vitest';
import { buildHistory, computeHabit, newLedger, mergeLedger, normalizeLedger, legacyRuns, missingItems, welcomeBack,
  freshNews, recap, usualHour, statusOf, milestoneAfter, Ledger, THRESHOLD } from './habit';
import { applyRating, undoRating, createSession } from './session';
import { dateKey, parseDate, addDays } from './dates';

// Test data only: nothing here touches a real learner's storage.
var D = function(n: number) { return dateKey(addDays(parseDate('2027-03-01'), n)); };   // 2027-03-01 is a Monday
function rev(date: string, conf: number, type?: string, skill?: string, at?: number) {
  var r: any = { date: date, conf: conf, type: type || 'review', rid: date + ':' + Math.random() };
  if (skill) r.skill = skill;
  if (at) r.at = at;
  return r;
}
// n distinct words answered on `date` in a course
function words(prefix: string, date: string, n: number, conf?: number, type?: string) {
  var p = {};
  for (var i = 0; i < n; i++) p[prefix + i] = { learned: true, lastReview: date, reviews: [rev(date, conf || 3, type || 'review')] };
  return p;
}
function merge(...parts: any[]) {
  var out = {};
  parts.forEach(function(p) {
    Object.keys(p).forEach(function(k) {
      out[k] = out[k] ? Object.assign({}, out[k], { reviews: out[k].reviews.concat(p[k].reviews) }) : p[k];
    });
  });
  return out;
}
function habit(o: { ledger?: Ledger; a11?: any; pat?: any; en?: any; de?: any; legacy?: any; today: string }) {
  var ledger = o.ledger || newLedger(D(0), []);
  var history = buildHistory([{ id: 'german', progress: o.de || {} }, { id: 'german_a11', progress: o.a11 || {} },
    { id: 'german_patterns', progress: o.pat || {} }, { id: 'english', progress: o.en || {} }], ledger.exDays);
  return { h: computeHabit({ ledger: ledger, history: history, legacy: o.legacy || { de: [], en: [] }, today: o.today }), history: history, ledger: ledger };
}
// A run of qualified days D(from)..D(to) in Schritte A1 (5 words each)
function daysOf(from: number, to: number, skip?: number[]) {
  var parts = [];
  for (var i = from; i <= to; i++) if (!skip || skip.indexOf(i) === -1) parts.push(words('w' + i + '_', D(i), 5));
  return merge.apply(null, parts);
}

describe('A01 nothing but opening the app', function() {
  it('no records means no points and no streak', function() {
    var r = habit({ today: D(0) });
    expect(r.h.pts).toBe(0); expect(r.h.streak).toBe(0); expect(r.h.secured).toBe(false);
    expect(r.h.days[D(0)].status).toBe('today');
  });
});

describe('A02 the threshold', function() {
  it('4 words is not enough, the 5th secures the day, even when every answer is Again', function() {
    expect(habit({ a11: words('w', D(0), 4, 1), today: D(0) }).h.secured).toBe(false);
    var five = habit({ a11: words('w', D(0), 5, 1), today: D(0) }).h;
    expect(five.secured).toBe(true); expect(five.streak).toBe(1); expect(five.pts).toBe(15);
  });
  it('2 sentences is not enough, the 3rd is', function() {
    var s = function(n) { var p = {}; for (var i = 0; i < n; i++) p['s' + i] = { learned: true, reviews: [rev(D(0), 2, 'learn', 'speak')] }; return p; };
    expect(habit({ pat: s(2), today: D(0) }).h.secured).toBe(false);
    expect(habit({ pat: s(3), today: D(0) }).h.secured).toBe(true);
  });
  it('3 words + 1 sentence is 14: one more word or sentence does it', function() {
    var sent = { s0: { learned: true, reviews: [rev(D(0), 3, 'learn', 'listen')] } };
    var r = habit({ a11: words('w', D(0), 3), pat: sent, today: D(0) }).h;
    expect(r.pts).toBe(14); expect(r.secured).toBe(false); expect(r.need).toBe(1);
    expect(missingItems(r.need, 'word')).toBe(1); expect(missingItems(r.need, 'sentence')).toBe(1);
    expect(habit({ a11: words('w', D(0), 4), pat: sent, today: D(0) }).h.secured).toBe(true);
  });
});

describe('A03 mixes and short plans', function() {
  it('2 words + 2 sentences reach 16', function() {
    var sents = { a: { learned: true, reviews: [rev(D(0), 3, 'learn', 'speak')] }, b: { learned: true, reviews: [rev(D(0), 3, 'learn', 'speak')] } };
    expect(habit({ a11: words('w', D(0), 2), pat: sents, today: D(0) }).h.secured).toBe(true);
  });
  it('a day whose whole plan was 2 words is kept once the plan is finished', function() {
    var l = newLedger(D(0), []); l.planDone[D(0)] = { german_a11: 1 };
    expect(habit({ ledger: l, a11: words('w', D(0), 2), today: D(0) }).h.secured).toBe(true);
  });
  it('a finished plan with no answer at all does not count', function() {
    var l = newLedger(D(0), []); l.planDone[D(0)] = { german_a11: 1 };
    expect(habit({ ledger: l, today: D(0) }).h.secured).toBe(false);
  });
  it('one card of Custom Practice does not secure a day', function() {
    expect(habit({ a11: words('w', D(0), 1, 3, 'practice'), today: D(0) }).h.secured).toBe(false);
  });
});

describe('A04 no double counting', function() {
  it('the same word answered three times in one day is 3 points', function() {
    var p = { haus: { learned: true, reviews: [rev(D(0), 1), rev(D(0), 3, 'practice'), rev(D(0), 4, 'practice')] } };
    expect(habit({ a11: p, today: D(0) }).h.pts).toBe(3);
  });
  it('one sentence in Listen and in Speak counts for both skills, not twice per skill', function() {
    var p = { s: { learned: true, reviews: [rev(D(0), 3, 'learn', 'listen'), rev(D(0), 3, 'practice', 'speak'), rev(D(0), 4, 'practice', 'speak')] } };
    expect(habit({ pat: p, today: D(0) }).h.pts).toBe(10);
  });
  it('a word shared by two German courses counts once', function() {
    var p = { haus: { learned: true, reviews: [rev(D(0), 3)] } };
    expect(habit({ a11: p, de: p, today: D(0) }).h.pts).toBe(3);
  });
  it('Undo of the deciding answer takes the day back, rating again restores it, once', function() {
    var l = newLedger(D(0), []);
    var progress: any = words('w', D(0), 4);
    var s = createSession('review', ['x'], 1);
    var rated = applyRating(progress, s, 1, { todayKey: D(0), now: 2 });
    expect(habit({ ledger: l, a11: rated.progress, today: D(0) }).h.streak).toBe(1);
    var undone = undoRating(rated.progress, rated.session, 3);
    var after = habit({ ledger: l, a11: undone.progress, today: D(0) }).h;
    expect(after.secured).toBe(false); expect(after.streak).toBe(0);
    var again = applyRating(undone.progress, undone.session, 4, { todayKey: D(0), now: 4 });
    var twice = applyRating(again.progress, Object.assign({}, again.session, { pos: 0, done: false }), 2, { todayKey: D(0), now: 5 });
    expect(twice.progress.x.reviews).toHaveLength(1);
    expect(habit({ ledger: l, a11: twice.progress, today: D(0) }).h.streak).toBe(1);
  });
  it('a record with an undo tombstone that synced back is ignored', function() {
    var p: any = words('w', D(0), 5);
    p.w0.undone = [p.w0.reviews[0].rid];
    expect(habit({ a11: p, today: D(0) }).h.secured).toBe(false);
  });
});

describe('A05 streak and daily goal are separate', function() {
  it('5 of 28 secures the streak; finishing the plan later adds no second day', function() {
    var l = newLedger(D(0), []);
    expect(habit({ ledger: l, a11: words('w', D(0), 5), today: D(0) }).h.streak).toBe(1);
    l.planDone[D(0)] = { german_a11: 1 };
    var all = habit({ ledger: l, a11: words('w', D(0), 28), today: D(0) }).h;
    expect(all.streak).toBe(1); expect(all.totalDays).toBe(1);
  });
});

describe('A06 Freeze over several missed days', function() {
  // 12 qualified days D0..D11 -> one Freeze earned on day 7 (1 + 1 = 2)
  var p = daysOf(0, 11);
  it('streak 12 with 2 Freezes', function() {
    var h = habit({ a11: p, today: D(11) }).h;
    expect(h.streak).toBe(12); expect(h.freezes).toBe(2);
  });
  it('three missed study days: two protected, the third ends the streak; a reload changes nothing', function() {
    var first = habit({ a11: p, today: D(15) }).h;
    expect([first.days[D(12)].status, first.days[D(13)].status, first.days[D(14)].status]).toEqual(['protected', 'protected', 'missed']);
    expect(first.streak).toBe(0); expect(first.freezes).toBe(0); expect(first.longest).toBe(12);
    expect(first.past[first.past.length - 1].length).toBe(12);
    var again = habit({ a11: p, today: D(15) }).h;
    expect(again.freezes).toBe(0); expect(again.log.filter(function(e) { return e.kind === 'freeze-used'; })).toHaveLength(2);
  });
  it('today is never charged before it is over', function() {
    var h = habit({ a11: p, today: D(12) }).h;
    expect(h.streak).toBe(12); expect(h.freezes).toBe(2); expect(h.days[D(12)].status).toBe('today');
  });
  it('no streak, no Freeze spent', function() {
    var h = habit({ today: D(9) }).h;
    expect(h.freezes).toBe(1); expect(h.log).toHaveLength(0);
  });
  it('study that arrives late from an offline device gives the Freeze back', function() {
    var late = merge(p, words('late', D(12), 5));
    var h = habit({ a11: late, today: D(15) }).h;
    expect(h.days[D(12)].status).toBe('done');
    expect([h.days[D(13)].status, h.days[D(14)].status]).toEqual(['protected', 'protected']);
    expect(h.streak).toBe(13);
  });
});

describe('A07 earning Freezes', function() {
  it('one per 7 real study days, never more than 3, no debt', function() {
    var at = function(n) { return habit({ a11: daysOf(0, n - 1), today: D(n - 1) }).h; };
    expect(at(6).freezes).toBe(1); expect(at(6).nextFreezeIn).toBe(1);
    expect(at(7).freezes).toBe(2);
    expect(at(14).freezes).toBe(3); expect(at(14).nextFreezeIn).toBe(null);
    var h21 = at(21);
    expect(h21.freezes).toBe(3);
    expect(h21.log.filter(function(e) { return e.kind === 'freeze-full'; })).toHaveLength(1);
    // After using one, the next multiple of 7 fills it again; the skipped award is not owed.
    var h = habit({ a11: daysOf(0, 27, [21]), today: D(27) }).h;   // day 21 missed -> protected
    expect(h.days[D(21)].status).toBe('protected');
    expect(h.realDays).toBe(27); expect(h.freezes).toBe(2);
  });
  it('Undo on the 7th day takes back that Freeze and that badge only', function() {
    var seven = habit({ a11: daysOf(0, 6), today: D(6) }).h;
    expect(seven.badges.map(function(b) { return b.days; })).toEqual([1, 3, 7]);
    var six = habit({ a11: merge(daysOf(0, 5), words('w6_', D(6), 4)), today: D(6) }).h;
    expect(six.freezes).toBe(1); expect(six.streak).toBe(6);
    expect(six.badges.map(function(b) { return b.days; })).toEqual([1, 3]);
  });
});

describe('A08 rest days and vacation', function() {
  it('a rest day without study neither adds nor costs anything', function() {
    var l = newLedger(D(0), [0]);                       // Sunday = D(6)
    var h = habit({ ledger: l, a11: daysOf(0, 7, [6]), today: D(7) }).h;
    expect(h.days[D(6)].status).toBe('rest'); expect(h.streak).toBe(7); expect(h.freezes).toBe(2);
  });
  it('studying on a rest day adds a real study day', function() {
    var l = newLedger(D(0), [0]);
    expect(habit({ ledger: l, a11: daysOf(0, 6), today: D(6) }).h.streak).toBe(7);
  });
  it('a vacation protects its days without a Freeze, and study in it still counts', function() {
    var l = newLedger(D(0), []);
    l.vacations.push({ id: 'v', from: D(3), to: D(6), created: D(2) });
    var h = habit({ ledger: l, a11: merge(daysOf(0, 2), words('v', D(4), 5), daysOf(7, 7)), today: D(7) }).h;
    expect([h.days[D(3)].status, h.days[D(4)].status, h.days[D(5)].status]).toEqual(['vacation', 'done', 'vacation']);
    expect(h.streak).toBe(5); expect(h.freezes).toBe(1);
  });
  it('ending a vacation early makes the following days ordinary again', function() {
    var l = newLedger(D(0), []);
    l.vacations.push({ id: 'v', from: D(3), to: D(3), created: D(2) });   // was D3..D9, ended on D4
    var h = habit({ ledger: l, a11: daysOf(0, 2), today: D(6) }).h;
    expect(h.days[D(3)].status).toBe('vacation'); expect(h.days[D(4)].status).toBe('protected'); expect(h.days[D(5)].status).toBe('missed');
  });
  it('changing the rest days does not rewrite days already judged', function() {
    var l = newLedger(D(0), [0]);
    l.rest.push({ from: D(10), days: [] });               // Sunday stops being a rest day from D10
    var h = habit({ ledger: l, a11: daysOf(0, 5), today: D(14) }).h;
    expect(h.days[D(6)].status).toBe('rest');             // the earlier Sunday stays a rest day
    expect(h.days[D(13)].status).not.toBe('rest');        // the later Sunday is an ordinary day
  });
});

describe('A09 midnight, time zones, offline', function() {
  it('answers either side of midnight belong to the day they were given on', function() {
    var p = merge(words('a', D(0), 5), words('b', D(1), 2));
    var h = habit({ a11: p, today: D(1) }).h;
    expect(h.days[D(0)].status).toBe('done'); expect(h.days[D(1)].status).toBe('today'); expect(h.pts).toBe(6);
  });
  it('a stored date is a calendar date: it does not move when the device clock zone changes', function() {
    var p = words('a', '2027-03-28', 5);                  // the night clocks change in Europe
    var l = newLedger('2027-03-27', []);
    var h = habit({ ledger: l, a11: merge(words('z', '2027-03-27', 5), p, words('y', '2027-03-29', 5)), today: '2027-03-29' }).h;
    expect(h.streak).toBe(3);
  });
});

describe('A11 one Voca streak, per-language detail', function() {
  it('two German courses and English on one day are one study day', function() {
    var h = habit({ a11: words('a', D(0), 5), pat: { s: { learned: true, reviews: [rev(D(0), 3, 'learn', 'speak')] } }, en: words('e', D(0), 5), today: D(0) }).h;
    expect(h.streak).toBe(1); expect(h.totalDays).toBe(1);
    expect(h.lang.de.current).toBe(1); expect(h.lang.en.current).toBe(1);
  });
  it('points from two languages add up for Voca even when neither language reaches the threshold', function() {
    var h = habit({ a11: words('a', D(0), 3), en: words('e', D(0), 2), today: D(0) }).h;
    expect(h.pts).toBe(15); expect(h.secured).toBe(true);
    expect(h.lang.de.current).toBe(0); expect(h.lang.en.current).toBe(0);
  });
});

describe('A13 data from before the points rule', function() {
  var rest = [0];
  // Studied Mon..Sat of the week before, skipped Monday, cutover on Tuesday D(1)
  var dates = [D(-7), D(-6), D(-5), D(-4), D(-3), D(-2)];
  it('the old streak is carried over, not re-judged', function() {
    var l = newLedger(D(1), rest);
    var h = habit({ ledger: l, legacy: { de: dates, en: [] }, today: D(1) }).h;
    expect(h.carried).toBe(6); expect(h.streak).toBe(6); expect(h.totalDays).toBe(6); expect(h.longest).toBe(6);
    expect(h.badges.map(function(b) { return b.days; })).toEqual([1, 3]);
    expect(h.badges[0].carried).toBe(true);
    expect(statusOf(h, l, D(-3))).toBe('legacy'); expect(statusOf(h, l, D(0))).toBe('none');
  });
  it('it then continues under the new rule', function() {
    var l = newLedger(D(1), rest);
    var h = habit({ ledger: l, legacy: { de: dates, en: [] }, a11: words('n', D(1), 5), today: D(1) }).h;
    expect(h.streak).toBe(7); expect(h.badges.map(function(b) { return b.days; })).toEqual([1, 3, 7]);
  });
  it('a day already earned under the old rule before the update is kept', function() {
    var l = newLedger(D(1), rest, true);     // the old rule had recorded today when the new version first ran
    var r = habit({ ledger: l, legacy: { de: dates.concat([D(1)]), en: [] }, a11: words('n', D(1), 1), today: D(1) });
    expect(r.h.secured).toBe(true); expect(r.h.streak).toBe(7);
    expect(r.h.days[D(1)].why).toBe('earlier');      // and every screen can say why
  });
  // Review 2026-12-31, finding 01: 3 sentences -> Undo -> 2 sentences. The old
  // code path still writes today into the legacy dates after the update, and
  // an Undo does not remove it. That must not keep the day.
  it('answers given AFTER the update follow the points rule, so an Undo takes the day back', function() {
    var l = newLedger(D(1), rest);           // today was not yet a study day when the new version first ran
    var legacy = { de: dates.concat([D(1)]), en: [] };
    var s3 = { s1: { learned: true, reviews: [rev(D(1), 1, 'learn', 'speak')] }, s2: { learned: true, reviews: [rev(D(1), 3, 'learn', 'speak')] },
      s3: { learned: true, reviews: [rev(D(1), 2, 'learn', 'speak')] } };
    var three = habit({ ledger: l, legacy: legacy, pat: s3, today: D(1) }).h;
    expect(three.pts).toBe(15); expect(three.secured).toBe(true); expect(three.streak).toBe(7);
    var s2 = { s1: s3.s1, s2: s3.s2 };
    var two = habit({ ledger: l, legacy: legacy, pat: s2, today: D(1) }).h;
    expect(two.pts).toBe(10); expect(two.secured).toBe(false);
    expect(two.streak).toBe(6);              // yesterday's streak is still alive today
    expect(two.days[D(1)].status).toBe('today');
    var again = habit({ ledger: l, legacy: legacy, pat: s3, today: D(1) }).h;
    expect(again.streak).toBe(7); expect(again.totalDays).toBe(three.totalDays);   // back to 3: one day, not two
    // The next day, with only 2 sentences left on record, that day was not a study day.
    var next = habit({ ledger: l, legacy: legacy, pat: s2, today: D(2) }).h;
    expect(next.days[D(1)].status).not.toBe('done');
  });
  it('a ledger written before this field keeps its one cutover day as it was shown', function() {
    var l = normalizeLedger(JSON.parse(JSON.stringify({ v: 1, cutover: D(1), legacyRest: rest, rest: [{ from: D(1), days: rest }] })));
    expect(l.cutoverEarned).toBe(undefined);
    var h = habit({ ledger: l, legacy: { de: dates.concat([D(1)]), en: [] }, a11: words('n', D(1), 1), today: D(1) }).h;
    expect(h.secured).toBe(true);
  });
  it('an old streak that had already ended under the old rule is history, not a loss', function() {
    var l = newLedger(D(1), rest);
    var h = habit({ ledger: l, legacy: { de: [D(-20), D(-19), D(-18)], en: [] }, today: D(1) }).h;
    expect(h.streak).toBe(0); expect(h.longest).toBe(3); expect(h.past).toHaveLength(1); expect(h.log).toHaveLength(0);
  });
  it('German and English old days make one Voca history', function() {
    var runs = legacyRuns([D(-3), D(-2)].concat([D(-2), D(-1)]), rest, D(0));
    expect(runs.days).toHaveLength(3); expect(runs.runs[0].length).toBe(3);
  });
  it('running the migration twice, or merging two copies, never adds numbers together', function() {
    var a = newLedger(D(1), rest), b = newLedger(D(5), rest);
    a.planDone[D(2)] = { german_a11: 1 }; a.exDays[D(2)] = { german_a11: 4 }; a.seen = { awards: 1 };
    b.exDays[D(2)] = { german_a11: 3 }; b.vacations.push({ id: 'v', from: D(8), to: D(9), created: D(5) }); b.seen = { awards: 1 };
    var m = mergeLedger(a, b), again = mergeLedger(m, b);
    expect(m.cutover).toBe(D(1)); expect(m.exDays[D(2)].german_a11).toBe(4); expect(m.vacations).toHaveLength(1);
    expect(m.seen.awards).toBe(1); expect(again).toEqual(m);
    expect(normalizeLedger(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(normalizeLedger({ cutover: 'nonsense' })).toBeNull();
  });
  it('two devices with the same day: the merged history still counts it once', function() {
    var one = words('a', D(0), 5), two = words('a', D(0), 5);
    var h = habit({ a11: merge(one, two), today: D(0) }).h;
    expect(h.pts).toBe(15); expect(h.streak).toBe(1);
  });
});

describe('A14 after a streak ends', function() {
  var p = merge(daysOf(0, 6), daysOf(11, 13));            // 7 days, gap, 3 days
  var r = habit({ a11: p, today: D(13) });
  it('record and badges stay; reaching an old milestone again is not a second badge', function() {
    expect(r.h.streak).toBe(3); expect(r.h.longest).toBe(7);
    expect(r.h.badges.map(function(b) { return b.days; })).toEqual([1, 3, 7]);
    expect(r.h.log.filter(function(e) { return e.kind === 'badge' && e.value === 3; })).toHaveLength(1);
    expect(r.h.totalDays).toBe(10);
  });
  it('welcome back is one message', function() {
    var gone = habit({ a11: daysOf(0, 6), today: D(12) }).h;
    var w = welcomeBack(gone, D(6));
    expect(w.kind).toBe('ended'); expect(w.length).toBe(7); expect(w.longest).toBe(7);
    expect(welcomeBack(gone, D(12))).toBeNull();
    var kept = habit({ a11: daysOf(0, 6), today: D(8) }).h;
    var k = welcomeBack(kept, D(6));
    expect(k.kind).toBe('protected'); expect(k.used).toBe(1); expect(k.left).toBe(1);
    expect(welcomeBack(habit({ today: D(3) }).h, undefined)).toBeNull();     // never had a streak: newcomer
  });
  it('month recap agrees with the calendar and does not add weeks together', function() {
    var m = recap(r.h, r.history, {}, D(0), D(30));
    expect(m.studyDays).toBe(10); expect(m.longestRun).toBe(7); expect(m.newItems).toBe(50); expect(m.reviews).toBe(50);
    var w1 = recap(r.h, r.history, {}, D(0), D(6)), w2 = recap(r.h, r.history, {}, D(7), D(13));
    expect(w1.studyDays + w2.studyDays).toBe(10); expect(w2.longestRun).toBe(3);
    expect(recap(r.h, r.history, {}, D(0), D(30), 'english').newItems).toBe(0);
  });
});

describe('news, recovered words, usual hour', function() {
  it('the end-of-session news is told once', function() {
    var h = habit({ a11: daysOf(0, 6), today: D(6) }).h;
    var n = freshNews(h, {});
    expect(n.secured).toBe(true); expect(n.badge.days).toBe(7); expect(n.freeze).toBe(true);
    var told = freshNews(h, { secured: D(6), badges: { 7: D(6) }, awards: 1 });
    expect(told.secured).toBe(false); expect(told.badge).toBeNull(); expect(told.freeze).toBe(false);
  });
  it('a word rated Again and recalled on a later day counts as recovered; Mastered gets its real date', function() {
    var p = { a: { learned: true, reviews: [rev(D(0), 1, 'learn'), rev(D(1), 3)] },
      m: { learned: true, reviews: [0, 1, 2, 3, 4, 5].map(function(i) { return rev(D(i), 4, i ? 'review' : 'learn'); }) } };
    var r = habit({ a11: p, today: D(5) });
    expect(r.history.recovered).toEqual([{ date: D(1), course: 'german_a11', key: 'a' }]);
    expect(r.history.mastered).toEqual([{ date: D(5), course: 'german_a11', key: 'm' }]);
  });
  it('a usual hour is only offered with 7 study days in the last 28', function() {
    var at = function(day: number, hour: number) { var d = addDays(parseDate(D(0)), day); d.setHours(hour, 5, 0, 0); return d.getTime(); };
    var p = {};
    for (var i = 0; i < 7; i++) p['w' + i] = { learned: true, reviews: [rev(D(i), 3, 'review', undefined, at(i, i === 0 ? 8 : 20))] };
    var l = newLedger(D(0), []);
    var hist = buildHistory([{ id: 'german_a11', progress: p }]);
    expect(usualHour(hist, l, D(6))).toEqual({ hour: 20, days: 7 });
    delete p['w6'];
    expect(usualHour(buildHistory([{ id: 'german_a11', progress: p }]), l, D(6))).toBeNull();
  });
  it('milestones keep going after a year', function() {
    expect(milestoneAfter(0).days).toBe(1); expect(milestoneAfter(30).days).toBe(50);
    expect(milestoneAfter(365).days).toBe(400); expect(milestoneAfter(400).days).toBe(500);
    expect(THRESHOLD).toBe(15);
  });
});

describe('A13 resetting a course keeps the days already earned', function() {
  it('kept days still count after that course has no history left', function() {
    var before = habit({ a11: daysOf(0, 4), today: D(4) });
    expect(before.h.streak).toBe(5);
    var ledger = newLedger(D(0), []);
    Object.keys(before.h.days).forEach(function(d) { if (before.h.days[d].status === 'done') ledger.kept[d] = 1; });
    var after = habit({ ledger: ledger, a11: {}, today: D(5) });
    expect(after.h.streak).toBe(5);
    expect(after.h.totalDays).toBe(5);
    expect(after.h.secured).toBe(false);
  });
  it('kept days survive a ledger round trip and a merge, without doubling', function() {
    var a = newLedger(D(0), [0]); a.kept[D(1)] = 1; a.keptLegacy.de = ['2027-01-05'];
    var b = normalizeLedger(JSON.parse(JSON.stringify(a)));
    var m = mergeLedger(a, b);
    expect(Object.keys(m.kept)).toEqual([D(1)]);
    expect(m.keptLegacy.de).toEqual(['2027-01-05']);
    expect(mergeLedger(m, b)).toEqual(m);                        // importing twice changes nothing
    expect(normalizeLedger({ cutover: D(0) }).kept).toEqual({}); // a ledger from before this field
  });
});

describe('A14 welcome back is said once, about the latest gap only', function() {
  it('an older gap the learner already came back from is not repeated the next day', function() {
    // 7 study days (a second Freeze), two missed days, back on day 9, then day 10 not yet studied.
    var r = habit({ a11: merge(daysOf(0, 6), words('b_', D(9), 5)), today: D(10) });
    expect(r.h.streak).toBe(8);
    expect(welcomeBack(r.h, undefined)).toBe(null);
    // On the day of the return itself, before studying, it is shown.
    var back = habit({ a11: daysOf(0, 6), today: D(9) });
    expect(welcomeBack(back.h, undefined).kind).toBe('protected');
    expect(welcomeBack(back.h, D(9))).toBe(null);          // acknowledged
  });
});
