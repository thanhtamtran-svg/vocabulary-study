import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { VOCAB_DATA as DEFAULT_VOCAB_DATA } from './vocab-data';
import { WORD_EMOJIS } from './emoji-data';
import { SUPABASE_URL, SUPABASE_KEY } from './lib/supabase';
import {
  TYPE_TAGS, REVIEW_LABELS, REVIEW_METHODS,
  DUAL_CODING_TIPS, SCIENCE_TIPS, MEMORY_STAGES,
  PRONOUNS, PRONOUN_KEYS, SENTENCE_TEMPLATES,
  STORAGE_KEY, VAPID_PUBLIC_KEY
} from './lib/constants';
import { dateKey, parseDate, formatDate, addDays, getStudyDay, todayDate } from './lib/dates';
import { speakGerman, speakPattern, stopSpeaking } from './lib/speech';
import { respondPrompt, effectiveMode } from './components/PatternCard';
import { takeResumeIntent } from './lib/prefs';
import { migrateA11ToPatterns, applyPatternRenames } from './lib/patterns-migration';
import { PATTERN_RENAMES } from './patterns-a1-migration';
import { A11_RENAMES } from './a11-renames';
import { loadState, saveState } from './lib/storage';
import { mergeFullState, mergeProgress, cloudPull, cloudPush } from './lib/sync';
import { fetchWordImage, generateWordImage, fetchCachedExplanation, fetchIPAAndDefinition, fetchExplanation } from './lib/api';
import { getMemoryStage } from './lib/memory-stages';
import { computeDailyStreak, countCompletedBatches, findNextBatch, lektionProgress } from './lib/streak';
import { wordKey, migrateProgressToStringKeys, migrateExerciseProgressToStringKeys, isIndexKeyedProgress } from './lib/progress';
import {
  selectExerciseWords, generateExerciseItems, fetchExerciseSentences
} from './lib/exercise-engine';
import { scheduleRetry, nextExerciseRecord, matchesAccepted } from './lib/exercise-core';
import { generatePatternItems } from './lib/pattern-exercise-engine';
import { checkSentence, fetchWordExtras, explainOptsFor } from './lib/api';
import { buildWordIndex, matchCourseWords } from './lib/word-extras';
import { wordLinkHref, readWordLink, clearWordLink, findWordIndex } from './lib/word-link';
import { COURSES, studyDatesKeyForLang } from './lib/course-config';
import { useStudyCore, usePrefs } from './lib/use-study-core';
import { weekStart } from './lib/plan';

import { useToast } from './components/Toast';
var defImageCache = new Map();
const SetupScreen = lazy(() => import('./views/SetupScreen'));
const Dashboard = lazy(() => import('./views/Dashboard'));
const SessionView = lazy(() => import('./views/SessionView'));
const CompleteView = lazy(() => import('./views/CompleteView'));
const ExerciseView = lazy(() => import('./views/ExerciseView'));
const ExerciseComplete = lazy(() => import('./views/ExerciseComplete'));
const ProgressView = lazy(() => import('./views/ProgressView'));
const BrowseView = lazy(() => import('./views/BrowseView'));
const SettingsView = lazy(() => import('./views/SettingsView'));

// ===== MAIN APP =====
function App({onHome, vocabData, variant, examData}) {
  const toast = useToast();
  const VOCAB_DATA = vocabData || DEFAULT_VOCAB_DATA;
  const cfg = COURSES[variant] || COURSES.full;
  const { storageKey, syncLang, syncEmailKey, studyDatesKey, exerciseProgressKey } = cfg;
  // Sibling courses' study-dates keys, resolved by their sync language
  const siblings = useMemo(() => cfg.siblingLangs
    .map(lang => ({lang, key: studyDatesKeyForLang(lang)}))
    .filter(s => s.key), [cfg]);
  const saved = useMemo(() => {
    var st = loadState(storageKey);
    // One-time safety copy of the pre-2026-12 save, taken before this version
    // writes anything (rollback path; see CHANGELOG 2026-12-30).
    try {
      if (st && st.schemaVersion !== 2 && !localStorage.getItem(storageKey + '_pre_v2')) {
        localStorage.setItem(storageKey + '_pre_v2', localStorage.getItem(storageKey));
      }
    } catch (e) {}
    return st;
  }, [storageKey]);
  const [prefs, setPrefs] = usePrefs();
  const isPatternCourse = cfg.engine === 'pattern';
  // Rows reworded after release: old progress key -> current key. Folded in on
  // load and after every cloud pull (an older device/cloud copy keeps old keys).
  const courseRenames = isPatternCourse ? PATTERN_RENAMES : variant === 'a11' ? A11_RENAMES : null;
  const withRenames = function(p, e) {
    if (!courseRenames) return { progress: p, exerciseProgress: e };
    var r = applyPatternRenames(p, e, courseRenames);
    return { progress: r.progress, exerciseProgress: r.exerciseProgress };
  };
  // Patterns course: fold in this device's Schritte A1 progress for the rows
  // that moved here (idempotent merge — see lib/patterns-migration.ts).
  const initialPatternMigration = useMemo(() => {
    if (!isPatternCourse) return null;
    var a11 = loadState(COURSES.a11.storageKey);
    var a11Ex = null, ownEx = null;
    try { a11Ex = JSON.parse(localStorage.getItem(COURSES.a11.exerciseProgressKey) || 'null'); } catch (e) {}
    try { ownEx = JSON.parse(localStorage.getItem(exerciseProgressKey) || 'null'); } catch (e) {}
    var fromA11 = migrateA11ToPatterns(a11 && a11.progress, a11Ex, saved && saved.progress, ownEx);
    // Then fold progress of reworded/merged patterns into their current wording
    return applyPatternRenames(fromA11.progress, fromA11.exerciseProgress);
  }, []);
  // Card direction (patterns course): 'en-de' = situation -> say it in German
  // (default), 'de-en' = hear/read German -> meaning.
  const [direction, setDirectionState] = useState(() => {
    if (!cfg.directionKey) return 'en-de';
    try { return localStorage.getItem(cfg.directionKey) === 'de-en' ? 'de-en' : 'en-de'; } catch { return 'en-de'; }
  });
  const setDirection = useCallback(function(d) {
    setDirectionState(d);
    try { if (cfg.directionKey) localStorage.setItem(cfg.directionKey, d); } catch (e) {}
  }, [cfg]);

  const [view, setView] = useState("dashboard");
  const [startDate, setStartDate] = useState(() => {
    if (saved?.startDate) return parseDate(saved.startDate);
    const d = new Date();
    d.setHours(0,0,0,0);
    return d;
  });
  const [started, setStarted] = useState(() => saved?.started || false);
  const [progress, setProgress] = useState(() => {
    if (initialPatternMigration) return initialPatternMigration.progress;
    var p = saved?.progress || {};
    // One-time migration: numeric keys → lowercase word keys
    if (isIndexKeyedProgress(p)) p = migrateProgressToStringKeys(p, VOCAB_DATA);
    return withRenames(p, {}).progress;
  });

  // Helper: get progress key for a word index (uses current vocab data)
  const pk = useCallback(function(wi) { return wordKey(VOCAB_DATA, wi); }, []);
  // Reverse map: word-key → index (for UI operations that need word indices)
  const keyToIdx = useMemo(function() {
    var map = {};
    VOCAB_DATA.words.forEach(function(w, i) { map[String(w[0]).toLowerCase().trim()] = i; });
    return map;
  }, []);
  const [todayCompleted, setTodayCompleted] = useState(() => {
    if (saved?.todayCompleted && saved?.completedDate === dateKey(todayDate())) {
      return saved.todayCompleted;
    }
    return {learnCount: 0, learnedBatches: [], reviews: {}};
  });

  // B-026 — focus one Lektion. Kept per-device in localStorage on purpose,
  // NOT in the synced blob: word progress already syncs, so once the user
  // picks the same Lektion on the phone it computes the same next batch.
  // Adding it to the sync payload would touch mergeProgress / the edge
  // function (Tier 3, see the 2026-05-29 incident) for little gain.
  const focusCatKey = cfg.focusKey;
  const [focusCat, setFocusCatState] = useState(() => {
    if (!cfg.lektionFocus || !focusCatKey) return null;
    try {
      var v = localStorage.getItem(focusCatKey);
      return v === null ? null : parseInt(v, 10);
    } catch { return null; }
  });
  const setFocusCat = useCallback(function(cat) {
    setFocusCatState(cat);
    if (!focusCatKey) return;
    try {
      if (cat === null) localStorage.removeItem(focusCatKey);
      else localStorage.setItem(focusCatKey, String(cat));
    } catch (e) {}
  }, []);

  // Daily streak state
  const [studyDates, setStudyDates] = useState(() => {
    try { var d = localStorage.getItem(studyDatesKey); return d ? JSON.parse(d) : []; } catch { return []; }
  });
  // Sibling courses' study dates — all German courses share one streak.
  // {studyDatesKey: dates[]}
  const [siblingStudyDates, setSiblingStudyDates] = useState(() => {
    var out = {};
    siblings.forEach(function(s) {
      try { var d = localStorage.getItem(s.key); out[s.key] = d ? JSON.parse(d) : []; } catch { out[s.key] = []; }
    });
    return out;
  });
  // Combined dates drive the streak/week calendar
  const combinedStudyDates = useMemo(() => {
    var all = [...(studyDates || [])];
    Object.values(siblingStudyDates).forEach(function(d) { all.push(...((d as string[]) || [])); });
    return [...new Set(all)];
  }, [studyDates, siblingStudyDates]);

  // Calculate daily streak with rest-day freeze — pure logic lives in
  // lib/streak.ts (B-005) where it has regression tests.
  const dailyStreak = useMemo(
    () => computeDailyStreak(combinedStudyDates, todayDate(), prefs.restDays),
    [combinedStudyDates, prefs.restDays]
  );

  // Record today as a study day when user completes a batch or exercise
  function recordStudyDay() {
    var todayStr = dateKey(todayDate());
    setStudyDates(function(prev) {
      if (prev.includes(todayStr)) return prev;
      var updated = prev.concat([todayStr]);
      localStorage.setItem(studyDatesKey, JSON.stringify(updated));
      return updated;
    });
  }

  // Weekly calendar data (Mon-Sun)
  const weekDays = useMemo(() => {
    var result = [];
    var d = new Date();
    d.setHours(0,0,0,0);
    var dayOfWeek = d.getDay(); // 0=Sun
    var monday = new Date(d);
    monday.setDate(d.getDate() - ((dayOfWeek + 6) % 7));
    var dateSet = new Set(combinedStudyDates);
    for (var i = 0; i < 7; i++) {
      var wd = new Date(monday);
      wd.setDate(monday.getDate() + i);
      var dk = dateKey(wd);
      var isPast = wd < todayDate();
      var isToday = dk === dateKey(todayDate());
      result.push({
        label: ['M','T','W','T','F','S','S'][i],
        name: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i],
        studied: dateSet.has(dk),
        isPast: isPast,
        isToday: isToday,
        isRest: prefs.restDays.indexOf(wd.getDay()) !== -1,
        // Days before the plan started are not "missed"
        beforeStart: wd < startDate,
        date: dk
      });
    }
    return result;
  }, [combinedStudyDates, prefs.restDays, startDate]);

  // View-only card decks (exam drill, word lookup, a card opened from Browse):
  // never rated, never persisted. Rated sessions live in useStudyCore.
  const [viewOnly, setViewOnly] = useState(null); // {words, type, idx}
  const [viewFlipped, setViewFlipped] = useState(false);

  // AI explain state
  const [aiExplanation, setAiExplanation] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSaveStatus, setAiSaveStatus] = useState(''); // '', 'saving', 'saved'

  // Word image state
  const [wordImage, setWordImage] = useState(null);
  const [imageLoading, setImageLoading] = useState(false);

  // IPA pronunciation state
  const [wordIPA, setWordIPA] = useState('');

  // German definition state
  const [wordDefinition, setWordDefinition] = useState('');
  const [defImage, setDefImage] = useState(null); // {url} for definition illustration
  const [wordExtras, setWordExtras] = useState(null); // {example, synonyms, antonyms} for the card back

  // Push notification state
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);

  const [pushSubscription, setPushSubscription] = useState(null);
  const [reminderHour, setReminderHour] = useState(() => {
    try { return parseInt(localStorage.getItem('vocab_reminder_hour')) || 8; } catch { return 8; }
  });

  // Check existing push subscription on mount
  useEffect(function() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    navigator.serviceWorker.ready.then(function(reg) {
      reg.pushManager.getSubscription().then(function(sub) {
        if (sub) {
          setPushSubscription(sub);
          setPushEnabled(true);
          // Fetch reminder hour via edge function
          var token = '';
          try { token = localStorage.getItem('vocab_auth_token') || ''; } catch (e) {}
          fetch(SUPABASE_URL + '/functions/v1/push-subscription', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ action: 'get-hour', endpoint: sub.endpoint })
          }).then(function(r) { return r.json(); }).then(function(data) {
            if (data && data.reminderHour != null) {
              setReminderHour(data.reminderHour);
              localStorage.setItem('vocab_reminder_hour', data.reminderHour);
            }
          }).catch(function() {});
        }
      });
    });
    // Register service worker + pre-cache all JS/CSS chunks
    if ('serviceWorker' in navigator) {
      var basePath = new URL('.', window.location.href).pathname;
      navigator.serviceWorker.register(basePath + 'sw.js?v=8').then(function(reg) {
        reg.active && precacheAssets(reg.active);
        reg.addEventListener('updatefound', function() {
          var nw = reg.installing;
          if (nw) nw.addEventListener('statechange', function() {
            if (nw.state === 'activated') precacheAssets(nw);
          });
        });
      }).catch(function() {});
    }
    function precacheAssets(sw) {
      var urls = [];
      document.querySelectorAll('script[src],link[rel="stylesheet"][href],link[rel="modulepreload"][href]').forEach(function(el) {
        var u = el.getAttribute('src') || el.getAttribute('href');
        if (u) urls.push(new URL(u, window.location.href).href);
      });
      if (urls.length > 0) sw.postMessage({type: 'PRECACHE_ASSETS', urls: urls});
    }
  }, []);

  // Cloud sync state
  const [syncEmail, setSyncEmail] = useState(() => {
    try { return localStorage.getItem(syncEmailKey) || ''; } catch { return ''; }
  });
  const [syncStatus, setSyncStatus] = useState('idle'); // idle, syncing, done, error
  const [syncMsg, setSyncMsg] = useState('');
  const syncRef = useRef(false);


  // ===== EXERCISE STATE =====
  const [exerciseSession, setExerciseSession] = useState(null); // {items:[], targetWords:[]}
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [exerciseAnswer, setExerciseAnswer] = useState('');
  const [exerciseFeedback, setExerciseFeedback] = useState(null); // {correct, message, correctAnswer}
  const [exerciseWhyLoading, setExerciseWhyLoading] = useState(false);
  const [exerciseWhyText, setExerciseWhyText] = useState('');
  const [exerciseResults, setExerciseResults] = useState([]); // [{wordIdx, type, correct, answer}]
  const [exerciseProgress, setExerciseProgress] = useState(() => {
    if (initialPatternMigration) return initialPatternMigration.exerciseProgress;
    try {
      var d = localStorage.getItem(exerciseProgressKey);
      var ep = d ? JSON.parse(d) : {};
      if (isIndexKeyedProgress(ep)) ep = migrateExerciseProgressToStringKeys(ep, VOCAB_DATA);
      return withRenames({}, ep).exerciseProgress;
    } catch { return {}; }
  }); // {wordKey: {attempts, correct, lastExercise, nextReview, streak}}
  const [exerciseSelectedIdx, setExerciseSelectedIdx] = useState(-1); // for multiple choice
  const [exerciseChecking, setExerciseChecking] = useState(false); // AI checking a written sentence
  const exerciseSessionRef = useRef(null);
  exerciseSessionRef.current = exerciseSession;

  // Save exercise progress
  useEffect(function() {
    try { localStorage.setItem(exerciseProgressKey, JSON.stringify(exerciseProgress)); } catch(e) {}
  }, [exerciseProgress]);

  // Browse state lives here so filters, selection and scroll position
  // survive opening a card and coming back.
  const [browseState, setBrowseState] = useState({ q: '', filters: {}, selected: {}, shown: 100, scroll: 0 });

  const words = VOCAB_DATA.words;
  const wordIndex = useMemo(() => buildWordIndex(words), [words]);
  const batches = VOCAB_DATA.batches;
  const cats = VOCAB_DATA.cats;
  const today = useMemo(todayDate, []);

  // Next batch / completed count — pure logic in lib/streak.ts (B-005).
  // Per-Lektion batch stats (Schritte only) — feeds the focus picker and the
  // focus-aware next batch below.
  const lektionStats = useMemo(() =>
    cfg.lektionFocus ? cats.map((_, ci) => lektionProgress(batches, progress, pk, words, ci)) : null,
    [cfg, cats, batches, progress, pk, words]);
  const focusInfo = focusCat !== null && lektionStats ? lektionStats[focusCat] : null;
  // Focused Lektion wins while it still has an unfinished batch; otherwise
  // the normal book order. batchesCompleted / scheduleGap deliberately stay
  // order-agnostic, so learning out of order is never penalised.
  const nextBatch = useMemo(() => {
    if (focusInfo && focusInfo.next !== null) return focusInfo.next;
    return findNextBatch(batches, progress, pk);
  }, [focusInfo, progress, batches, pk]);
  const batchesCompleted = useMemo(() => countCompletedBatches(batches, progress, pk), [progress, batches, pk]);
  // Focused Lektion finished (or points at a Lektion that no longer exists):
  // drop back to normal order rather than sit on an empty "all done" card.
  useEffect(() => {
    if (focusCat === null || !focusInfo || focusInfo.next !== null) return;
    if (focusInfo.total > 0) toast.success((cats[focusCat] || 'Lektion') + ' complete! Back to the normal order.');
    setFocusCat(null);
  }, [focusCat, focusInfo]);

  // Card mode (patterns course): 'speak' | 'listen' | 'respond'. The older
  // two-way "direction" setting maps onto the first two.
  const [cardMode, setCardModeState] = useState(() => {
    if (!isPatternCourse) return 'speak';
    try {
      var m = localStorage.getItem(storageKey + '_mode');
      if (m === 'speak' || m === 'listen' || m === 'respond') return m;
    } catch (e) {}
    return direction === 'de-en' ? 'listen' : 'speak';
  });
  const setCardMode = useCallback(function(m) {
    setCardModeState(m);
    try { localStorage.setItem(storageKey + '_mode', m); } catch (e) {}
    setDirection(m === 'listen' ? 'de-en' : 'en-de');
  }, [storageKey, setDirection]);

  const idxForKey = useCallback(function(k) { return keyToIdx[k]; }, [keyToIdx]);
  const saveErrorShown = useRef(false);
  const onSaveError = useCallback(function() {
    if (saveErrorShown.current) return;
    saveErrorShown.current = true;
    toast.error('Could not save on this device (storage is full or blocked). Your last saved progress is still safe \u2014 export a backup from Settings.');
  }, [toast]);
  const core = useStudyCore({
    storageKey: storageKey, courseId: syncLang, words: words, batches: batches,
    progress: progress, setProgress: setProgress, exerciseProgress: exerciseProgress,
    keyFor: pk, idxForKey: idxForKey, getWord: getWord, today: today, startDate: startDate, started: started,
    excludeCats: cfg.excludeCats, nextBatch: nextBatch, batchesCompleted: batchesCompleted,
    setTodayCompleted: setTodayCompleted, setStudyDates: setStudyDates, studyDatesKey: studyDatesKey,
    learnKind: isPatternCourse ? 'speak' : 'learn', onSaveError: onSaveError, prefs: prefs,
    // Record what was really practised on each card: a Respond session falls
    // back to Speak on single sentences, and that card is logged as Speak.
    skillFor: isPatternCourse ? function(k) { var wi = keyToIdx[k]; return wi === undefined ? undefined : effectiveMode(getWord(wi), cardMode); } : undefined,
    exportPrefix: cfg.exportPrefix,
    snapshot: function() {
      return { startDate: dateKey(startDate), started: started, todayCompleted: todayCompleted,
        completedDate: dateKey(today), studyDates: studyDates };
    },
    applyRestored: function(r) {
      setProgress(r.progress);
      setExerciseProgress(r.exerciseProgress);
      try { localStorage.setItem(studyDatesKey, JSON.stringify(r.studyDates)); } catch (e) {}
      setStudyDates(r.studyDates);
      if (r.startDate) setStartDate(parseDate(r.startDate));
      if (r.started) setStarted(true);
      setTodayCompleted({learnCount: 0, learnedBatches: [], reviews: {}});
    },
  });

  // What the session screen shows: a view-only deck, or the rated session.
  const sessionWords = viewOnly ? viewOnly.words : core.cards;
  const sessionType = viewOnly ? viewOnly.type
    : core.session ? {type: core.session.kind, batchIdx: core.session.batchIdx, title: core.session.title} : null;
  const currentIdx = viewOnly ? viewOnly.idx
    : core.session ? Math.min(core.session.pos, Math.max(0, core.cards.length - 1)) : 0;
  const flipped = viewOnly ? viewFlipped : core.flipped;
  const setFlipped = viewOnly ? setViewFlipped : core.setFlipped;

  // A rated session that just finished moves to its summary.
  useEffect(function() {
    if (view === 'session' && !viewOnly && core.session && core.session.done) setView('complete');
  }, [view, viewOnly, core.session]);

  // Fetch image + autoplay pronunciation + cached explanation when session word changes
  useEffect(function() {
    if (view !== 'session' || !sessionWords.length) return;
    var w = sessionWords[currentIdx];
    if (!w) return;
    var cancelled = false;
    setWordImage(null);
    if (cfg.images) {
      setImageLoading('checking');
      fetchWordImage(w.german, w.english, w.type).then(function(img) {
        if (cancelled) return;
        setWordImage(img);
        setImageLoading(false);
      }).catch(function() { if (!cancelled) setImageLoading(false); });
    } else {
      setImageLoading(false);
    }
    // Auto-load cached explanation (no API cost)
    setAiExplanation('');
    setAiError('');
    setAiLoading(false);
    setAiSaveStatus('');
    fetchCachedExplanation(w.german, undefined, explainOptsFor(w.meta)).then(function(text) {
      if (cancelled) return;
      if (text) {
        setAiExplanation(text);
        setAiSaveStatus('saved');
      }
    });
    // Example sentence + in-course synonyms/antonyms for the card back
    setWordExtras(null);
    if (cfg.wordExtras) fetchWordExtras(w.german, w.english).then(function(extras) {
      if (cancelled || !extras) return;
      var examples = extras.examples || [];
      setWordExtras({
        example: examples.length ? examples[Math.floor(Math.random() * examples.length)] : null,
        synonyms: matchCourseWords(extras.synonyms, wordIndex, words, w.idx),
        antonyms: matchCourseWords(extras.antonyms, wordIndex, words, w.idx)
      });
    });
    // Fetch IPA + German definition (single call, cached). The definition is
    // no longer shown (too hard at A1) but still keys the definition image.
    setWordIPA('');
    setWordDefinition('');
    setDefImage(null);
    if (cfg.ipa) fetchIPAAndDefinition(w.german, w.english).then(function(result) {
      if (cancelled) return;
      if (result.ipa) setWordIPA(result.ipa);
      if (result.definition) {
        setWordDefinition(result.definition);
        var defKey = 'def ' + w.german.toLowerCase();
        if (defImageCache.has(defKey)) {
          var cached = defImageCache.get(defKey);
          if (cached) setDefImage(cached);
        } else {
          fetch(SUPABASE_URL + '/rest/v1/vocab_images?word=eq.' + encodeURIComponent(defKey) + '&select=image_base64', {
            headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY }
          }).then(function(r) { return r.ok ? r.json() : []; }).then(function(data) {
            if (cancelled) return;
            if (data && data.length > 0 && data[0].image_base64) {
              var img = { url: data[0].image_base64 };
              defImageCache.set(defKey, img);
              setDefImage(img);
            } else {
              defImageCache.set(defKey, null);
            }
          });
        }
      }
    });
    // Autoplay pronunciation. Patterns in en->de mode stay silent until the
    // learner flips (PatternCard plays it then) — audio would give it away.
    if (w.meta && w.meta.pattern) {
      // Listen and Respond start by ear; Speak stays silent until the learner tries.
      var auto = respondPrompt(w, cardMode);
      if (auto) speakPattern(auto);
    } else speakGerman(w.german);
    return function() { cancelled = true; };
  }, [view, currentIdx, sessionWords]);

  // Count only progress entries for words in the current variant
  const totalLearned = useMemo(() =>
    Object.keys(progress).filter(k => keyToIdx[k] !== undefined && progress[k].learned).length
  , [progress, keyToIdx]);

  const totalMastered = useMemo(() =>
    Object.keys(progress).filter(k => keyToIdx[k] !== undefined && getMemoryStage(progress[k]) >= 5).length
  , [progress, keyToIdx]);

  // ===== EXERCISE GENERATOR =====
  // Compute exercise stats for dashboard
  var exerciseStats = useMemo(function() {
    var weak = [], due = [], strong = [], neverPracticed = [];
    // Iterate over all words; check progress and exerciseProgress by word-key
    for (var wi = 0; wi < words.length; wi++) {
      var key = pk(wi);
      var wp = progress[key];
      if (!wp || !wp.learned) continue;
      var ep = exerciseProgress[key] || {};
      var nextReview = ep.nextReview ? parseDate(ep.nextReview) : new Date(0);
      var isDue = today >= nextReview;
      var accuracy = ep.attempts > 0 ? ep.correct / ep.attempts : null;

      if (!ep.attempts) {
        neverPracticed.push(wi);
      } else if (accuracy !== null && accuracy < 0.6) {
        weak.push(wi);
      } else if (isDue) {
        due.push(wi);
      } else if (ep.streak >= 5) {
        strong.push(wi);
      }
    }
    return {weak: weak, due: due, strong: strong, neverPracticed: neverPracticed,
      totalPracticed: totalLearned - neverPracticed.length};
  }, [progress, exerciseProgress, totalLearned, today, words, pk]);

  const [exerciseLoading, setExerciseLoading] = useState(false);

  // Autoplay pronunciation for listening exercises
  useEffect(function() {
    if (view !== 'exercise' || !exerciseSession) return;
    var item = exerciseSession.items[exerciseIdx];
    if (item && item.type === 'listening' && !exerciseFeedback) {
      setTimeout(function() { (isPatternCourse ? speakPattern : speakGerman)(item.germanWord); }, 300);
    }
  }, [view, exerciseIdx, exerciseSession]);

  // Enter key handler for exercise view (global — for non-input types like multiple choice)
  useEffect(function() {
    if (view !== 'exercise' || !exerciseSession) return;
    function handleKeyDown(e) {
      if (e.key !== 'Enter') return;
      // Don't interfere with text inputs or focused buttons (button Enter
      // triggers click natively). Exception: answer options. Clicking one
      // focuses it, so Enter used to just re-select it and never check the
      // answer — swallow the native click and check instead.
      var active = document.activeElement as HTMLElement | null;
      var tag = active && active.tagName;
      var onOption = !!(active && active.dataset && active.dataset.exerciseOption);
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (tag === 'BUTTON' && !onOption)) return;
      if (onOption) e.preventDefault();

      var item = exerciseSession.items[exerciseIdx];
      if (exerciseFeedback) {
        // Feedback showing → advance to next
        nextExerciseItem();
      } else if ((item.type === 'multiple_choice' || item.type === 'reading' || item.type === 'reading_comprehension' || item.type === 'reverse_choice' || item.type === 'listening') && exerciseSelectedIdx >= 0) {
        // Option selected → check answer
        checkExerciseAnswer();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return function() { window.removeEventListener('keydown', handleKeyDown); };
  }, [view, exerciseSession, exerciseIdx, exerciseFeedback, exerciseSelectedIdx]);

  // Escape key: go back from session/exercise views
  useEffect(function() {
    function handleKeyDown(e) {
      if (e.key !== 'Escape') return;
      if (view === 'session') {
        leaveSession();
      } else if (view === 'exercise') {
        if (exerciseResults.length > 0 && !confirm('Exit exercise? Your progress will be saved.')) return;
        setView('dashboard');
      } else if (view === 'complete' || view === 'exercise-complete') {
        setView('dashboard');
      } else if (view === 'progress' || view === 'browse' || view === 'settings') {
        setView('dashboard');
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return function() { window.removeEventListener('keydown', handleKeyDown); };
  }, [view, exerciseResults]);

  // Migrate old todayCompleted format (learn: true/false → learnCount)
  useEffect(function() {
    if (todayCompleted.learn === true && todayCompleted.learnCount === undefined) {
      setTodayCompleted(function(tc) {
        return {learnCount: 1, learnedBatches: tc.learnedBatches || [], reviews: tc.reviews || {}};
      });
    }
  }, []);

  // Augment studyDates with any dates found in progress reviews + exercises
  useEffect(function() {
    var dates = new Set();
    Object.keys(progress).forEach(function(k) {
      var wp = progress[k];
      if (!wp) return;
      if (wp.reviews) wp.reviews.forEach(function(r) { if (r.date) dates.add(r.date); });
      if (wp.lastReview) dates.add(wp.lastReview);
    });
    Object.keys(exerciseProgress).forEach(function(k) {
      var ep = exerciseProgress[k];
      if (ep && ep.lastExercise) dates.add(ep.lastExercise);
    });
    if (dates.size > 0) {
      setStudyDates(function(prev) {
        var union = [...new Set([...prev, ...dates])].sort();
        if (union.length === prev.length) return prev; // no change, avoid re-render
        localStorage.setItem(studyDatesKey, JSON.stringify(union));
        return union;
      });
    }
  }, [progress, exerciseProgress]);

  // Auto-save to localStorage
  useEffect(() => {
    var ok = saveState({
      schemaVersion: 2,
      startDate: dateKey(startDate),
      started,
      progress,
      todayCompleted,
      completedDate: dateKey(today)
    }, storageKey);
    if (!ok) onSaveError();
  }, [startDate, started, progress, todayCompleted, today, storageKey]);

  // Cloud sync: pull on mount, merge with local, push merged result
  const isSyncingRef = useRef(false);
  useEffect(function() {
    if (!syncEmail || syncRef.current) return;
    syncRef.current = true;
    isSyncingRef.current = true;
    setSyncStatus('syncing');
    setSyncMsg('Syncing...');
    // Side pulls: sibling courses' studyDates so the streak unions all courses
    var siblingPulls = {};
    siblings.forEach(function(s) {
      var pull = cloudPull(syncEmail, s.lang);
      siblingPulls[s.lang] = pull;
      pull.then(function(siblingRemote) {
        if (!siblingRemote || !siblingRemote.studyDates) return;
        var union = [...new Set([...(siblingStudyDates[s.key] || []), ...siblingRemote.studyDates])].sort();
        localStorage.setItem(s.key, JSON.stringify(union));
        setSiblingStudyDates(function(prev) { return {...prev, [s.key]: union}; });
      }).catch(function() {});
    });
    // Patterns course: also fold in the cloud copy of Schritte A1 progress for
    // the moved rows (a device may have it only in the cloud). Awaited BEFORE
    // the merge below so its setProgress can't overwrite the migrated rows.
    var a11Pull = isPatternCourse && siblingPulls[COURSES.a11.syncLang]
      ? siblingPulls[COURSES.a11.syncLang].catch(function() { return null; })
      : Promise.resolve(null);
    // Pull first — cloud is the convergence point
    Promise.all([cloudPull(syncEmail, syncLang), a11Pull]).then(function(pulled) {
      var remote = pulled[0], a11Remote = pulled[1];
      var baseProgress = progress, baseExercise = exerciseProgress;
      if (a11Remote && (a11Remote.progress || a11Remote.exerciseProgress)) {
        var mig = migrateA11ToPatterns(a11Remote.progress, a11Remote.exerciseProgress, progress, exerciseProgress);
        baseProgress = mig.progress; baseExercise = mig.exerciseProgress;
        if (mig.changed && !(remote && remote.progress)) {
          setProgress(baseProgress);
          setExerciseProgress(baseExercise);
        }
      }
      if (remote && remote.progress) {
        var localSnapshot = {
          progress: baseProgress, exerciseProgress: baseExercise,
          todayCompleted: todayCompleted, completedDate: dateKey(today),
          startDate: dateKey(startDate), started: started,
        };
        var merged = mergeFullState(localSnapshot, remote, dateKey(today), VOCAB_DATA);
        // A cloud copy from an older app version may still use reworded keys
        var renamed = withRenames(merged.progress, merged.exerciseProgress);
        merged.progress = renamed.progress;
        merged.exerciseProgress = renamed.exerciseProgress;
        // Compute studyDates from merged progress + exercises (source of truth)
        // Also union with remote.studyDates in case it has dates not in reviews
        var computedDates = new Set(remote.studyDates || []);
        Object.values(merged.progress).forEach(function(w) {
          if (w.reviews) w.reviews.forEach(function(r) { if (r.date) computedDates.add(r.date); });
          if (w.lastReview) computedDates.add(w.lastReview);
        });
        Object.values(merged.exerciseProgress).forEach(function(e) {
          if (e.lastExercise) computedDates.add(e.lastExercise);
        });
        var mergedDates = [...computedDates].sort();
        // Always apply mergedDates — write to localStorage first so rebuild effect sees it
        localStorage.setItem(studyDatesKey, JSON.stringify(mergedDates));
        setStudyDates(mergedDates);
        // Apply to React state
        setProgress(merged.progress);
        setExerciseProgress(merged.exerciseProgress);
        setTodayCompleted(merged.todayCompleted);
        if (merged.startDate && !saved?.startDate) setStartDate(parseDate(merged.startDate));
        if (merged.started) setStarted(true);
        // Persist exercise progress immediately
        localStorage.setItem(exerciseProgressKey, JSON.stringify(merged.exerciseProgress));
        // Push merged result — use local variables, not stale closure values
        return cloudPush(syncEmail, {
          startDate: merged.startDate || dateKey(startDate),
          started: merged.started,
          progress: merged.progress,
          todayCompleted: merged.todayCompleted,
          completedDate: dateKey(today),
          exerciseProgress: merged.exerciseProgress,
          studyDates: mergedDates,
        }, syncLang);
      } else if (Object.keys(baseProgress).length > 0) {
        // No cloud data — push local
        return cloudPush(syncEmail, {
          startDate: dateKey(startDate), started: started, progress: baseProgress,
          todayCompleted: todayCompleted, completedDate: dateKey(today),
          exerciseProgress: baseExercise, studyDates: studyDates,
        }, syncLang);
      }
    }).then(function() {
      setSyncStatus('done');
      setSyncMsg('Synced');
      setTimeout(function() { setSyncStatus('idle'); setSyncMsg(''); }, 3000);
    }).catch(function() {
      setSyncStatus('error');
      setSyncMsg('Sync failed');
      setTimeout(function() { setSyncStatus('idle'); setSyncMsg(''); }, 3000);
    }).finally(function() {
      isSyncingRef.current = false;
    });
  }, []);

  // Cloud sync: push after state changes (debounced, blocked during initial sync)
  useEffect(function() {
    if (!syncEmail || !started || isSyncingRef.current) return;
    if (Object.keys(progress).length === 0) return;
    var timer = setTimeout(function() {
      if (isSyncingRef.current) return;
      cloudPush(syncEmail, {
        startDate: dateKey(startDate), started: started, progress: progress,
        todayCompleted: todayCompleted, completedDate: dateKey(today),
        exerciseProgress: exerciseProgress, studyDates: studyDates,
      }, syncLang).then(function(ok) {
        // B-006: surface auto-push failures instead of swallowing them.
        // The sync bar turns red and becomes a tap-to-retry button.
        if (!ok) { setSyncStatus('error'); setSyncMsg('Sync failed — tap to retry'); }
        else { setSyncStatus('idle'); setSyncMsg(''); }
      });
    }, 5000);
    return function() { clearTimeout(timer); };
  }, [syncEmail, startDate, started, progress, todayCompleted, today, exerciseProgress]);

  // Push on page hide/unload
  useEffect(function() {
    if (!syncEmail || !started || Object.keys(progress).length === 0) return;
    var handler = function(e) {
      if (e.type === 'visibilitychange' && document.visibilityState !== 'hidden') return;
      if (isSyncingRef.current) return;
      cloudPush(syncEmail, {
        startDate: dateKey(startDate), started: started, progress: progress,
        todayCompleted: todayCompleted, completedDate: dateKey(today),
        exerciseProgress: exerciseProgress, studyDates: studyDates,
      }, syncLang);
    };
    window.addEventListener('beforeunload', handler);
    window.addEventListener('visibilitychange', handler);
    return function() {
      window.removeEventListener('beforeunload', handler);
      window.removeEventListener('visibilitychange', handler);
    };
  }, [syncEmail, started, startDate, progress, todayCompleted, today, exerciseProgress]);

  // B-006: "Sync now" — the sync bar in Nav emits this event on tap.
  // connectSync does a full pull-merge-push, exactly what a manual
  // retry should do.
  useEffect(function() {
    if (!syncEmail) return;
    var handler = function() { connectSync(syncEmail); };
    window.addEventListener('vocab-sync-now', handler);
    return function() { window.removeEventListener('vocab-sync-now', handler); };
  });

  function connectSync(email) {
    localStorage.setItem(syncEmailKey, email);
    setSyncEmail(email);
    setSyncStatus('syncing');
    setSyncMsg('Connecting...');
    cloudPull(email, syncLang).then(function(remote) {
      if (remote && remote.progress) {
        var localSnapshot = {
          progress: progress, exerciseProgress: exerciseProgress,
          todayCompleted: todayCompleted, completedDate: dateKey(today),
          startDate: dateKey(startDate), started: started,
        };
        var merged = mergeFullState(localSnapshot, remote, dateKey(today), VOCAB_DATA);
        var renamedC = withRenames(merged.progress, merged.exerciseProgress);
        merged.progress = renamedC.progress;
        merged.exerciseProgress = renamedC.exerciseProgress;
        setProgress(merged.progress);
        setExerciseProgress(merged.exerciseProgress);
        setTodayCompleted(merged.todayCompleted);
        if (remote.startDate) setStartDate(parseDate(remote.startDate));
        if (merged.started) setStarted(true);
        localStorage.setItem(exerciseProgressKey, JSON.stringify(merged.exerciseProgress));
        cloudPush(email, {
          startDate: merged.startDate || dateKey(startDate), started: merged.started,
          progress: merged.progress, todayCompleted: merged.todayCompleted,
          completedDate: dateKey(today), exerciseProgress: merged.exerciseProgress,
          studyDates: studyDates,
        }, syncLang);
        setSyncStatus('done');
        setSyncMsg('Connected & synced!');
      } else {
        cloudPush(email, {
          startDate: dateKey(startDate), started: started, progress: progress,
          todayCompleted: todayCompleted, completedDate: dateKey(today),
          exerciseProgress: exerciseProgress, studyDates: studyDates,
        }, syncLang);
        setSyncStatus('done');
        setSyncMsg('Connected! Progress uploaded.');
      }
      setTimeout(function() { setSyncStatus('idle'); setSyncMsg(''); }, 3000);
    }).catch(function() {
      setSyncStatus('error');
      setSyncMsg('Connection failed');
      setTimeout(function() { setSyncStatus('idle'); setSyncMsg(''); }, 3000);
    });
  }

  function disconnectSync() {
    localStorage.removeItem(syncEmailKey);
    setSyncEmail('');
    setSyncStatus('idle');
    setSyncMsg('');
  }

  function getWord(wi) {
    const w = words[wi];
    return {german: w[0], english: w[1], cat: cats[w[2]], type: VOCAB_DATA.types[w[3]], typeClass: TYPE_TAGS[w[3]], meta: w[4]};
  }

  // Opened from an exercise's "Review this word" link: show that one card.
  useEffect(function() {
    var link = readWordLink();
    if (!link || link.lang !== syncLang) return;
    clearWordLink();
    var wi = findWordIndex(words, link.word);
    if (wi < 0) return; // a lookup shows one card, so it works before setup too
    setViewOnly({words: [{idx: wi, ...getWord(wi)}], type: {type: 'lookup'}, idx: 0});
    setViewFlipped(false);
    setView('session');
  }, []);

  function wordLink(wi) {
    return wordLinkHref(syncLang, words[wi][0]);
  }


  // "Lektion 1: Guten Tag (2)" for courses organised by Lektion / situation,
  // "Group 12" otherwise. n is the 1-based group number.
  function batchLabel(n) {
    if (!n || !batches[n - 1]) return '';
    if (!cfg.lektionFocus) return 'Group ' + n;
    var catIdx = words[batches[n - 1][0]] && words[batches[n - 1][0]][2];
    if (catIdx === undefined) return 'Group ' + n;
    var inCat = 0, pos = 0;
    for (var i = 0; i < batches.length; i++) {
      if (words[batches[i][0]] && words[batches[i][0]][2] === catIdx) { inCat++; if (i < n) pos = inCat; }
    }
    return cats[catIdx] + (inCat > 1 ? ' \u00B7 part ' + pos + ' of ' + inCat : '');
  }

  // ---- session actions handed to the screens ----
  function openSession(ok) { if (ok) { setViewOnly(null); setView('session'); } return ok; }
  // "Continue" on the course picker: go straight back to the paused card.
  // If the lesson can no longer be resumed, Today explains why instead.
  useEffect(function() {
    if (takeResumeIntent(syncLang) && started && core.saved) openSession(core.resume('main'));
  }, []);
  function leaveSession() {
    stopSpeaking();
    var back = viewOnly && viewOnly.type.type === 'browse' ? 'browse'
      : core.session && (core.session.kind === 'custom') && core.session.filter ? 'browse' : 'dashboard';
    if (!viewOnly) core.leave();
    setViewOnly(null);
    setView(back);
  }
  const actions = {
    learn: function() { return openSession(core.startLearn()); },
    review: function(max) { return openSession(core.startReview(max)); },
    resume: function(slot) { return openSession(core.resume(slot)); },
    // Quick Practice: a short round over items already met (lib/quick.ts).
    quick: function(size, dueOnly) { return openSession(core.startQuick(size, dueOnly)); },
    startOver: function(slot) { return openSession(core.startOver(slot)); },
    // Extra practice over chosen cards. Never touches the main schedule.
    custom: function(idxs, opts) { return openSession(core.start('custom', idxs, opts)); },
    openCard: function(wi) {
      setViewOnly({words: [{idx: wi, ...getWord(wi)}], type: {type: 'browse'}, idx: 0});
      setViewFlipped(false);
      setView('session');
    },
    undo: function() { if (core.undo()) setView('session'); },
    leave: leaveSession,
    done: function() {
      var toBrowse = core.session && core.session.kind === 'custom' && core.session.filter;
      core.leave(); setViewOnly(null); setView(toBrowse ? 'browse' : 'dashboard');
    },
  };

  // Goethe Sprechen drill (patterns course only): one card set, shuffled,
  // shown like the exam; never touches progress or the review schedule.
  function startExam(setIdx) {
    var set = examData.sets[setIdx];
    var cards = examData.rows.map(function(r, i) {
      return {idx: -1 - i, german: r[0], english: r[1], cat: 'Prüfung Teil ' + set.teil + ' · ' + set.title,
        type: VOCAB_DATA.types[r[3]], typeClass: TYPE_TAGS[r[3]], meta: r[4], examSet: r[2]};
    }).filter(function(c) { return c.examSet === setIdx; });
    for (var i = cards.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = cards[i]; cards[i] = cards[j]; cards[j] = t;
    }
    setViewOnly({words: cards, type: {type: 'exam', title: cards[0].cat}, idx: 0});
    setViewFlipped(false);
    setView('session');
  }

  function nextExamCard() {
    stopSpeaking();
    if (viewOnly && viewOnly.idx < viewOnly.words.length - 1) {
      setViewOnly({...viewOnly, idx: viewOnly.idx + 1});
      setViewFlipped(false);
      return;
    }
    recordStudyDay();
    toast.success('Exam practice done: ' + sessionType.title);
    setViewOnly(null);
    setView('dashboard');
  }



  function startExercise() {
    // Background-only categories (e.g. A1.1 Cat 0) are not tested
    var excludeCats = cfg.excludeCats;
    var selected = selectExerciseWords(progress, exerciseProgress, words, today, excludeCats);
    if (!selected || selected.length < 3) {
      toast.info('You need at least 5 learned words to start exercises. Keep learning!');
      return;
    }
    setExerciseLoading(true);

    // Sentence patterns: items come straight from the data (no AI sentences
    // or reading passage needed — the pattern IS the sentence).
    if (cfg.engine === 'pattern') {
      var pItems = generatePatternItems(selected, getWord, words, exerciseProgress, progress, excludeCats);
      setExerciseSession({items: pItems, targetWords: selected, startTime: Date.now()});
      setExerciseIdx(0);
      setExerciseAnswer('');
      setExerciseFeedback(null);
      setExerciseResults([]);
      setExerciseSelectedIdx(-1);
      setExerciseLoading(false);
      setView('exercise');
      return;
    }

    // Fetch AI sentences (async), then start exercise
    fetchExerciseSentences(selected, getWord).then(function(aiData) {
      // Extract passage from any word's data
      var aiPassage = null;
      if (aiData) {
        Object.keys(aiData).forEach(function(k) {
          if (aiData[k] && aiData[k].passage && !aiPassage) aiPassage = aiData[k].passage;
        });
      }
      var items = generateExerciseItems(selected, aiData, aiPassage, getWord, words, exerciseProgress, progress, excludeCats);
      setExerciseSession({items: items, targetWords: selected, startTime: Date.now()});
      setExerciseIdx(0);
      setExerciseAnswer('');
      setExerciseFeedback(null);
      setExerciseResults([]);
      setExerciseSelectedIdx(-1);
      setExerciseLoading(false);
      setView('exercise');
    }).catch(function() {
      // Fall back to exercises without AI
      var items = generateExerciseItems(selected, null, null, getWord, words, exerciseProgress, progress, excludeCats);
      setExerciseSession({items: items, targetWords: selected, startTime: Date.now()});
      setExerciseIdx(0);
      setExerciseAnswer('');
      setExerciseFeedback(null);
      setExerciseResults([]);
      setExerciseSelectedIdx(-1);
      setExerciseLoading(false);
      setView('exercise');
    });
  }

  function checkExerciseAnswer() {
    var item = exerciseSession.items[exerciseIdx];
    var correct = false;
    var userAnswer = '';

    if (item.type === 'write_sentence') {
      // AI judges and corrects the learner's own sentence (async).
      userAnswer = exerciseAnswer.trim();
      if (!userAnswer || exerciseChecking) return;
      setExerciseChecking(true);
      var sessionStart = exerciseSession.startTime;
      checkSentence(userAnswer, item.targetWord, item.hint, 'de', item.kind ? {kind: item.kind} : undefined).then(function(r) {
        setExerciseChecking(false);
        // Ignore a late reply if the learner left or restarted meanwhile
        if (!exerciseSessionRef.current || exerciseSessionRef.current.startTime !== sessionStart) return;
        recordExerciseAnswer(item, r.correct, userAnswer, {
          correctAnswer: r.corrected,
          aiFeedback: r.feedback,
          message: r.correct ? 'Great sentence!' : 'Almost — see the corrected sentence.'
        });
      }).catch(function() {
        setExerciseChecking(false);
        toast.error('Could not check your sentence right now. Please try again.');
      });
      return;
    } else if (item.type === 'reading_comprehension') {
      if (exerciseSelectedIdx < 0) return;
      userAnswer = item.options[exerciseSelectedIdx].text;
      correct = exerciseSelectedIdx === item.correctIdx;
    } else if (item.type === 'multiple_choice' || item.type === 'reading' || item.type === 'reverse_choice' || item.type === 'listening') {
      if (exerciseSelectedIdx < 0) return;
      userAnswer = item.options[exerciseSelectedIdx].text;
      var normalizeOpt = function(s) { return s.toLowerCase().replace(/[-\s]+/g, ' ').trim(); };
      var selectedOpt = item.options[exerciseSelectedIdx];
      var correctOpts = item.options.filter(function(o) { return o.wi === item.wordIdx; });
      correct = selectedOpt.wi === item.wordIdx ||
        correctOpts.some(function(co) { return normalizeOpt(selectedOpt.text) === normalizeOpt(co.text); });
    } else if (item.accepted) {
      // Sentence patterns (fill_blank / word_order): whole-sentence match
      // against every accepted wording; see normalizeAnswer.
      userAnswer = exerciseAnswer.trim();
      correct = matchesAccepted(userAnswer, item.accepted.concat([item.correctAnswer]));
    } else if (item.type === 'conjugation') {
      userAnswer = exerciseAnswer.trim();
      var normalize = function(s) { return s.toLowerCase().replace(/[äÄ]/g,'ae').replace(/[öÖ]/g,'oe').replace(/[üÜ]/g,'ue').replace(/[ß]/g,'ss').replace(/[.,!?;:]+$/, '').trim(); };
      // Accept just the conjugated form OR pronoun + conjugated form
      var fullForm = (item.pronoun || '') + ' ' + item.correctAnswer;
      correct = normalize(userAnswer) === normalize(item.correctAnswer) ||
                normalize(userAnswer) === normalize(fullForm);
    } else {
      userAnswer = exerciseAnswer.trim();
      var normalize = function(s) { return s.toLowerCase().replace(/[äÄ]/g,'ae').replace(/[öÖ]/g,'oe').replace(/[üÜ]/g,'ue').replace(/[ß]/g,'ss').replace(/[.,!?;:]+$/, '').trim(); };
      var stripArticle = function(s) { return s.replace(/^(der|die|das)\s+/i, ''); };
      var stripParen = function(s) { return s.replace(/\s*\([^)]*\)\s*/g, '').trim(); };
      var na = normalize(stripParen(userAnswer));
      var nc = normalize(stripParen(item.correctAnswer));
      var fullGerman = stripParen(item.fullAnswer || item.germanWord || '');
      correct = na === nc ||
                normalize(stripArticle(stripParen(userAnswer))) === nc ||
                na === normalize(fullGerman) ||
                normalize(stripArticle(stripParen(userAnswer))) === normalize(stripArticle(fullGerman));
    }

    var correctAnswerText = item.fullAnswer || item.correctAnswer || '';
    if (item.options) {
      // Find correct answer from options (works for reading_comprehension and multiple_choice)
      var correctOpt = item.correctIdx >= 0 && item.options[item.correctIdx]
        ? item.options[item.correctIdx]
        : item.options.find(function(o) { return o.isCorrect; });
      if (correctOpt) correctAnswerText = correctOpt.text;
    }

    recordExerciseAnswer(item, correct, userAnswer, {
      correctAnswer: correctAnswerText,
      message: correct
        ? ['Great job!', 'Correct!', 'Well done!', 'Exactly right!'][Math.floor(Math.random() * 4)]
        : 'The correct answer is: ' + correctAnswerText
    });
  }

  // Shows feedback and records the answer. Only the first attempt at an
  // item counts toward results and the review schedule; a wrong answer
  // queues the same word again 3–5 questions later (exercise-core).
  function recordExerciseAnswer(item, correct, userAnswer, fb) {
    setExerciseFeedback({
      correct: correct,
      userAnswer: userAnswer || '(no answer)',
      correctAnswer: fb.correctAnswer,
      aiFeedback: fb.aiFeedback || null,
      sentence: item.sentence || null,
      message: fb.message
    });

    if (!correct) {
      setExerciseSession(function(s) {
        if (!s) return s; // left the exercise while the AI was checking
        return Object.assign({}, s, {items: scheduleRetry(s.items, exerciseIdx, item)});
      });
    }
    if (item.isRetry) return;

    setExerciseResults(function(prev) {
      return prev.concat([{
        wordIdx: item.wordIdx,
        type: item.type,
        level: item.level,
        correct: correct,
        answer: userAnswer
      }]);
    });

    // Update exercise progress for this word (keyed by word string)
    var exKey = pk(item.wordIdx);
    setExerciseProgress(function(prev) {
      return Object.assign({}, prev, {
        [exKey]: nextExerciseRecord(prev[exKey], correct, today, addDays, dateKey)
      });
    });

    // Propagate exercise correct count to main progress (for memory stage calculation)
    if (correct) {
      var key = pk(item.wordIdx);
      setProgress(function(p) {
        var prev = p[key] || {};
        return Object.assign({}, p, {
          [key]: Object.assign({}, prev, {
            exerciseCorrect: (prev.exerciseCorrect || 0) + 1
          })
        });
      });
    }
  }

  function explainWrongAnswer() {
    if (exerciseWhyLoading || exerciseWhyText) return;
    var item = exerciseSession.items[exerciseIdx];
    var userAns = exerciseFeedback.userAnswer;
    var correctAns = exerciseFeedback.correctAnswer;
    setExerciseWhyLoading(true);
    fetch(SUPABASE_URL + '/functions/v1/generate-ipa-def', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        mode: 'explain-mistake',
        userAnswer: userAns,
        correctAnswer: correctAns,
        germanWord: item.germanWord || item.word || correctAns,
        englishWord: item.englishWord || item.english || '',
        exerciseType: item.type,
        sentence: item.sentence || ''
      })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
      setExerciseWhyText(data.explanation || 'Could not explain.');
      setExerciseWhyLoading(false);
    })
    .catch(function() {
      setExerciseWhyText('Could not load explanation.');
      setExerciseWhyLoading(false);
    });
  }

  function nextExerciseItem() {
    if (exerciseIdx + 1 >= exerciseSession.items.length) {
      recordStudyDay();
      setView('exercise-complete');
    } else {
      setExerciseIdx(exerciseIdx + 1);
      setExerciseAnswer('');
      setExerciseFeedback(null);
      setExerciseSelectedIdx(-1);
      setExerciseWhyText('');
      setExerciseWhyLoading(false);
    }
  }

  function handleNavigate(viewId) {
    // Reset exercise state when leaving exercise views
    if (view === 'exercise' || view === 'exercise-complete') {
      setExerciseSession(null);
      setExerciseIdx(0);
      setExerciseAnswer('');
      setExerciseFeedback(null);
      setExerciseSelectedIdx(-1);
      setExerciseResults([]);
      setExerciseWhyText('');
      setExerciseWhyLoading(false);
    }
    setView(viewId);
  }

  var loadingFallback = <div style={{display:'flex',justifyContent:'center',alignItems:'center',height:'60vh'}}>
    <div style={{width:'32px',height:'32px',border:'3px solid var(--border)',borderTopColor:'var(--sage)',borderRadius:'50%',animation:'spin 0.6s linear infinite'}} />
  </div>;

  // Shared bundles handed to every screen.
  const shell = { onNavigate: handleNavigate, onHome: onHome, syncEmail: syncEmail, syncStatus: syncStatus, syncMsg: syncMsg };
  const course = {
    id: syncLang, variant: variant, title: cfg.title, desc: cfg.desc, lang: 'de',
    itemLabel: cfg.itemLabel, groupLabel: cfg.groupLabel, isPattern: isPatternCourse,
    hasImages: cfg.images, genderDot: cfg.genderDot, labelByCat: cfg.lektionFocus,
    streakScope: 'Counts all your German courses', excludeCats: cfg.excludeCats,
    words: words, cats: cats, batches: batches, types: VOCAB_DATA.types, typeTags: TYPE_TAGS,
    emojis: cfg.emojis ? WORD_EMOJIS : undefined, keyFor: pk, idxForKey: idxForKey, getWord: getWord,
    storageKey: storageKey,
  };
  const media = {
    wordImage: wordImage, imageLoading: imageLoading, wordIPA: wordIPA, wordDefinition: wordDefinition,
    defImage: defImage, wordExtras: wordExtras,
    onGenerateImage: function() {
      var w = sessionWords[currentIdx];
      if (!w) return;
      setImageLoading('generating');
      generateWordImage(w.german, w.english, w.type).then(function(img) {
        setWordImage(img);
        setImageLoading(false);
      }).catch(function() { setImageLoading(false); });
    },
  };
  const ai = { aiExplanation, aiLoading, aiError, aiSaveStatus, setAiExplanation, setAiLoading, setAiError, setAiSaveStatus };
  const sync = { connectSync: connectSync, disconnectSync: disconnectSync };

  // ===== SETUP SCREEN ===== (skipped for a one-card lookup opened from a link)
  if (!started && !(view === "session" && sessionType && sessionType.type === "lookup")) {
    return <Suspense fallback={loadingFallback}><SetupScreen
      core={core} course={course} sync={sync} shell={shell} prefs={prefs} setPrefs={setPrefs}
      startDate={startDate} setStartDate={setStartDate} setStarted={setStarted} today={today}
    /></Suspense>;
  }

  // ===== SESSION VIEW =====
  if (view === "session" && sessionWords.length > 0 && sessionType) {
    return <Suspense fallback={loadingFallback}><SessionView
      core={core} course={course} actions={actions} prefs={prefs} media={media} ai={ai}
      sessionWords={sessionWords} sessionType={sessionType} currentIdx={currentIdx}
      flipped={flipped} setFlipped={setFlipped} rated={!viewOnly}
      onNextExamCard={nextExamCard} progress={progress}
      cardMode={cardMode} setCardMode={isPatternCourse ? setCardMode : null}
      batchLabel={batchLabel}
    /></Suspense>;
  }

  // ===== COMPLETION SCREEN =====
  if (view === "complete" && core.session) {
    return <Suspense fallback={loadingFallback}><CompleteView
      core={core} course={course} actions={actions} prefs={prefs} progress={progress} today={today}
      batchLabel={batchLabel} exerciseProgress={exerciseProgress} cardMode={cardMode} setCardMode={isPatternCourse ? setCardMode : null}
    /></Suspense>;
  }

  // ===== EXERCISE VIEW =====
  if (view === 'exercise' && exerciseSession) {
    return <Suspense fallback={loadingFallback}><ExerciseView
      exerciseSession={exerciseSession}
      exerciseIdx={exerciseIdx}
      exerciseAnswer={exerciseAnswer}
      setExerciseAnswer={setExerciseAnswer}
      exerciseFeedback={exerciseFeedback}
      exerciseSelectedIdx={exerciseSelectedIdx}
      setExerciseSelectedIdx={setExerciseSelectedIdx}
      exerciseResults={exerciseResults}
      exerciseWhyLoading={exerciseWhyLoading}
      exerciseWhyText={exerciseWhyText}
      checkExerciseAnswer={checkExerciseAnswer}
      nextExerciseItem={nextExerciseItem}
      explainWrongAnswer={explainWrongAnswer}
      setView={setView}
      exerciseLoading={exerciseLoading}
      exerciseChecking={exerciseChecking}
      wordLink={wordLink}
      lang="de"
    /></Suspense>;
  }

  // ===== EXERCISE COMPLETE =====
  if (view === 'exercise-complete' && exerciseSession) {
    return <Suspense fallback={loadingFallback}><ExerciseComplete
      exerciseSession={exerciseSession}
      exerciseResults={exerciseResults}
      getWord={getWord}
      wordLink={wordLink}
      totalLearned={totalLearned}
      startExercise={startExercise}
      setView={setView}
    /></Suspense>;
  }

  // ===== DASHBOARD =====
  if (view === "dashboard" || view === "complete" || view === "session") {
    return <Suspense fallback={loadingFallback}><Dashboard
      shell={shell} core={core} course={course} actions={actions} prefs={prefs}
      today={today} startDate={startDate} progress={progress}
      totalLearned={totalLearned} nextBatch={nextBatch} batchLabel={batchLabel}
      dailyStreak={dailyStreak} weekDays={weekDays} exerciseProgress={exerciseProgress}
      exerciseStats={exerciseStats} exerciseLoading={exerciseLoading} startExercise={startExercise}
      focusCat={focusCat} lektionStats={lektionStats} setFocusCat={setFocusCat}
      examSets={examData ? examData.sets : null} startExam={startExam}
      cardMode={cardMode} setCardMode={isPatternCourse ? setCardMode : null}
      reviewNudge={isPatternCourse}
    /></Suspense>;
  }

  // ===== PROGRESS VIEW =====
  if (view === "progress") {
    return <Suspense fallback={loadingFallback}><ProgressView
      shell={shell} core={core} course={course} actions={actions} prefs={prefs} setPrefs={setPrefs}
      progress={progress} exerciseProgress={exerciseProgress} totalLearned={totalLearned}
      today={today} dailyStreak={dailyStreak}
      openBrowse={function(filters) {
        setBrowseState({ q: '', filters: filters || {}, selected: {}, shown: 100, scroll: 0 });
        handleNavigate('browse');
      }}
    /></Suspense>;
  }

  // ===== BROWSE VIEW =====
  if (view === "browse") {
    return <Suspense fallback={loadingFallback}><BrowseView
      shell={shell} core={core} course={course} actions={actions} prefs={prefs}
      progress={progress} exerciseProgress={exerciseProgress} today={today}
      state={browseState} setState={setBrowseState}
    /></Suspense>;
  }

  // ===== SETTINGS =====
  if (view === "settings" || view === "images") {
    return <Suspense fallback={loadingFallback}><SettingsView
      shell={shell} core={core} course={course} sync={sync} prefs={prefs} setPrefs={setPrefs}
      subview={view === 'images' ? 'images' : null}
      startDate={startDate} setStartDate={setStartDate} today={today} progress={progress}
      pushEnabled={pushEnabled} setPushEnabled={setPushEnabled}
      pushLoading={pushLoading} setPushLoading={setPushLoading}
      pushSubscription={pushSubscription} setPushSubscription={setPushSubscription}
      reminderHour={reminderHour} setReminderHour={setReminderHour}
      reminderHourKey="vocab_reminder_hour"
      cardMode={cardMode} setCardMode={isPatternCourse ? setCardMode : null}
    /></Suspense>;
  }

  return null;
}

export default App;
