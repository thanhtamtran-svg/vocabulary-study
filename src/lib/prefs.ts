import { normalizeRestDays, normalizePace, Pace } from './plan';

// Device-local settings and personal data that sit NEXT TO the synced
// progress blob. Nothing here is sent anywhere: favourites, notes,
// reflections and image choices stay on this device unless the learner
// exports a backup. (Cloud sync still carries only what it carried before.)
//
//   vocab_prefs              app-wide: rest days, optional features, name
//   <storageKey>_extras      per course: pace, favourites, notes, reflections,
//                            image overrides
//   <storageKey>_session     the unfinished flashcard session (lib/session.ts)
//   <storageKey>_timelog     active-time samples (lib/time-log.ts)

export const PREFS_KEY = 'vocab_prefs';

export type Prefs = {
  restDays: number[];
  garden: boolean;        // Learning Garden (off by default)
  feedback: boolean;      // extra feedback on the end-of-session screen
  reflection: boolean;    // weekly reflection invitation
  images: boolean;        // show pictures on cards
  learnerName: string;    // only what the learner typed in themselves
  effects: boolean;       // small celebration animations (never sound)
  insights: boolean;      // one personal remark after a session
  hourTips: boolean;      // may suggest a reminder time from study habits
};

export function defaultPrefs(): Prefs {
  return { restDays: [0], garden: false, feedback: true, reflection: true, images: true, learnerName: '',
    effects: true, insights: true, hourTips: false };
}

function readJSON(key: string) {
  try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}

// Returns false when the write failed (quota, private mode) so callers can
// tell the learner instead of losing data silently.
export function writeJSON(key: string, value): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

export function loadPrefs(): Prefs {
  var d = defaultPrefs(), p = readJSON(PREFS_KEY) || {};
  return {
    restDays: normalizeRestDays(p.restDays === undefined ? d.restDays : p.restDays),
    garden: !!p.garden,
    feedback: p.feedback === undefined ? d.feedback : !!p.feedback,
    reflection: p.reflection === undefined ? d.reflection : !!p.reflection,
    images: p.images === undefined ? d.images : !!p.images,
    learnerName: typeof p.learnerName === 'string' ? p.learnerName.slice(0, 40) : '',
    effects: p.effects === undefined ? d.effects : !!p.effects,
    insights: p.insights === undefined ? d.insights : !!p.insights,
    hourTips: !!p.hourTips,
  };
}
export function savePrefs(p: Prefs) { return writeJSON(PREFS_KEY, p); }

export type Reflection = {
  week: string;            // Monday of the week, YYYY-MM-DD
  answers: string[];       // three free-text answers
  action?: string;         // 'difficult' | 'pace' | 'keep' | ''
  draft?: boolean;
  savedAt?: number;
};

export type Extras = {
  v: number;
  pace: Pace;
  favorites: Record<string, 1>;
  notes: Record<string, { text: string; at: number }>;
  reflections: Reflection[];
  reflectionSkipped?: string;                      // week key the invitation was dismissed for
  imageOverrides: Record<string, { url?: string; none?: boolean; review?: boolean; at: number }>;
};

export const EXTRAS_VERSION = 1;

export function defaultExtras(): Extras {
  return { v: EXTRAS_VERSION, pace: { mode: 'group' }, favorites: {}, notes: {}, reflections: [],
    imageOverrides: {} };
}

export function normalizeExtras(x): Extras {
  var d = defaultExtras();
  if (!x || typeof x !== 'object') return d;
  var obj = function(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  // Fields this version does not know (written by an older or newer app)
  // are carried along untouched: never read, never deleted in bulk.
  return Object.assign({}, x, {
    v: EXTRAS_VERSION,
    pace: normalizePace(x.pace),
    favorites: obj(x.favorites),
    notes: obj(x.notes),
    reflections: Array.isArray(x.reflections) ? x.reflections.filter(function(r) { return r && typeof r.week === 'string'; }) : [],
    reflectionSkipped: typeof x.reflectionSkipped === 'string' ? x.reflectionSkipped : undefined,
    imageOverrides: obj(x.imageOverrides),
  }) as Extras;
}

export function extrasKey(storageKey: string) { return storageKey + '_extras'; }
export function loadExtras(storageKey: string): Extras { return normalizeExtras(readJSON(extrasKey(storageKey))); }
export function saveExtras(storageKey: string, x: Extras) { return writeJSON(extrasKey(storageKey), x); }

// Two slots, so extra practice never costs the learner their place in the
// day's lesson: 'main' = learn / review, 'practice' = Custom Practice.
// 'quick' = Quick Practice, so a three-minute round never costs either of them.
export type SessionSlot = 'main' | 'practice' | 'quick';
export function sessionKey(storageKey: string, slot?: SessionSlot) {
  return storageKey + (slot === 'practice' ? '_session_practice' : slot === 'quick' ? '_session_quick' : '_session');
}
export function loadRawSession(storageKey: string, slot?: SessionSlot) { return readJSON(sessionKey(storageKey, slot)); }
export function saveRawSession(storageKey: string, s, slot?: SessionSlot) {
  if (!s) { try { localStorage.removeItem(sessionKey(storageKey, slot)); } catch (e) {} return true; }
  return writeJSON(sessionKey(storageKey, slot), s);
}

// One-tap "Continue" from the course picker: the picker names the course it
// wants resumed, the course consumes it once when it opens. In memory only,
// so a reload or a later visit never resumes by surprise.
var resumeIntent: string | null = null;
export function setResumeIntent(id: string | null) { resumeIntent = id; }
export function takeResumeIntent(id: string) { if (resumeIntent !== id) return false; resumeIntent = null; return true; }

// Last course the learner actually ANSWERED a card in (not merely opened).
export const LAST_COURSE_KEY = 'vocab_last_course';
export function rememberCourse(id: string) { try { localStorage.setItem(LAST_COURSE_KEY, id); } catch (e) {} }
export function lastCourse(): string | null { try { return localStorage.getItem(LAST_COURSE_KEY); } catch (e) { return null; } }
