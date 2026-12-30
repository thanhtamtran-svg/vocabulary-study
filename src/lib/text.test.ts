import { describe, it, expect } from 'vitest';
import { plural, pluralWord, capitalize, relativeDay, formatShort, formatMinutes, foldSearch, matchesSearch, germanArticle } from './text';

describe('plural', () => {
  it('regular nouns', () => {
    expect(plural(1, 'word')).toBe('1 word');
    expect(plural(2, 'word')).toBe('2 words');
    expect(plural(0, 'word')).toBe('0 words');
    expect(plural(1, 'day')).toBe('1 day');
    expect(plural(2, 'day')).toBe('2 days');
    expect(plural(1, 'sentence')).toBe('1 sentence');
    expect(plural(12, 'sentence')).toBe('12 sentences');
  });
  it('-es and -ies endings', () => {
    expect(plural(1, 'batch')).toBe('1 batch');
    expect(plural(2, 'batch')).toBe('2 batches');
    expect(plural(0, 'batch')).toBe('0 batches');
    expect(plural(3, 'box')).toBe('3 boxes');
    expect(plural(2, 'category')).toBe('2 categories');
    expect(plural(1, 'category')).toBe('1 category');
  });
  it('explicit plural form wins; pluralWord returns the bare word', () => {
    expect(plural(2, 'Lektion', 'Lektionen')).toBe('2 Lektionen');
    expect(plural(1, 'Lektion', 'Lektionen')).toBe('1 Lektion');
    expect(pluralWord(2, 'this')).toBe('these');
    expect(pluralWord(1, 'this')).toBe('this');
    expect(pluralWord(5, 'review')).toBe('reviews');
  });
  it('capitalize', () => {
    expect(capitalize('word')).toBe('Word');
    expect(capitalize('')).toBe('');
  });
});

describe('foldSearch / matchesSearch', () => {
  it('folds case, umlauts and ß', () => {
    expect(foldSearch('Straße')).toBe('strasse');
    expect(foldSearch('ÜBER')).toBe('uber');
    expect(foldSearch('Mädchen')).toBe('madchen');
    expect(foldSearch('  der   Name ')).toBe('der name');
    expect(foldSearch(undefined as any)).toBe('');
  });
  it('typing without a German keyboard still finds the word', () => {
    expect(matchesSearch('über', 'uber')).toBe(true);
    expect(matchesSearch('die Straße', 'strasse')).toBe(true);
    expect(matchesSearch('das Mädchen', 'madchen')).toBe(true);
    expect(matchesSearch('das Mädchen', 'maedchen')).toBe(true);
    expect(matchesSearch('hören', 'hoeren')).toBe(true);
    expect(matchesSearch('die Tür', 'tuer')).toBe(true);
  });
  it('works both ways: German typing finds the ASCII spelling', () => {
    expect(matchesSearch('die Strasse', 'Straße')).toBe(true);
    expect(matchesSearch('die Straße', 'straße')).toBe(true);
    expect(matchesSearch('uber', 'über')).toBe(true);
    expect(matchesSearch('heissen', 'heißen')).toBe(true);
    expect(matchesSearch('heißen', 'heissen')).toBe(true);
  });
  it('is case-insensitive', () => {
    expect(matchesSearch('der Name', 'NAME')).toBe(true);
    expect(matchesSearch('DER NAME', 'der name')).toBe(true);
    expect(matchesSearch('Über', 'ÜBER')).toBe(true);
  });
  it('a query with or without the article matches the stored form', () => {
    expect(matchesSearch('der Name', 'der name')).toBe(true);
    expect(matchesSearch('der Name', 'name')).toBe(true);
  });
  it('handles decomposed (NFD) umlauts and other accents', () => {
    expect(matchesSearch('u\u0308ber', 'uber')).toBe(true);
    expect(matchesSearch('das Café', 'cafe')).toBe(true);
  });
  it('an empty query matches everything; a different word does not match', () => {
    expect(matchesSearch('der Name', '')).toBe(true);
    expect(matchesSearch('der Name', '   ')).toBe(true);
    expect(matchesSearch('der Name', 'frau')).toBe(false);
    expect(matchesSearch('über', 'unter')).toBe(false);
  });
});

describe('germanArticle', () => {
  it('reads der / die / das from the stored form', () => {
    expect(germanArticle('der Name')).toBe('der');
    expect(germanArticle('die Frau')).toBe('die');
    expect(germanArticle('das Kind')).toBe('das');
  });
  it('null for words without an article', () => {
    expect(germanArticle('heißen')).toBeNull();
    expect(germanArticle('derzeit')).toBeNull();
    expect(germanArticle('dieser')).toBeNull();
    expect(germanArticle('der')).toBeNull();
    expect(germanArticle('')).toBeNull();
    expect(germanArticle(undefined as any)).toBeNull();
  });
});

describe('relativeDay', () => {
  var today = new Date(2026, 11, 30);
  var plus = (n: number) => new Date(2026, 11, 30 + n);
  it('today / tomorrow / in N days / on a date', () => {
    expect(relativeDay(today, today)).toBe('today');
    expect(relativeDay(plus(-3), today)).toBe('today'); // overdue reads as today
    expect(relativeDay(plus(1), today)).toBe('tomorrow');
    expect(relativeDay(plus(2), today)).toBe('in 2 days');
    expect(relativeDay(plus(6), today)).toBe('in 6 days');
    expect(relativeDay(plus(7), today)).toBe('on ' + formatShort(plus(7)));
  });
  it('a date a week or more away names weekday, day and month', () => {
    // 6 January 2027 is a Wednesday.
    expect(relativeDay(plus(7), today)).toMatch(/^on Wed,? 6 Jan$/);
  });
  it('is not thrown off by a daylight-saving change in between', () => {
    // Europe/US clocks change on 28-29 March 2026 / 8 March 2026.
    expect(relativeDay(new Date(2026, 2, 30), new Date(2026, 2, 28))).toBe('in 2 days');
    expect(relativeDay(new Date(2026, 2, 9), new Date(2026, 2, 7))).toBe('in 2 days');
  });
});

describe('formatMinutes', () => {
  it('minutes below an hour', () => {
    expect(formatMinutes(0)).toBe('0 min');
    expect(formatMinutes(1)).toBe('1 min');
    expect(formatMinutes(59)).toBe('59 min');
  });
  it('hours, with minutes only when there are some', () => {
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(75)).toBe('1 h 15 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(135)).toBe('2 h 15 min');
  });
});
