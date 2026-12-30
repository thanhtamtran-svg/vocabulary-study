import { SUPABASE_URL, SUPABASE_KEY } from './supabase';
import { dialogueTurnsOk } from '../../supabase/functions/_shared/dialogue-turns';

const EXPLAIN_URL = SUPABASE_URL + '/functions/v1/explain-word';

// Prefer the app session token (vocab_auth_token) so explain-word sees
// the caller as authenticated — logged-in users get the higher rate
// tier (10/min vs 6/min) and may clear cached explanations. Falls back
// to the anon key for the public A1.1 course.
function explainAuthHeader() {
  var token = '';
  try { token = localStorage.getItem('vocab_auth_token') || ''; } catch (e) {}
  return 'Bearer ' + (token || SUPABASE_KEY);
}

// AI checks a learner-written sentence that uses `word` and corrects it.
// Resolves {correct, corrected, feedback}; rejects on network/AI failure so
// the caller can let the learner retry instead of scoring it.
export async function checkSentence(sentence, word, meaning, lang, opts?: { kind?: string }) {
  var res = await fetch(SUPABASE_URL + '/functions/v1/generate-ipa-def', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': explainAuthHeader() },
    body: JSON.stringify({ mode: 'check-sentence', sentence: sentence, word: word, meaning: meaning, lang: lang, kind: opts && opts.kind })
  });
  var data = await res.json().catch(function() { return {}; });
  if (!res.ok || typeof data.correct !== 'boolean') {
    throw new Error(data.error || 'Could not check the sentence.');
  }
  return data;
}

// Flashcard back: example sentences + synonym/antonym candidates for a
// German word. Reads the shared cache directly (free, no rate limit) and
// only calls the edge function for a word seen for the first time.
// Resolves {examples: [{de, en}], synonyms: [], antonyms: []} or null.
const wordExtrasCache = new Map<string, any>();
export async function fetchWordExtras(germanWord, englishWord) {
  var key = germanWord.toLowerCase().trim();
  if (wordExtrasCache.has(key)) return wordExtrasCache.get(key);
  try {
    var cacheRes = await fetch(SUPABASE_URL + '/rest/v1/vocab_word_extras?word=eq.' + encodeURIComponent(key) + '&select=examples,synonyms,antonyms', {
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY }
    });
    if (cacheRes.ok) {
      var rows = await cacheRes.json();
      if (rows && rows.length) {
        wordExtrasCache.set(key, rows[0]);
        return rows[0];
      }
    }
    var res = await fetch(SUPABASE_URL + '/functions/v1/generate-ipa-def', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': explainAuthHeader() },
      body: JSON.stringify({ mode: 'word-extras', word: germanWord, english: englishWord })
    });
    if (!res.ok) return null; // not cached: a later visit retries
    var data = await res.json();
    if (data && Array.isArray(data.examples) && data.examples.length) wordExtrasCache.set(key, data);
    return data;
  } catch (e) {
    return null;
  }
}

// In-memory request caches (session-lifetime, no TTL)
const imageCache = new Map<string, { url: string; credit: string; link: string | null } | null>();
const ipaDefCache = new Map<string, { ipa: string | null; definition: string | null }>();
const cachedExplanationCache = new Map<string, string | null>();
const explanationCache = new Map<string, string>();

// Check cache only — no API generation (fast, free)
export async function fetchWordImage(germanWord, englishWord, wordType) {
  var cacheKey = germanWord.toLowerCase().trim();
  if (imageCache.has(cacheKey)) return imageCache.get(cacheKey);
  try {
    var cacheRes = await fetch(SUPABASE_URL + '/rest/v1/vocab_images?word=eq.' + encodeURIComponent(germanWord.toLowerCase()) + '&select=image_base64', {
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY }
    });
    if (cacheRes.ok) {
      var cacheData = await cacheRes.json();
      if (cacheData && cacheData.length > 0 && cacheData[0].image_base64) {
        var cachedResult = { url: cacheData[0].image_base64, credit: 'AI Generated', link: null };
        imageCache.set(cacheKey, cachedResult);
        return cachedResult;
      }
    }
    return null;
  } catch(e) {
    console.warn('Image cache check failed:', e);
    return null;
  }
}

// Generate image via API — only called when user taps "Generate Image" button
export async function generateWordImage(germanWord, englishWord, wordType) {
  var cacheKey = germanWord.toLowerCase().trim();
  try {
    // Send the session token: without it every tap landed in the shared
    // "unauth" bucket (2/min) and a second tap often came back 429.
    var res = await fetch(SUPABASE_URL + '/functions/v1/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': explainAuthHeader() },
      body: JSON.stringify({ word: germanWord, english: englishWord, type: wordType || '' })
    });
    if (!res.ok) return null;
    var data = await res.json();
    if (data.image) {
      var genResult = { url: data.image, credit: 'AI Generated', link: null };
      imageCache.set(cacheKey, genResult);
      return genResult;
    }
    return null;
  } catch(e) {
    console.warn('Image generation failed:', e);
    return null;
  }
}

export async function fetchIPAAndDefinition(germanWord, englishWord) {
  var key = germanWord.toLowerCase().trim();
  if (ipaDefCache.has(key)) return ipaDefCache.get(key);
  try {
    // Check both caches first
    var results = await Promise.all([
      fetch(SUPABASE_URL + '/rest/v1/vocab_ipa?word=eq.' + encodeURIComponent(key) + '&select=ipa', {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY }
      }).then(function(r) { return r.ok ? r.json() : []; }),
      fetch(SUPABASE_URL + '/rest/v1/vocab_definitions?word=eq.' + encodeURIComponent(key) + '&select=definition', {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY }
      }).then(function(r) { return r.ok ? r.json() : []; })
    ]);
    // Strip the glottal stop (ʔ) from any cached IPA. The server (generate-ipa-def)
    // omits it now, but legacy cache rows still have it and fully-cached words never
    // re-hit the server — so clean it here too, the single point all IPA flows through.
    var cachedIpa = results[0]?.[0]?.ipa || null;
    if (cachedIpa) cachedIpa = cachedIpa.replace(/ʔ/g, '');
    var cachedDef = results[1]?.[0]?.definition || null;

    if (cachedIpa && cachedDef) {
      var result = { ipa: cachedIpa, definition: cachedDef };
      ipaDefCache.set(key, result);
      return result;
    }

    // Generate missing via edge function
    var res = await fetch(SUPABASE_URL + '/functions/v1/generate-ipa-def', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word: germanWord, english: englishWord })
    });
    if (!res.ok) {
      var fallback = { ipa: cachedIpa, definition: cachedDef };
      ipaDefCache.set(key, fallback);
      return fallback;
    }
    var data = await res.json();
    var genIpa = data.ipa ? data.ipa.replace(/ʔ/g, '') : data.ipa;
    var genResult = { ipa: genIpa || cachedIpa, definition: data.definition || cachedDef };
    ipaDefCache.set(key, genResult);
    return genResult;
  } catch(e) {
    return { ipa: null, definition: null };
  }
}

// Sentence-pattern courses pass {kind:'pattern'}; their cache
// rows live under the 'pat:' prefix so they never collide with words.
export type ExplainOpts = { kind?: string };

// Cache namespace per kind: 'pat:' patterns, 'exam2:' Goethe Sprechen cards
// (mini-dialogue format; must match _shared/explain-cache-key.ts).
function explainPrefix(lang, opts?: ExplainOpts) {
  var kind = opts && opts.kind;
  if (kind === 'pattern') return 'pat:';
  if (kind === 'exam2' || kind === 'exam3') return 'exam2:';
  return lang === 'en' ? 'en:' : '';
}

// Explain kind for a card: patterns course rows carry meta.pattern; exam
// practice cards also carry meta.exam and get their own "more ways" prompt.
export function explainOptsFor(meta): ExplainOpts | undefined {
  if (!meta || !meta.pattern) return undefined;
  return meta.exam ? { kind: 'exam' + meta.exam.teil } : { kind: 'pattern' };
}

export async function fetchCachedExplanation(word, lang?, opts?: ExplainOpts) {
  var isPat = !!(opts && opts.kind);
  var prefix = explainPrefix(lang, opts);
  var cacheKey = prefix + word.toLowerCase().trim();
  if (cachedExplanationCache.has(cacheKey)) return cachedExplanationCache.get(cacheKey);
  var url = SUPABASE_URL + '/rest/v1/vocab_explanations?word=eq.' + encodeURIComponent(cacheKey) + '&select=explanation';
  var res = await fetch(url, {
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': 'Bearer ' + SUPABASE_KEY
    }
  });
  if (!res.ok) return null;
  var data = await res.json();
  if (data && data.length > 0) {
    var exp = data[0].explanation;
    // German: ignore stale OLD-format explanations (headings "Key Grammar Point"
    // / "Word Family") so the app shows the Explain button and regenerates the
    // new ÖSD format on next click, instead of auto-displaying the outdated one.
    if (!isPat && lang !== 'en' && lang !== 'vi' && typeof exp === 'string' &&
        (exp.indexOf('Key Grammar Point') !== -1 || exp.indexOf('Word Family') !== -1)) {
      cachedExplanationCache.set(cacheKey, null);
      return null;
    }
    // Exam dialogues with broken A/B turns: the server regenerates them, so
    // show the button instead of the bad cached text (same check as server).
    if (prefix === 'exam2:' && typeof exp === 'string' && !dialogueTurnsOk(exp)) {
      cachedExplanationCache.set(cacheKey, null);
      return null;
    }
    cachedExplanationCache.set(cacheKey, exp);
    return exp;
  }
  cachedExplanationCache.set(cacheKey, null);
  return null;
}

export async function fetchExplanation(word, wordType, lang?, opts?: ExplainOpts) {
  var prefix = explainPrefix(lang, opts);
  var cacheKey = prefix + word.toLowerCase().trim();
  if (explanationCache.has(cacheKey)) return explanationCache.get(cacheKey);
  const res = await fetch(EXPLAIN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': explainAuthHeader()
    },
    body: JSON.stringify({ word: word, type: wordType || '', lang: lang || 'de', kind: opts && opts.kind })
  });
  if (!res.ok) throw new Error('Failed to fetch explanation');
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  explanationCache.set(cacheKey, data.explanation);
  return data.explanation;
}

// B-019: clear the server-side cached explanation for one word (and the
// in-memory caches) so the next "Explain" regenerates it. Requires the
// session token — resolves false when the server refuses (e.g. A1.1
// visitor without a login).
export async function clearExplanation(word, lang?, opts?: ExplainOpts) {
  var prefix = lang === 'vi' ? 'vi:' : explainPrefix(lang, opts);
  var cacheKey = prefix + word.toLowerCase().trim();
  explanationCache.delete(cacheKey);
  cachedExplanationCache.delete(cacheKey);
  try {
    var res = await fetch(EXPLAIN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': explainAuthHeader()
      },
      body: JSON.stringify({ word: word, lang: lang || 'de', clear: true, kind: opts && opts.kind })
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

// Which words already have a picture in the shared library. Reads only the
// word column (no image data), a page at a time. Used by the picture manager
// to list what is missing; it never creates or uploads anything.
export async function fetchImageWordList(): Promise<Set<string> | null> {
  var out = new Set<string>();
  try {
    for (var offset = 0; offset < 20000; offset += 1000) {
      var res = await fetch(SUPABASE_URL + '/rest/v1/vocab_images?select=word&order=word&limit=1000&offset=' + offset, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY }
      });
      if (!res.ok) return null;
      var rows = await res.json();
      if (!Array.isArray(rows)) return null;
      rows.forEach(function(r) { if (r && r.word) out.add(String(r.word)); });
      if (rows.length < 1000) break;
    }
    return out;
  } catch (e) {
    return null;
  }
}
