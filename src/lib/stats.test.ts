import { describe, it, expect } from 'vitest';
import { dayStats, emptyDay, weekDays, weekSummary, stageCounts, uniqueKeys, gardenPlots, reflectionWeek, GROWTH_NAMES } from './stats';
import { getMemoryStage } from './memory-stages';
import { createSession, applyRating, undoRating } from './session';
import { dateKey } from './dates';

var words = ['ich', 'heißen', 'der name', 'kommen', 'wohnen'];
var resolve = (k: string) => { var i = words.indexOf(k); return i === -1 ? undefined : i; };

// A word at an exact memory stage (1-5), built from real rating records.
function atStage(stage: number) {
  var successes = [0, 0, 1, 2, 4, 6][stage];
  var reviews = [];
  if (stage === 1) reviews.push({ date: '2026-11-01', conf: 2, type: 'learn' });
  for (var i = 0; i < successes; i++) reviews.push({ date: '2026-11-' + String(i + 1).padStart(2, '0'), conf: 4, type: i === 0 ? 'learn' : 'review' });
  var wp = { learned: true, confidence: stage === 1 ? 2 : 4, lastReview: reviews[reviews.length - 1].date, reviews: reviews };
  if (getMemoryStage(wp) !== stage) throw new Error('fixture is not at stage ' + stage);
  return wp;
}

describe('dayStats', () => {
  it('nothing practised: no days', () => {
    expect(dayStats({}, resolve)).toEqual({});
    expect(dayStats(null, resolve)).toEqual({});
  });

  it('the first lesson rating is the new item; it is not also a review', () => {
    var by = dayStats({ ich: { learned: true, reviews: [{ date: '2026-12-28', conf: 3, type: 'learn' }] } }, resolve);
    expect(by).toEqual({ '2026-12-28': { newItems: 1, reviews: 0, practice: 0, again: 0, ratings: 1 } });
  });

  it('later reviews count as reviews on their own day; the item is new only once', () => {
    var by = dayStats({ ich: { learned: true, reviews: [
      { date: '2026-12-28', conf: 3, type: 'learn' },
      { date: '2026-12-29', conf: 1, type: 'review' },
      { date: '2026-12-30', conf: 4, type: 'review' },
    ] } }, resolve);
    expect(by['2026-12-28']).toEqual({ newItems: 1, reviews: 0, practice: 0, again: 0, ratings: 1 });
    expect(by['2026-12-29']).toEqual({ newItems: 0, reviews: 1, practice: 0, again: 1, ratings: 1 });
    expect(by['2026-12-30']).toEqual({ newItems: 0, reviews: 1, practice: 0, again: 0, ratings: 1 });
  });

  it('"new" goes to the earliest date even if records are stored out of order', () => {
    var by = dayStats({ ich: { learned: true, reviews: [
      { date: '2026-12-30', conf: 4, type: 'review' },
      { date: '2026-12-28', conf: 3, type: 'learn' },
    ] } }, resolve);
    expect(by['2026-12-28'].newItems).toBe(1);
    expect(by['2026-12-30'].newItems).toBe(0);
  });

  it('extra practice is practice: not a review, not a new item', () => {
    var by = dayStats({
      ich: { learned: true, reviews: [{ date: '2026-12-28', conf: 3, type: 'learn' }, { date: '2026-12-30', conf: 1, type: 'practice' }] },
      'heißen': { reviews: [{ date: '2026-12-30', conf: 4, type: 'practice' }] }, // only ever practised
    }, resolve);
    expect(by['2026-12-30']).toEqual({ newItems: 0, reviews: 0, practice: 2, again: 1, ratings: 2 });
  });

  it('Custom Practice and Browse sessions are recorded as practice (through the real session engine)', () => {
    var progress = {};
    (['custom', 'browse'] as const).forEach((kind, i) => {
      var s = createSession(kind, [words[i]], 1000 + i);
      progress = applyRating(progress, s, 3, { todayKey: '2026-12-30', now: 2000 + i }).progress;
    });
    expect(dayStats(progress, resolve)).toEqual({ '2026-12-30': { newItems: 0, reviews: 0, practice: 2, again: 0, ratings: 2 } });
  });

  // Was a bug (found by this test, fixed 2026-12-30). stats.ts dayStats treats every record
  // whose type is not exactly 'practice' as a lesson/review rating, so a raw
  // 'custom' record — and the 'lookup' / 'exam' records the pre-2026-12 app
  // wrote into real users' progress — is counted as a NEW ITEM on its first
  // day. review.ts (reviewOverview.newToday) and memory-stages.ts only accept
  // 'learn' / 'review', so the two screens disagree for such a word.
  it('fixed: a record of type custom / lookup / exam is counted as a new item', () => {
    var by = dayStats({
      ich: { reviews: [{ date: '2026-12-30', conf: 3, type: 'custom' }] },
      'heißen': { learned: true, reviews: [{ date: '2026-12-30', conf: 3, type: 'lookup' }] },
      'der name': { learned: true, reviews: [{ date: '2026-12-30', conf: 3, type: 'exam' }] },
    }, resolve);
    expect(by['2026-12-30']).toMatchObject({ newItems: 0, reviews: 0, ratings: 3 });
  });
  it('fixed: ...and a custom-type record is not counted as practice', () => {
    var by = dayStats({ ich: { reviews: [{ date: '2026-12-30', conf: 3, type: 'custom' }] } }, resolve);
    expect(by['2026-12-30'].practice).toBe(1);
  });

  it('an undone rating is not counted (state left by undoRating)', () => {
    var s = createSession('learn', ['ich', 'heißen'], 1000);
    var a = applyRating({}, s, 1, { todayKey: '2026-12-30', now: 2000 });
    var b = applyRating(a.progress, a.session, 3, { todayKey: '2026-12-30', now: 3000 });
    expect(dayStats(b.progress, resolve)['2026-12-30']).toMatchObject({ newItems: 2, ratings: 2, again: 1 });
    var u = undoRating(b.progress, b.session, 4000);
    expect(u.progress['heißen'].undone).toEqual([s.id + ':1']);
    expect(dayStats(u.progress, resolve)).toEqual({ '2026-12-30': { newItems: 1, reviews: 0, practice: 0, again: 1, ratings: 1 } });
    var u2 = undoRating(u.progress, u.session, 5000);
    expect(dayStats(u2.progress, resolve)).toEqual({}); // the day is empty again
  });

  // Was a bug (found by this test, fixed 2026-12-30). dayStats never looks at `undone`. A
  // record whose rid is tombstoned but still sits in `reviews` is counted.
  // That state reaches a device through sync: the cloud keeps the undone
  // record next to the tombstone, and mergeProgress copies a cloud word
  // verbatim when the device has no entry for it (see review.test.ts).
  it('fixed: a record whose rid is listed in `undone` is still counted', () => {
    var by = dayStats({ ich: { learned: true, lastReview: '2026-12-30', undone: ['s1:0'],
      reviews: [{ date: '2026-12-30', conf: 1, type: 'learn', rid: 's1:0' }] } }, resolve);
    expect(by).toEqual({});
  });

  it('only this course\'s items are counted', () => {
    var by = dayStats({
      ich: { learned: true, reviews: [{ date: '2026-12-30', conf: 3, type: 'learn' }] },
      'word of another course': { learned: true, reviews: [{ date: '2026-12-30', conf: 3, type: 'learn' }] },
    }, resolve);
    expect(by['2026-12-30']).toMatchObject({ newItems: 1, ratings: 1 });
  });
});

describe('weekDays / weekSummary', () => {
  var wed = new Date(2026, 11, 30); // Wednesday

  it('a week runs Monday to Sunday', () => {
    expect(weekDays(wed).map(dateKey)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weekDays(new Date(2027, 0, 3)).map(dateKey)[0]).toBe('2026-12-28'); // Sunday belongs to the same week
    expect(weekDays(new Date(2027, 0, 4)).map(dateKey)[0]).toBe('2027-01-04');
  });

  it('adds up the days of that week only', () => {
    var by = {
      '2026-12-27': { newItems: 9, reviews: 9, practice: 9, again: 9, ratings: 27 }, // Sunday of the week before
      '2026-12-28': { newItems: 8, reviews: 0, practice: 0, again: 1, ratings: 8 },
      '2026-12-30': { newItems: 4, reviews: 12, practice: 3, again: 2, ratings: 19 },
      '2027-01-04': { newItems: 5, reviews: 5, practice: 5, again: 5, ratings: 15 }, // next Monday
    };
    expect(weekSummary(by, wed)).toEqual({ newItems: 12, reviews: 12, practice: 3, again: 3, ratings: 27, daysStudied: 2, week: '2026-12-28' });
  });

  it('an empty week is all zeros', () => {
    expect(weekSummary({}, wed)).toEqual(Object.assign(emptyDay(), { daysStudied: 0, week: '2026-12-28' }));
  });

  it('agrees with dayStats on real records', () => {
    var by = dayStats({
      ich: { learned: true, reviews: [{ date: '2026-12-28', conf: 3, type: 'learn' }, { date: '2026-12-30', conf: 4, type: 'review' }] },
      'heißen': { learned: true, reviews: [{ date: '2026-12-30', conf: 1, type: 'learn' }, { date: '2026-12-30', conf: 3, type: 'practice' }] },
    }, resolve);
    expect(weekSummary(by, wed)).toMatchObject({ newItems: 2, reviews: 1, practice: 1, again: 1, ratings: 4, daysStudied: 2 });
  });
});

describe('stageCounts', () => {
  it('empty progress: everything is at stage 0', () => {
    expect(stageCounts({}, words)).toEqual([5, 0, 0, 0, 0, 0]);
  });
  it('counts each key once, at its real stage', () => {
    var progress = { ich: atStage(1), 'heißen': atStage(2), 'der name': atStage(3), kommen: atStage(5),
      'not in this course': atStage(4) };
    var c = stageCounts(progress, words);
    expect(c).toEqual([1, 1, 1, 1, 0, 1]);
    expect(c.reduce((a, b) => a + b, 0)).toBe(words.length);
  });
  it('practice-only words stay at stage 0', () => {
    expect(stageCounts({ ich: { reviews: [{ date: '2026-12-30', conf: 4, type: 'practice' }] } }, ['ich'])).toEqual([1, 0, 0, 0, 0, 0]);
  });
});

describe('uniqueKeys', () => {
  it('duplicates collapse to one key, keeping course order and the first index', () => {
    var list = ['sie', 'ich', 'Sie', 'ihr', ' sie ', 'ihr'];
    var u = uniqueKeys(list.length, wi => list[wi].toLowerCase().trim());
    expect(u.keys).toEqual(['sie', 'ich', 'ihr']);
    expect(u.firstIdx).toEqual([0, 1, 3]);
  });
  it('no duplicates: every index; empty course: nothing', () => {
    expect(uniqueKeys(3, wi => String(wi))).toEqual({ keys: ['0', '1', '2'], firstIdx: [0, 1, 2] });
    expect(uniqueKeys(0, wi => String(wi))).toEqual({ keys: [], firstIdx: [] });
  });
});

describe('gardenPlots', () => {
  // 3 topics: 8 items, 4 items, 5 items; topic 3 ("empty") has none.
  var cats = ['Lektion 1', 'Lektion 2', 'Lektion 3', 'empty'];
  var catOfIdx = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2];
  var keyFor = (wi: number) => 'w' + wi;
  var plots = (progress) => gardenPlots(progress, cats, wi => catOfIdx[wi], catOfIdx.length, keyFor);
  var fill = (from: number, n: number, stage: number) => {
    var p = {};
    for (var i = from; i < from + n; i++) p['w' + i] = atStage(stage);
    return p;
  };

  it('nothing practised: bare soil everywhere; topics without items are left out', () => {
    var out = plots({});
    expect(out.map(p => p.name)).toEqual(['Lektion 1', 'Lektion 2', 'Lektion 3']);
    expect(out.map(p => p.total)).toEqual([8, 4, 5]);
    expect(out.every(p => p.growth === 0 && p.practised === 0)).toBe(true);
  });

  it('growth 1 (seed): something practised, under a quarter of the topic', () => {
    expect(plots(fill(0, 1, 1))[0]).toMatchObject({ cat: 0, total: 8, practised: 1, growth: 1 });
    expect(plots(fill(0, 1, 5))[0].growth).toBe(1); // one mastered word out of 8 is still a seed
  });

  it('growth 2 (sprout): at least a quarter practised', () => {
    expect(plots(fill(0, 2, 1))[0]).toMatchObject({ practised: 2, growth: 2 });
    expect(plots(fill(8, 1, 1))[1]).toMatchObject({ total: 4, practised: 1, growth: 2 });
    expect(plots(fill(0, 8, 2))[0].growth).toBe(2); // all practised, none at stage 3 yet
  });

  it('growth 3 (plant): at least half at stage 3 or better', () => {
    expect(plots(fill(0, 4, 3))[0]).toMatchObject({ s3: 4, growth: 3 });
    expect(plots(fill(0, 3, 3))[0].growth).toBe(2); // 3 of 8 is not half
    expect(plots(fill(0, 6, 4))[0].growth).toBe(3); // 75% strong: not yet 80%
  });

  it('growth 4 (in bloom): at least 80% at stage 4 or better', () => {
    expect(plots(fill(12, 4, 4))[2]).toMatchObject({ total: 5, s4: 4, growth: 4 }); // 4 of 5 = 80%
    expect(plots(fill(0, 7, 5))[0].growth).toBe(4);
    expect(plots(Object.assign(fill(0, 4, 4), fill(4, 4, 5)))[0].growth).toBe(4);
  });

  it('plots are independent, and the names cover levels 0-4', () => {
    var out = plots(Object.assign(fill(0, 1, 1), fill(8, 4, 5)));
    expect(out.map(p => p.growth)).toEqual([1, 4, 0]);
    expect(GROWTH_NAMES).toHaveLength(5);
  });

  it('a word listed twice counts once, in the topic of its first appearance', () => {
    var list = ['sie', 'ich', 'sie', 'du'];
    var catOf = [0, 0, 1, 1];
    var out = gardenPlots({ sie: atStage(2) }, ['A', 'B'], wi => catOf[wi], list.length, wi => list[wi]);
    expect(out.map(p => [p.name, p.total, p.practised])).toEqual([['A', 2, 1], ['B', 1, 0]]);
  });

  it('totals add up to the number of distinct items', () => {
    var total = plots({}).reduce((a, p) => a + p.total, 0);
    expect(total).toBe(uniqueKeys(catOfIdx.length, keyFor).keys.length);
  });
});

describe('reflectionWeek', () => {
  var studied = (keys: string[]) => {
    var by = {};
    keys.forEach(k => { by[k] = { newItems: 1, reviews: 0, practice: 0, again: 0, ratings: 1 }; });
    return by;
  };
  var none = { reflections: [] };
  var mon = new Date(2026, 11, 28), thu = new Date(2026, 11, 31), fri = new Date(2027, 0, 1),
    sat = new Date(2027, 0, 2), sun = new Date(2027, 0, 3);
  var thisWeek = '2026-12-28', lastWeek = '2026-12-21';

  it('from Friday to Sunday the current week is offered', () => {
    var by = studied(['2026-12-29']);
    expect(reflectionWeek(none, by, fri)).toBe(thisWeek);
    expect(reflectionWeek(none, by, sat)).toBe(thisWeek);
    expect(reflectionWeek(none, by, sun)).toBe(thisWeek);
  });

  it('Monday to Thursday offer last week, not the one in progress', () => {
    var by = studied(['2026-12-23', '2026-12-29']);
    expect(reflectionWeek(none, by, mon)).toBe(lastWeek);
    expect(reflectionWeek(none, by, thu)).toBe(lastWeek);
    expect(reflectionWeek(none, studied(['2026-12-29']), thu)).toBeNull(); // only this week has activity
  });

  it('a week without real activity is never offered', () => {
    expect(reflectionWeek(none, {}, fri)).toBeNull();
    expect(reflectionWeek(none, studied(['2026-12-23']), fri)).toBeNull(); // activity was the week before
    expect(reflectionWeek(none, { '2026-12-29': emptyDay() }, fri)).toBeNull();
  });

  it('not offered again once answered or dismissed', () => {
    var by = studied(['2026-12-29']);
    expect(reflectionWeek({ reflections: [{ week: thisWeek, answers: ['a', 'b', 'c'] }] }, by, fri)).toBeNull();
    expect(reflectionWeek({ reflections: [], reflectionSkipped: thisWeek }, by, fri)).toBeNull();
  });

  it('a draft, or an answer / dismissal for another week, does not hide it', () => {
    var by = studied(['2026-12-29']);
    expect(reflectionWeek({ reflections: [{ week: thisWeek, answers: ['a', '', ''], draft: true }] }, by, fri)).toBe(thisWeek);
    expect(reflectionWeek({ reflections: [{ week: lastWeek, answers: ['a', 'b', 'c'] }], reflectionSkipped: lastWeek }, by, fri)).toBe(thisWeek);
    expect(reflectionWeek({}, by, fri)).toBe(thisWeek); // extras without a reflections list
  });
});
