import { describe, it, expect } from 'vitest';
import { VOCAB_DATA } from '../vocab-data';
import { VOCAB_A11_DATA } from '../vocab-a11-data';
import { VOCAB_PATTERNS_DATA } from '../patterns-a1-data';
import { ENGLISH_VOCAB_DATA, ENGLISH_CATS } from '../english-vocab-data';
import { wordKey } from './progress';
import { uniqueKeys, stageCounts, gardenPlots } from './stats';
import { COURSES } from './course-config';

// Cross-course consistency on the REAL course data. Every number below is
// computed from the data in this test; nothing is copied from a screen.
//
// Each entry mirrors how its app wires the course:
//   App.tsx (full / a11 / patterns): words = data.words, batches = data.batches,
//     progress key = wordKey(data, wi) (lowercase, trimmed word).
//   EnglishApp.tsx: words = ENGLISH_VOCAB_DATA, progress key = String(wi),
//     batches = makeBatches(words.length, 8). makeBatches is a private function
//     of EnglishApp.tsx (not exported), so it is restated here verbatim.

function makeBatches(wordCount: number, batchSize: number) {
  var result: number[][] = [];
  for (var i = 0; i < wordCount; i += batchSize) {
    var batch: number[] = [];
    for (var j = i; j < Math.min(i + batchSize, wordCount); j++) batch.push(j);
    result.push(batch);
  }
  return result;
}

type Course = { name: string; words: any[]; cats: string[]; batches: number[][]; keyFor: (wi: number) => string;
  excludeCats: number[] | null };

var german = (name: string, data, variant: 'full' | 'a11' | 'patterns'): Course => ({
  name: name, words: data.words, cats: data.cats, batches: data.batches,
  keyFor: (wi: number) => wordKey(data, wi), excludeCats: COURSES[variant].excludeCats,
});

var courses: Course[] = [
  german('German Vocabulary (VOCAB_DATA)', VOCAB_DATA, 'full'),
  german('Schritte A1 (VOCAB_A11_DATA)', VOCAB_A11_DATA, 'a11'),
  german('Hören & Sprechen A1 (VOCAB_PATTERNS_DATA)', VOCAB_PATTERNS_DATA, 'patterns'),
  { name: 'English (ENGLISH_VOCAB_DATA)', words: ENGLISH_VOCAB_DATA as any[], cats: ENGLISH_CATS,
    batches: makeBatches(ENGLISH_VOCAB_DATA.length, 8), keyFor: (wi: number) => String(wi), excludeCats: null },
];

var distinctWords = (c: Course) => new Set(c.words.map(w => String(w[0]).toLowerCase().trim())).size;

describe.each(courses)('course counts — $name', (c) => {
  it('has words, topics and groups', () => {
    expect(c.words.length).toBeGreaterThan(0);
    expect(c.cats.length).toBeGreaterThan(0);
    expect(c.batches.length).toBeGreaterThan(0);
  });

  it('every word index appears in exactly one group', () => {
    var times = new Array(c.words.length).fill(0);
    var outOfRange: number[] = [];
    c.batches.forEach(b => b.forEach(wi => {
      if (!Number.isInteger(wi) || wi < 0 || wi >= c.words.length) outOfRange.push(wi); else times[wi]++;
    }));
    var missing = times.map((n, wi) => (n === 0 ? wi : -1)).filter(wi => wi !== -1);
    var repeated = times.map((n, wi) => (n > 1 ? wi : -1)).filter(wi => wi !== -1);
    expect(outOfRange).toEqual([]);
    expect(missing).toEqual([]);
    expect(repeated).toEqual([]);
    expect(c.batches.every(b => b.length > 0)).toBe(true);
  });

  it('the number of distinct items equals the number of distinct lowercase-trimmed words', () => {
    var u = uniqueKeys(c.words.length, c.keyFor);
    expect(u.keys.length).toBe(distinctWords(c));
    expect(new Set(u.keys).size).toBe(u.keys.length);
    expect(u.firstIdx.length).toBe(u.keys.length);
  });

  it('with no progress, the stage list adds up to that same total, all at "not started"', () => {
    var u = uniqueKeys(c.words.length, c.keyFor);
    var stages = stageCounts({}, u.keys);
    expect(stages.reduce((a, b) => a + b, 0)).toBe(u.keys.length);
    expect(stages).toEqual([u.keys.length, 0, 0, 0, 0, 0]);
  });

  it('"Practised X of Y" and the stage list agree for any progress', () => {
    // Mark every third distinct item as practised once.
    var u = uniqueKeys(c.words.length, c.keyFor);
    var progress = {}, marked = 0;
    u.keys.forEach((k, i) => {
      if (i % 3 !== 0) return;
      progress[k] = { learned: true, confidence: 3, lastReview: '2026-12-30', reviews: [{ date: '2026-12-30', conf: 3, type: 'learn' }] };
      marked++;
    });
    var stages = stageCounts(progress, u.keys);
    var total = u.keys.length;
    expect(stages.reduce((a, b) => a + b, 0)).toBe(total);
    expect(total - stages[0]).toBe(marked);                       // ProgressView: practised = total - stages[0]
    expect(stages.slice(1).reduce((a, b) => a + b, 0)).toBe(marked);
  });

  it('the plan\'s item total (distinct keys over all groups) is the same total', () => {
    // Same walk as use-study-core.ts `counts`.
    var seen = {}, total = 0;
    c.batches.forEach(b => b.forEach(wi => { var k = c.keyFor(wi); if (seen[k]) return; seen[k] = 1; total++; }));
    expect(total).toBe(uniqueKeys(c.words.length, c.keyFor).keys.length);
  });

  it('every word belongs to a real topic, and topic totals add up to the course total', () => {
    var bad = c.words.map((w, wi) => (Number.isInteger(w[2]) && w[2] >= 0 && w[2] < c.cats.length ? -1 : wi)).filter(wi => wi !== -1);
    expect(bad).toEqual([]);
    var plots = gardenPlots({}, c.cats, wi => c.words[wi][2], c.words.length, c.keyFor);
    expect(plots.reduce((a, p) => a + p.total, 0)).toBe(uniqueKeys(c.words.length, c.keyFor).keys.length);
    expect(plots.every(p => p.growth === 0)).toBe(true);
  });

  it('background-only topics named in course-config exist in the data', () => {
    (c.excludeCats || []).forEach(ci => {
      expect(c.cats[ci]).toBeTruthy();
      expect(c.words.some(w => w[2] === ci)).toBe(true);
    });
  });
});

describe('course counts — keys', () => {
  it('German progress keys are never empty and never look like an index', () => {
    courses.slice(0, 3).forEach(c => {
      var bad = c.words.map((_, wi) => c.keyFor(wi)).filter(k => !k || /^\d+$/.test(k));
      expect(bad).toEqual([]);
    });
  });
});
