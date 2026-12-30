// Interface-language helpers (P0-06). The interface language is English;
// the target language (German / English phrases) and translations are data
// and never pass through here.

var IRREGULAR = { batch: 'batches', 'this': 'these' };

// plural(1, 'word') -> "1 word", plural(3, 'word') -> "3 words"
export function plural(n: number, noun: string, pluralForm?: string) {
  return n + ' ' + pluralWord(n, noun, pluralForm);
}

export function pluralWord(n: number, noun: string, pluralForm?: string) {
  if (n === 1) return noun;
  if (pluralForm) return pluralForm;
  if (IRREGULAR[noun]) return IRREGULAR[noun];
  if (/(s|x|ch|sh)$/.test(noun)) return noun + 'es';
  if (/[^aeiou]y$/.test(noun)) return noun.slice(0, -1) + 'ies';
  return noun + 's';
}

export function capitalize(s: string) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

// Dates in the interface language, always from the LOCAL calendar day.
export function formatDay(d: Date) {
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}
export function formatShort(d: Date) {
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
export function formatMonthDay(d: Date) {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// "today" / "tomorrow" / "in 3 days" / "on Mon 4 Jan"
export function relativeDay(target: Date, today: Date) {
  var days = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days <= 6) return 'in ' + days + ' days';
  return 'on ' + formatShort(target);
}

export function formatMinutes(min: number) {
  if (min < 60) return min + ' min';
  var h = Math.floor(min / 60), m = min % 60;
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

// Search folding (P1-08): case-insensitive, and tolerant of how learners
// type German without a German keyboard — "strasse" finds "Straße",
// "madchen" and "maedchen" both find "Mädchen".
export function foldSearch(s: string) {
  return String(s || '').toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').trim();
}
// Second folding where ae/oe/ue are read as umlauts ("maedchen" -> "madchen").
function foldDigraphs(s: string) {
  return foldSearch(s).replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');
}

// True when `query` occurs in `text` under either folding. A query with an
// article ("der name") matches the stored form; a bare noun ("name") too.
export function matchesSearch(text: string, query: string) {
  var q = foldSearch(query);
  if (!q) return true;
  var t = foldSearch(text);
  if (t.indexOf(q) !== -1) return true;
  return foldDigraphs(text).indexOf(foldDigraphs(query)) !== -1;
}

export function germanArticle(word: string): 'der' | 'die' | 'das' | null {
  var m = /^(der|die|das)\s/.exec(String(word || ''));
  return m ? (m[1] as any) : null;
}
