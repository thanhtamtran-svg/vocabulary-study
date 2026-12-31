import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { dateKey } from './dates';
import { loadPrefs, savePrefs, loadExtras, saveExtras, loadRawSession, saveRawSession, Prefs, Extras, sessionKey, rememberCourse, SessionSlot } from './prefs';
import { buildBackup, parseBackup, applyBackup, saveRecovery, loadRecovery, ParsedBackup } from './backup';
import { createSession, applyRating, undoRating, restartSession, validateSession, summarizeSession, hasActivityOn, scheduledKind, CardSession, SessionKind } from './session';
import { planStatus, nextLearnChunk, pacePerDay, projectFinish, PACES, Pace, isRestDay } from './plan';
import { reviewOverview, isDueOn } from './review';
import { pickQuick } from './quick';
import { noteRestDays, setPlanDone, ledgerForBackup, restoreLedger, keepDaysBeforeReset } from './habit-store';
import { loadTimeLog, appendTimeSample, estimateMinutes, loadAdvice, IDLE_CAP_MS } from './time-log';
import { mergeProgress, progressHasNews } from './sync';

// Everything the German app (App.tsx) and the English app (EnglishApp.tsx)
// share about studying: the persisted flashcard session (resume / undo /
// start over), the day's plan, pace, device-local extras and active-time
// measurement. Each app keeps owning its progress state and passes it in, so
// the storage keys and sync payloads real learners depend on do not move.

export type StudyCoreOptions = {
  storageKey: string;
  courseId: string;
  words: any[];
  batches: number[][];
  progress: any;
  setProgress: (fn: any) => void;
  exerciseProgress: any;
  keyFor: (wi: number) => string;
  idxForKey: (key: string) => number | undefined;
  getWord: (wi: number) => any;
  today: Date;
  startDate: Date;
  started: boolean;
  excludeCats: number[] | null;
  nextBatch: number | null;           // 1-based, focus-aware
  batchesCompleted: number;
  setTodayCompleted: (fn: any) => void;
  setStudyDates: (fn: any) => void;
  studyDatesKey: string;
  learnKind?: string;                 // time-log bucket for new material ('learn' | 'speak')
  onSaveError?: () => void;
  // Courses with several ways to practise one card say which one is in use.
  skillFor?: (key: string) => string | undefined;
  // Backup / restore / reset: the app owns these pieces of state.
  snapshot: () => { startDate: string; started: boolean; todayCompleted: any; completedDate: string; studyDates: string[] };
  applyRestored: (r: { progress: any; exerciseProgress: any; studyDates: string[]; startDate: string; started: boolean }) => void;
  exportPrefix: string;
  prefs: Prefs;
};

// App-wide preferences (rest days, optional features). Its own hook because
// the streak needs the rest days before the study core is set up.
export function usePrefs() {
  var [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  var setPrefs = useCallback(function(patch: Partial<Prefs>) {
    setPrefsState(function(p) { var n = Object.assign({}, p, patch); savePrefs(n); return n; });
    // The streak keeps the rest-day rule by date: a change starts today.
    if (patch.restDays) noteRestDays(patch.restDays);
  }, []);
  return [prefs, setPrefs] as const;
}

export function slotOf(kind: string): SessionSlot { return kind === 'learn' || kind === 'review' ? 'main' : kind === 'quick' ? 'quick' : 'practice'; }

var REVIEW_SESSION_MAX = 20;
export var REVIEW_SESSION_SMALL = 10;

export function useStudyCore(o: StudyCoreOptions) {
  var todayKey = dateKey(o.today);
  var learnKind = o.learnKind || 'learn';

  // ---- device-local prefs & extras -------------------------------------
  var prefs = o.prefs;
  var [extras, setExtrasState] = useState<Extras>(function() { return loadExtras(o.storageKey); });
  var updateExtras = useCallback(function(fn: (x: Extras) => Extras) {
    setExtrasState(function(x) {
      var n = fn(x);
      if (!saveExtras(o.storageKey, n) && o.onSaveError) o.onSaveError();
      return n;
    });
  }, [o.storageKey]);
  var replaceExtras = useCallback(function(x: Extras) { updateExtras(function() { return x; }); }, [updateExtras]);

  // ---- card session ------------------------------------------------------
  var hasKey = useCallback(function(k: string) { return o.idxForKey(k) !== undefined; }, [o.idxForKey]);
  // `active` = the session on screen (may be finished: the summary still
  // offers Undo). `saved` = an unfinished session waiting to be resumed.
  var [active, setActive] = useState<CardSession | null>(null);
  var [savedMain, setSavedMain] = useState<CardSession | null>(function() {
    return validateSession(loadRawSession(o.storageKey, 'main'), function(k) { return o.idxForKey(k) !== undefined; });
  });
  // A paused lesson that can no longer be resumed (the course content changed
  // under it). Said once on Today instead of silently starting from scratch.
  var [staleSession, setStaleSession] = useState(function() {
    var raw = loadRawSession(o.storageKey, 'main');
    if (!raw || typeof raw !== 'object' || raw.done) return false;
    if (Array.isArray(raw.keys) && typeof raw.pos === 'number' && raw.pos >= raw.keys.length) return false;
    return !validateSession(raw, function(k) { return o.idxForKey(k) !== undefined; });
  });
  var dismissStale = useCallback(function() { setStaleSession(false); saveRawSession(o.storageKey, null, 'main'); }, [o.storageKey]);
  var [savedPractice, setSavedPractice] = useState<CardSession | null>(function() {
    return validateSession(loadRawSession(o.storageKey, 'practice'), function(k) { return o.idxForKey(k) !== undefined; });
  });
  var [savedQuick, setSavedQuick] = useState<CardSession | null>(function() {
    return validateSession(loadRawSession(o.storageKey, 'quick'), function(k) { return o.idxForKey(k) !== undefined; });
  });
  var savedRef = useRef<{ main: CardSession | null; practice: CardSession | null; quick: CardSession | null }>({ main: null, practice: null, quick: null });
  savedRef.current = { main: savedMain, practice: savedPractice, quick: savedQuick };
  function setSavedSlot(slot: SessionSlot, s: CardSession | null) {
    if (slot === 'main') setSavedMain(s); else if (slot === 'quick') setSavedQuick(s); else setSavedPractice(s);
  }
  var [flipped, setFlipped] = useState(false);
  var [hintUsed, setHintUsed] = useState(false);
  var [streakInRow, setStreakInRow] = useState(0);
  var activeRef = useRef<CardSession | null>(null);
  activeRef.current = active;
  var progressRef = useRef(o.progress);
  progressRef.current = o.progress;
  var exerciseRef = useRef(o.exerciseProgress);
  exerciseRef.current = o.exerciseProgress;

  // Active-time clock for the card on screen.
  var shownAt = useRef(0);
  var hiddenAt = useRef(0);
  useEffect(function() {
    function onVis() {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (hiddenAt.current) {
        if (shownAt.current) shownAt.current += Date.now() - hiddenAt.current;
        hiddenAt.current = 0;
      }
    }
    document.addEventListener('visibilitychange', onVis);
    return function() { document.removeEventListener('visibilitychange', onVis); };
  }, []);
  function takeElapsed(now: number) {
    if (!shownAt.current) return 0;
    var ms = Math.max(0, Math.min(now - shownAt.current, IDLE_CAP_MS));
    shownAt.current = now;
    return ms;
  }

  function persist(s: CardSession | null) {
    // Finished sessions are not resumable, so they leave storage.
    persistSlot(s ? slotOf(s.kind) : 'main', s);
  }
  function persistSlot(slot: SessionSlot, s: CardSession | null) {
    var ok = saveRawSession(o.storageKey, s && !s.done ? s : null, slot);
    if (!ok && o.onSaveError) o.onSaveError();
  }

  function timeKind(s: CardSession) {
    return s.kind === 'learn' ? learnKind : s.kind === 'review' ? 'review' : 'practice';
  }
  function logTime(s: CardSession | null) {
    if (!s || !s.answers.length || !(s.activeMs > 0)) return;
    appendTimeSample(o.storageKey, { d: dateKey(new Date(s.updatedAt)), k: timeKind(s), n: s.answers.length, ms: s.activeMs });
    setTimeLog(loadTimeLog(o.storageKey));
  }

  var [timeLog, setTimeLog] = useState(function() { return loadTimeLog(o.storageKey); });

  // Start a new session over these word indices. Replaces any unfinished one
  // (its ratings are already in progress; only its position is given up).
  var start = useCallback(function(kind: SessionKind, idxs: number[], extra?: Partial<CardSession>) {
    var keys = [];
    idxs.forEach(function(wi) { var k = String(o.keyFor(wi)); if (keys.indexOf(k) === -1) keys.push(k); });
    if (!keys.length) return false;
    var slot = slotOf(kind);
    var cur = activeRef.current;
    // A different-slot session on screen keeps its place for later.
    if (cur && !cur.done && slotOf(cur.kind) !== slot) { persist(cur); setSavedSlot(slotOf(cur.kind), cur); }
    var prevSaved = cur && !cur.done && slotOf(cur.kind) === slot ? cur : savedRef.current[slot];
    if (prevSaved) logTime(prevSaved);
    var s = createSession(kind, keys, Date.now(), extra);
    setActive(s); setSavedSlot(slot, null); persist(s);
    setFlipped(false); setHintUsed(false); setStreakInRow(0);
    shownAt.current = Date.now();
    return true;
  }, [o.keyFor, o.storageKey]);

  var resume = useCallback(function(slot?: SessionSlot) {
    var sl = slot || 'main', saved = savedRef.current[sl];
    if (!saved) return false;
    setActive(saved); setSavedSlot(sl, null);
    setFlipped(false); setHintUsed(false); setStreakInRow(0);
    shownAt.current = Date.now();
    return true;
  }, []);

  var startOver = useCallback(function(slot?: SessionSlot) {
    var cur = activeRef.current;
    var base = cur && !cur.done && (!slot || slotOf(cur.kind) === slot) ? cur : savedRef.current[slot || 'main'];
    if (!base) return false;
    var s = restartSession(base, Date.now());
    setActive(s); setSavedSlot(slotOf(s.kind), null); persist(s);
    setFlipped(false); setHintUsed(false); setStreakInRow(0);
    shownAt.current = Date.now();
    return true;
  }, []);

  // Leave the session screen. An unfinished session stays resumable.
  var leave = useCallback(function() {
    var s = activeRef.current;
    if (s && !s.done) {
      var withTime = Object.assign({}, s, { activeMs: (s.activeMs || 0) + (flippedRef.current ? takeElapsed(Date.now()) : 0) });
      // A session nobody rated in is not worth offering to resume.
      var sl = slotOf(withTime.kind);
      if (withTime.answers.length || withTime.pos > 0) { persist(withTime); setSavedSlot(sl, withTime); }
      else { persistSlot(sl, null); setSavedSlot(sl, null); }
    }
    setActive(null);
    shownAt.current = 0;
  }, []);
  var flippedRef = useRef(false);
  flippedRef.current = flipped;

  var discardSaved = useCallback(function(slot?: SessionSlot) {
    var sl = slot || 'main', saved = savedRef.current[sl];
    if (saved) logTime(saved);
    setSavedSlot(sl, null); persistSlot(sl, null);
  }, []);

  // Completion bookkeeping kept for older app versions that still read
  // todayCompleted from the synced blob. Keyed by session id => idempotent.
  function markCompleted(s: CardSession, progressAfter) {
    if (s.kind === 'learn' && s.batchIdx) {
      var batch = o.batches[s.batchIdx - 1] || [];
      var whole = batch.every(function(wi) { var p = progressAfter[o.keyFor(wi)]; return p && p.learned; });
      if (whole) o.setTodayCompleted(function(tc) {
        var list = (tc.learnedBatches || []);
        if (list.indexOf(s.batchIdx) !== -1) return tc;
        return Object.assign({}, tc, { learnCount: (tc.learnCount || 0) + 1, learnedBatches: list.concat([s.batchIdx]) });
      });
    } else if (s.kind === 'review') {
      o.setTodayCompleted(function(tc) {
        var r = Object.assign({}, tc.reviews || {}); r['words_' + todayKey + '_' + s.id] = true;
        return Object.assign({}, tc, { reviews: r });
      });
    }
  }
  function unmarkCompleted(s: CardSession) {
    if (s.kind === 'learn' && s.batchIdx) {
      o.setTodayCompleted(function(tc) {
        var list = (tc.learnedBatches || []);
        if (list.indexOf(s.batchIdx) === -1) return tc;
        return Object.assign({}, tc, { learnCount: Math.max(0, (tc.learnCount || 0) - 1),
          learnedBatches: list.filter(function(b) { return b !== s.batchIdx; }) });
      });
    } else if (s.kind === 'review') {
      o.setTodayCompleted(function(tc) {
        var r = Object.assign({}, tc.reviews || {}); delete r['words_' + todayKey + '_' + s.id];
        return Object.assign({}, tc, { reviews: r });
      });
    }
  }

  // Guard against a double tap rating the NEXT card before it is even seen.
  var lockUntil = useRef(0);
  var rate = useCallback(function(conf: number) {
    var now = Date.now();
    if (now < lockUntil.current) return;
    var s = activeRef.current;
    if (!s || s.done) return;
    // Quick Practice: a card picked as "due" is checked again right now. If
    // it was reviewed meanwhile (the main lesson, another device), this
    // answer is extra practice and leaves the fresh review date alone.
    var planned = s.types && s.types[s.pos];
    var type = planned === 'review' && !isDueOn(progressRef.current[s.keys[s.pos]], o.today) ? 'practice' : planned || undefined;
    var res = applyRating(progressRef.current, s, conf, { todayKey: todayKey, now: now, hint: hintUsedRef.current,
      skill: skillRef.current ? skillRef.current(s.keys[s.pos]) : undefined, type: type });
    if (!res) return;
    // "Continue" on the course picker follows real answers, not page views.
    rememberCourse(o.courseId);
    lockUntil.current = now + 350;
    var session = Object.assign({}, res.session, { activeMs: (s.activeMs || 0) + takeElapsed(now) });
    progressRef.current = res.progress;
    o.setProgress(res.progress);
    setActive(session); persist(session);
    setFlipped(false); setHintUsed(false);
    setStreakInRow(function(n) { return conf >= 3 ? n + 1 : 0; });
    if (session.done) { markCompleted(session, res.progress); logTime(session); shownAt.current = 0; }
  }, [todayKey]);
  var hintUsedRef = useRef(false);
  hintUsedRef.current = hintUsed;
  var skillRef = useRef<((key: string) => string | undefined) | null>(null);
  skillRef.current = o.skillFor || null;

  var undo = useCallback(function() {
    var s = activeRef.current;
    if (!s) return false;
    var res = undoRating(progressRef.current, s, Date.now());
    if (!res) return false;
    progressRef.current = res.progress;
    o.setProgress(res.progress);
    if (res.wasCompleted) unmarkCompleted(s);
    setActive(res.session); persist(res.session);
    setFlipped(false); setHintUsed(false); setStreakInRow(0);
    shownAt.current = Date.now();
    // If that was the day's only activity, the day no longer counts.
    if (!hasActivityOn(res.progress, exerciseRef.current, todayKey)) {
      o.setStudyDates(function(prev) {
        if (prev.indexOf(todayKey) === -1) return prev;
        var next = prev.filter(function(d) { return d !== todayKey; });
        try { localStorage.setItem(o.studyDatesKey, JSON.stringify(next)); } catch (e) {}
        return next;
      });
    }
    return true;
  }, [todayKey]);

  // Another tab of this browser moved the same session or saved progress.
  useEffect(function() {
    function onStorage(e: StorageEvent) {
      var slot: SessionSlot | null = e.key === sessionKey(o.storageKey, 'main') ? 'main'
        : e.key === sessionKey(o.storageKey, 'practice') ? 'practice'
        : e.key === sessionKey(o.storageKey, 'quick') ? 'quick' : null;
      if (slot) {
        var other = null;
        try { other = e.newValue ? JSON.parse(e.newValue) : null; } catch (err) {}
        var mine = activeRef.current;
        if (mine && other && other.id === mine.id && other.pos > mine.pos && validateSession(other, hasKey)) {
          setActive(other); setFlipped(false);
        } else if (!mine || slotOf(mine.kind) !== slot) {
          setSavedSlot(slot, validateSession(other, hasKey));
        }
      } else if (e.key === o.storageKey && e.newValue) {
        try {
          var incoming = JSON.parse(e.newValue).progress;
          if (incoming && progressHasNews(progressRef.current, incoming)) {
            o.setProgress(function(p) { return mergeProgress(p, incoming); });
          }
        } catch (err) {}
      }
    }
    window.addEventListener('storage', onStorage);
    return function() { window.removeEventListener('storage', onStorage); };
  }, [o.storageKey, hasKey]);

  var cards = useMemo(function() {
    if (!active) return [];
    return active.keys.map(function(k) {
      var wi = o.idxForKey(k);
      return Object.assign({ idx: wi, key: k }, o.getWord(wi));
    });
  }, [active && active.id]);

  // ---- today's plan --------------------------------------------------------
  var resolveDue = useCallback(function(k: string) {
    var idx = o.idxForKey(k);
    if (idx === undefined) return undefined;
    if (o.excludeCats && o.words[idx] && o.excludeCats.indexOf(o.words[idx][2]) !== -1) return undefined;
    return idx;
  }, [o.idxForKey, o.excludeCats, o.words]);
  var resolveAny = useCallback(function(k: string) { return o.idxForKey(k); }, [o.idxForKey]);

  var overview = useMemo(function() { return reviewOverview(o.progress, o.today, resolveDue); }, [o.progress, o.today, resolveDue]);
  // "Practised today" counts every card of this course, including ones that
  // are never reviewed (background-only categories).
  var todayActivity = useMemo(function() { return reviewOverview(o.progress, o.today, resolveAny); }, [o.progress, o.today, resolveAny]);

  // Distinct progress keys the course actually schedules (a course can list
  // the same word twice; it is still one thing to learn).
  var counts = useMemo(function() {
    var seen = {}, total = 0, done = 0;
    o.batches.forEach(function(b) { b.forEach(function(wi) {
      var k = o.keyFor(wi);
      if (seen[k]) return;
      seen[k] = 1; total++;
      var p = o.progress[k];
      if (p && p.learned) done++;
    }); });
    return { itemsTotal: total, itemsDone: done };
  }, [o.batches, o.progress, o.keyFor]);

  var pace: Pace = extras.pace;
  var plan = useMemo(function() {
    return planStatus({ startDate: o.startDate, today: o.today, restDays: prefs.restDays, pace: pace,
      groupsDone: o.batchesCompleted, groupsTotal: o.batches.length,
      itemsDone: counts.itemsDone, itemsTotal: counts.itemsTotal });
  }, [o.startDate, o.today, prefs.restDays, pace, o.batchesCompleted, o.batches.length, counts]);

  var perDay = pacePerDay(pace, todayKey);
  var learnChunk = useMemo(function() {
    if (o.nextBatch === null || !o.batches[o.nextBatch - 1]) return [];
    return nextLearnChunk(o.batches[o.nextBatch - 1], function(wi) {
      var p = o.progress[o.keyFor(wi)]; return !!(p && p.learned);
    }, perDay);
  }, [o.nextBatch, o.batches, o.progress, o.keyFor, perDay]);

  var avgGroup = o.batches.length ? counts.itemsTotal / o.batches.length : 8;
  var itemsPerDay = perDay === null ? avgGroup : perDay;
  var finishDate = useMemo(function() {
    return projectFinish(o.today, counts.itemsTotal - counts.itemsDone, itemsPerDay, prefs.restDays);
  }, [o.today, counts, itemsPerDay, prefs.restDays]);

  // New material still planned for today (0 once today's share is in).
  var newTarget = perDay === null ? learnChunk.length : Math.max(0, perDay - todayActivity.newToday);
  var newPlanned = plan.restToday || plan.state === 'future' ? 0 : Math.min(learnChunk.length, perDay === null
    ? (plan.todayDone ? 0 : learnChunk.length) : newTarget);
  // A short day whose whole plan is finished keeps the streak (ST-01). Decided
  // here, in one place, so Today, the end-of-session screen and the calendar
  // agree at once, also right after an Undo reopens the plan.
  var planFinished = plan.state !== 'future' && !savedMain && overview.dueCount === 0 && newPlanned === 0 &&
    (overview.reviewedToday + todayActivity.newToday) > 0;
  useEffect(function() { setPlanDone(o.courseId, planFinished); }, [o.courseId, planFinished]);
  var reviewPlanned = Math.min(overview.dueCount, REVIEW_SESSION_MAX);
  var estimate = useMemo(function() {
    return estimateMinutes(timeLog, { learn: newPlanned, review: reviewPlanned }, learnKind);
  }, [timeLog, newPlanned, reviewPlanned, learnKind]);
  var advice = useMemo(function() {
    var reviewOnly = estimateMinutes(timeLog, { learn: 0, review: reviewPlanned }, learnKind);
    return loadAdvice(timeLog, estimate, reviewOnly.minutes);
  }, [timeLog, estimate, reviewPlanned, learnKind]);

  var setPace = useCallback(function(mode: Pace['mode'], when: 'now' | 'tomorrow') {
    updateExtras(function(x) {
      if (mode === 'group') return Object.assign({}, x, { pace: { mode: 'group' } });
      var since = new Date(o.today);
      if (when === 'tomorrow') since.setDate(since.getDate() + 1);
      return Object.assign({}, x, { pace: { mode: mode, since: dateKey(since), base: counts.itemsDone, today: null } });
    });
  }, [updateExtras, o.today, counts.itemsDone]);
  // "Just for today": a lighter (or heavier) day without touching the plan.
  var setTodayOverride = useCallback(function(n: number | null) {
    updateExtras(function(x) {
      return Object.assign({}, x, { pace: Object.assign({}, x.pace, { today: n === null ? null : { date: todayKey, perDay: n } }) });
    });
  }, [updateExtras, todayKey]);

  var startReview = useCallback(function(max?: number) {
    var list = overview.due.slice(0, max || REVIEW_SESSION_MAX).map(function(d) { return d.idx; });
    return start('review', list, { title: 'Review' });
  }, [overview, start]);
  var startLearn = useCallback(function() {
    if (!learnChunk.length || o.nextBatch === null) return false;
    return start('learn', learnChunk, { batchIdx: o.nextBatch });
  }, [learnChunk, o.nextBatch, start]);

  // Quick Practice: a short round over items already met. Cards still
  // waiting in the paused lesson are left to that lesson, so nothing is
  // asked twice as a required review.
  var quickPool = useCallback(function(size: number, dueOnly?: boolean) {
    var keys = [], seen = {};
    o.batches.forEach(function(b) { b.forEach(function(wi) {
      var k = String(o.keyFor(wi));
      if (seen[k] || resolveDue(k) === undefined) return;
      seen[k] = 1; keys.push(k);
    }); });
    var exclude = {}, paused = savedRef.current.main;
    if (paused) paused.keys.slice(paused.pos).forEach(function(k) { exclude[k] = 1; });
    return pickQuick({ progress: progressRef.current, keys: keys, today: o.today, exclude: exclude, size: size, dueOnly: dueOnly });
  }, [o.batches, o.keyFor, resolveDue, o.today]);
  var startQuick = useCallback(function(size: number, dueOnly?: boolean) {
    var pick = quickPool(size, dueOnly);
    if (!pick.keys.length) return false;
    var idxs = pick.keys.map(function(k) { return o.idxForKey(k); });
    return start('quick', idxs, { title: dueOnly ? 'Due review' : 'Quick practice', types: pick.types });
  }, [quickPool, start]);

  var summary = useMemo(function() { return active ? summarizeSession(active) : null; }, [active]);

  // ---- backup / restore / reset -------------------------------------------
  function currentBackup() {
    var snap = o.snapshot();
    return buildBackup({ course: o.courseId, startDate: snap.startDate, started: snap.started,
      progress: progressRef.current, exerciseProgress: exerciseRef.current, todayCompleted: snap.todayCompleted,
      completedDate: snap.completedDate, studyDates: snap.studyDates, extras: extras, now: new Date(), habit: ledgerForBackup() });
  }
  var exportBackup = useCallback(function() {
    var blob = new Blob([JSON.stringify(currentBackup(), null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = o.exportPrefix + todayKey + '.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [extras, todayKey]);

  // Import is two steps so nothing is overwritten by accident: the file is
  // read and described first (pendingImport), then the learner picks
  // merge or replace. A recovery copy of the current state is taken first.
  var [pendingImport, setPendingImport] = useState<{ backup: ParsedBackup; error?: string } | null>(null);
  var [importError, setImportError] = useState('');
  var [recovery, setRecovery] = useState(function() { return loadRecovery(o.storageKey); });
  var readImportFile = useCallback(function(file: File) {
    setImportError('');
    var reader = new FileReader();
    reader.onload = function(ev) {
      try {
        var b = parseBackup(String(ev.target.result));
        if (b.course && b.course !== o.courseId) {
          setImportError('This backup belongs to a different course, so it was not imported.');
          return;
        }
        setPendingImport({ backup: b });
      } catch (err) { setImportError((err && err.message) || 'This file could not be read.'); }
    };
    reader.onerror = function() { setImportError('This file could not be read.'); };
    reader.readAsText(file);
  }, []);
  var confirmImport = useCallback(function(mode: 'merge' | 'replace') {
    if (!pendingImport) return false;
    var snap = o.snapshot();
    if (!saveRecovery(o.storageKey, currentBackup(), 'before import', new Date())) {
      setImportError('There is no room to keep a safety copy on this device, so nothing was imported. Export a backup first, then try again.');
      setPendingImport(null);
      return false;
    }
    setRecovery(loadRecovery(o.storageKey));
    var res = applyBackup({ progress: progressRef.current, exerciseProgress: exerciseRef.current,
      studyDates: snap.studyDates, extras: extras, startDate: snap.startDate }, pendingImport.backup, mode);
    progressRef.current = res.progress;
    o.applyRestored({ progress: res.progress, exerciseProgress: res.exerciseProgress, studyDates: res.studyDates,
      startDate: res.startDate, started: true });
    replaceExtras(res.extras);
    if (pendingImport.backup.habit) restoreLedger(pendingImport.backup.habit);
    setPendingImport(null);
    return true;
  }, [pendingImport, extras]);
  var cancelImport = useCallback(function() { setPendingImport(null); }, []);
  var restoreRecovery = useCallback(function() {
    var rec = loadRecovery(o.storageKey);
    if (!rec) return false;
    try {
      var b = parseBackup(JSON.stringify(rec.snapshot));
      progressRef.current = b.progress;
      o.applyRestored({ progress: b.progress, exerciseProgress: b.exerciseProgress, studyDates: b.studyDates,
        startDate: b.startDate || o.snapshot().startDate, started: b.started });
      if (b.extras) replaceExtras(b.extras);
      if (b.habit) restoreLedger(b.habit, true);
      return true;
    } catch (e) { return false; }
  }, []);
  // Reset this course on this device. A safety copy stays in Settings.
  var resetCourse = useCallback(function() {
    saveRecovery(o.storageKey, currentBackup(), 'before reset', new Date());
    keepDaysBeforeReset(o.courseId);
    setRecovery(loadRecovery(o.storageKey));
    setActive(null); setSavedMain(null); setSavedPractice(null); setSavedQuick(null);
    persistSlot('main', null); persistSlot('practice', null); persistSlot('quick', null);
    progressRef.current = {};
    o.applyRestored({ progress: {}, exerciseProgress: {}, studyDates: [], startDate: o.snapshot().startDate, started: true });
  }, [extras]);

  return {
    extras: extras, updateExtras: updateExtras, replaceExtras: replaceExtras,
    session: active, saved: savedMain, savedPractice: savedPractice, savedQuick: savedQuick, cards: cards, flipped: flipped, setFlipped: setFlipped,
    hintUsed: hintUsed, setHintUsed: setHintUsed, streakInRow: streakInRow,
    start: start, resume: resume, startOver: startOver, leave: leave, discardSaved: discardSaved,
    rate: rate, undo: undo, canUndo: !!(active && active.pos > 0), summary: summary,
    startReview: startReview, startLearn: startLearn, startQuick: startQuick, quickPool: quickPool,
    overview: overview, todayActivity: todayActivity, counts: counts, plan: plan, pace: pace, perDay: perDay,
    learnChunk: learnChunk, finishDate: finishDate, itemsPerDay: itemsPerDay, newPlanned: newPlanned, planFinished: planFinished,
    estimate: estimate, advice: advice, timeLog: timeLog, setPace: setPace, setTodayOverride: setTodayOverride,
    restToday: isRestDay(o.today, prefs.restDays), todayKey: todayKey, PACES: PACES,
    exportBackup: exportBackup, readImportFile: readImportFile, pendingImport: pendingImport, confirmImport: confirmImport,
    cancelImport: cancelImport, importError: importError, recovery: recovery, restoreRecovery: restoreRecovery,
    resetCourse: resetCourse, staleSession: staleSession, dismissStale: dismissStale,
  };
}

export type StudyCore = ReturnType<typeof useStudyCore>;
