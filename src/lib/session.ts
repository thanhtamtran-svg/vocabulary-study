// Flashcard session engine (P0-03 resume, P0-10 undo, T04 no double counting).
//
// A session is a plain object that is saved to localStorage after every
// rating, so Back, reload, closing the tab or switching course can all pick
// up at the same card. Every function here is pure: (progress, session) in,
// new copies out. The React hook in use-card-session.ts does the storage.
//
// Data flow:  course data -> session.keys (stable progress keys, in order)
//             rating -> ONE review record per (session, card) -> progress
//             progress -> memory stage -> due dates -> Home / Progress / Garden
//
// One rating per card per session: each record carries rid = "<session id>:
// <position>". Rating the same card again in the same session (double tap,
// Start over, Undo + re-rate) REPLACES that record instead of appending, so
// counters, schedule and streak can never be doubled.

export const SESSION_VERSION = 1;

// learn / review feed the spaced-repetition schedule. custom (Custom Practice)
// and browse (a card opened from Browse) are extra practice: they are logged
// as 'practice' and never complete a group or push a review date back.
// quick (Quick Practice) mixes both: each card says which it is (session.types).
export type SessionKind = 'learn' | 'review' | 'custom' | 'browse' | 'quick';

export type SessionAnswer = {
  pos: number; key: string; conf: number; at: number;
  // What the word looked like before this session touched it — undo restores it.
  prev: { had: boolean; learned?: boolean; confidence?: number; lastReview?: string };
  hint?: boolean;
  type?: string;             // record type this answer was saved as ('review' | 'practice' | 'learn')
};

export type CardSession = {
  v: number; id: string; kind: SessionKind;
  keys: string[];            // progress keys of the cards, in order
  types?: string[];          // quick sessions: 'review' (due, moves the schedule) or 'practice', per card
  pos: number;               // index of the next card to rate
  answers: SessionAnswer[];
  startedAt: number; updatedAt: number;
  batchIdx?: number | null;  // 1-based group this learn session belongs to
  title?: string;
  mode?: string;             // card mode in effect (e.g. 'speak' | 'listen' | 'respond')
  filter?: string;           // human description of the filter a custom session came from
  activeMs?: number;         // active study time accumulated so far
  done?: boolean;
};

export function scheduledKind(kind: string) { return kind === 'learn' || kind === 'review'; }
export function recordType(kind: string) { return scheduledKind(kind) ? kind : 'practice'; }

export function newSessionId(now: number) {
  return now.toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

export function createSession(kind: SessionKind, keys: string[], now: number, extra?: Partial<CardSession>): CardSession {
  return Object.assign({
    v: SESSION_VERSION, id: newSessionId(now), kind: kind, keys: keys.slice(), pos: 0,
    answers: [], startedAt: now, updatedAt: now, done: false, activeMs: 0,
  }, extra || {});
}

var MAX_TOMBSTONES = 12;

// Rate the card at session.pos. Returns null if there is no card there
// (already finished) so a stray second tap is a no-op.
export function applyRating(progress, s: CardSession, conf: number, ctx: { todayKey: string; now: number; hint?: boolean; skill?: string; type?: string }) {
  if (!s || s.done || s.pos >= s.keys.length) return null;
  var pos = s.pos, key = s.keys[pos], rid = s.id + ':' + pos;
  var before = progress[key];
  var prev = before || {};
  var earlier = s.answers.filter(function(a) { return a.pos === pos; })[0];
  // Keep the ORIGINAL snapshot when this card was already rated in this
  // session (Start over): the current state is our own earlier rating.
  var snapshot = earlier ? earlier.prev : {
    had: !!before, learned: prev.learned, confidence: prev.confidence, lastReview: prev.lastReview,
  };
  // A card rated twice in one session keeps the classification of its first
  // rating: by then its own earlier answer has changed what "due" means.
  var type = earlier && earlier.type ? earlier.type : ctx.type || (s.types && s.types[pos]) || recordType(s.kind);
  var sched = type === 'learn' || type === 'review';
  var rec: any = { date: ctx.todayKey, conf: conf, type: type, rid: rid, at: ctx.now };
  if (ctx.hint) rec.hint = true;
  // What the learner actually did on this card ('speak' | 'listen' |
  // 'respond'). Older records have no skill: they stay unlabelled.
  if (ctx.skill) rec.skill = ctx.skill;
  var reviews = (prev.reviews || []).filter(function(r) { return !r || r.rid !== rid; }).concat([rec]);
  var next = Object.assign({}, prev, { reviews: reviews });
  if (sched) {
    next.learned = true;
    next.confidence = conf;
    next.lastReview = ctx.todayKey;
  }
  if (next.undone) {
    next.undone = next.undone.filter(function(x) { return x !== rid; });
    if (!next.undone.length) delete next.undone;
  }
  var answer: SessionAnswer = { pos: pos, key: key, conf: conf, at: ctx.now, prev: snapshot, type: type };
  if (ctx.hint) answer.hint = true;
  var answers = s.answers.filter(function(a) { return a.pos !== pos; }).concat([answer]);
  var nextPos = pos + 1;
  var session = Object.assign({}, s, {
    pos: nextPos, answers: answers, updatedAt: ctx.now, done: nextPos >= s.keys.length,
  });
  var out = Object.assign({}, progress); out[key] = next;
  return { progress: out, session: session, key: key, completed: session.done };
}

// Take back the most recent rating (the card just before session.pos),
// including on the last card after the session finished. Restores the word's
// schedule fields exactly, and leaves a tombstone so a copy of the record
// that already reached another device is dropped when it syncs back.
export function undoRating(progress, s: CardSession, now: number) {
  if (!s || s.pos <= 0) return null;
  var pos = s.pos - 1, key = s.keys[pos], rid = s.id + ':' + pos;
  var answer = s.answers.filter(function(a) { return a.pos === pos; })[0];
  if (!answer) return null;
  var cur = progress[key] || {};
  var next: any = Object.assign({}, cur);
  next.reviews = (cur.reviews || []).filter(function(r) { return !r || r.rid !== rid; });
  if (answer.type ? answer.type !== 'practice' : scheduledKind(s.kind)) {
    ['learned', 'confidence', 'lastReview'].forEach(function(f) {
      if (answer.prev[f] === undefined) delete next[f]; else next[f] = answer.prev[f];
    });
  }
  next.undone = (cur.undone || []).filter(function(x) { return x !== rid; }).concat([rid]).slice(-MAX_TOMBSTONES);
  var out = Object.assign({}, progress); out[key] = next;
  var session = Object.assign({}, s, {
    pos: pos, done: false, updatedAt: now,
    answers: s.answers.filter(function(a) { return a.pos !== pos; }),
  });
  return { progress: out, session: session, key: key, wasCompleted: !!s.done };
}

// "Start over": back to the first card. History is NOT erased — the earlier
// ratings stay in effect until each card is rated again, which replaces them.
export function restartSession(s: CardSession, now: number): CardSession {
  return Object.assign({}, s, { pos: 0, done: false, updatedAt: now });
}

// A saved session is only resumable while every card still exists in the
// course (ids are stable, but a row can be removed) and it is not finished.
export function validateSession(raw, hasKey: (key: string) => boolean): CardSession | null {
  if (!raw || typeof raw !== 'object' || raw.v !== SESSION_VERSION) return null;
  if (!Array.isArray(raw.keys) || !raw.keys.length || typeof raw.pos !== 'number') return null;
  if (raw.done || raw.pos >= raw.keys.length) return null;
  if (!raw.keys.every(function(k) { return typeof k === 'string' && hasKey(k); })) return null;
  if (!Array.isArray(raw.answers)) return null;
  if (['learn', 'review', 'custom', 'browse', 'quick'].indexOf(raw.kind) === -1) return null;
  return raw as CardSession;
}

// Summary for the end-of-session screen (P2-04): counts come straight from
// the session's own answers, never from estimates.
export function summarizeSession(s: CardSession) {
  var by = [0, 0, 0, 0, 0];
  var hints = 0;
  s.answers.forEach(function(a) { if (a.conf >= 1 && a.conf <= 4) by[a.conf]++; if (a.hint) hints++; });
  var difficult = s.answers.filter(function(a) { return a.conf <= 2; })
    .sort(function(a, b) { return a.pos - b.pos; }).map(function(a) { return a.key; });
  return { rated: s.answers.length, total: s.keys.length, again: by[1], hard: by[2], good: by[3], easy: by[4],
    difficult: difficult, hints: hints, activeMs: s.activeMs || 0 };
}

// Any rating or exercise answer on `dayKey`? Used when an undo empties a day,
// so the day stops counting toward the streak.
export function hasActivityOn(progress, exerciseProgress, dayKey: string) {
  var p = progress || {}, e = exerciseProgress || {};
  for (var k in p) {
    var wp = p[k];
    if (!wp) continue;
    if (wp.lastReview === dayKey) return true;
    var rs = wp.reviews || [];
    for (var i = 0; i < rs.length; i++) if (rs[i] && rs[i].date === dayKey) return true;
  }
  for (var x in e) if (e[x] && e[x].lastExercise === dayKey) return true;
  return false;
}
