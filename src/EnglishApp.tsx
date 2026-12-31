import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { takeResumeIntent } from './lib/prefs';
import { ENGLISH_VOCAB_DATA, ENGLISH_CATS, ENGLISH_TYPES } from './english-vocab-data';
import { SUPABASE_URL, SUPABASE_KEY } from './lib/supabase';
import {
  ENGLISH_TYPE_TAGS, ENGLISH_TYPE_NAMES, ENGLISH_REVIEW_LABELS, ENGLISH_REVIEW_METHODS,
  ENGLISH_DUAL_CODING_TIPS, ENGLISH_SCIENCE_TIPS, ENGLISH_MEMORY_STAGES,
  ENGLISH_SENTENCE_TEMPLATES, ENGLISH_STORAGE_KEY, ENGLISH_SYNC_EMAIL_KEY
} from './lib/english-constants';
import { dateKey, parseDate, formatDate, addDays, getStudyDay, todayDate } from './lib/dates';
import { speakEnglish } from './lib/english-speech';
import { stopSpeaking } from './lib/speech';
import { useStudyCore, usePrefs } from './lib/use-study-core';
import { mergeFullState, mergeProgress, cloudPull, cloudPush } from './lib/sync';
import { fetchWordImage, generateWordImage, fetchCachedExplanation, fetchIPAAndDefinition, fetchExplanation } from './lib/api';
import { getMemoryStage } from './lib/memory-stages';
import { computeDailyStreak, countCompletedBatches, findNextBatch } from './lib/streak';
import {
  selectExerciseWords, generateExerciseItems, fetchExerciseSentences
} from './lib/english-exercise-engine';
import { scheduleRetry, nextExerciseRecord } from './lib/exercise-core';
import { checkSentence } from './lib/api';
import { wordLinkHref, readWordLink, clearWordLink, findWordIndex } from './lib/word-link';

import { useToast } from './components/Toast';

const SetupScreen = lazy(() => import('./views/SetupScreen'));
const Dashboard = lazy(() => import('./views/Dashboard'));
const SessionView = lazy(() => import('./views/SessionView'));
const CompleteView = lazy(() => import('./views/CompleteView'));
const ExerciseView = lazy(() => import('./views/ExerciseView'));
const ExerciseComplete = lazy(() => import('./views/ExerciseComplete'));
const ProgressView = lazy(() => import('./views/ProgressView'));
const BrowseView = lazy(() => import('./views/BrowseView'));
const SettingsView = lazy(() => import('./views/SettingsView'));

// English storage helpers (separate from German)
function loadEnglishState() {
  try {
    const raw = localStorage.getItem(ENGLISH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

function saveEnglishState(state) {
  try {
    localStorage.setItem(ENGLISH_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch(e) { return false; }
}

// Generate batches of 8 from the word list
function makeBatches(wordCount, batchSize) {
  var result = [];
  for (var i = 0; i < wordCount; i += batchSize) {
    var batch = [];
    for (var j = i; j < Math.min(i + batchSize, wordCount); j++) {
      batch.push(j);
    }
    result.push(batch);
  }
  return result;
}

// ===== MAIN APP =====
function EnglishApp({onHome}) {
  const toast = useToast();
  const saved = useMemo(() => {
    var state = loadEnglishState();
    // Guard: if saved data doesn't have lang='english' marker, it's leaked German data — discard and go home
    if (state && state.lang !== 'english') {
      localStorage.removeItem(ENGLISH_STORAGE_KEY);
      localStorage.removeItem('english_study_dates');
      localStorage.removeItem('english_exercise_progress');
      localStorage.removeItem('vocab_language');
      window.location.reload();
      return null;
    }
    // One-time safety copy of the pre-2026-12 save (rollback path).
    try {
      if (state && state.schemaVersion !== 2 && !localStorage.getItem(ENGLISH_STORAGE_KEY + '_pre_v2')) {
        localStorage.setItem(ENGLISH_STORAGE_KEY + '_pre_v2', localStorage.getItem(ENGLISH_STORAGE_KEY));
      }
    } catch (e) {}
    return state;
  }, []);
  const [prefs, setPrefs] = usePrefs();

  const [view, setView] = useState("dashboard");
  const [startDate, setStartDate] = useState(() => {
    if (saved?.startDate) return parseDate(saved.startDate);
    const d = new Date();
    d.setHours(0,0,0,0);
    return d;
  });
  const [started, setStarted] = useState(() => saved?.started || false);
  const [progress, setProgress] = useState(() => saved?.progress || {});
  const [todayCompleted, setTodayCompleted] = useState(() => {
    if (saved?.todayCompleted && saved?.completedDate === dateKey(todayDate())) {
      return saved.todayCompleted;
    }
    return {learnCount: 0, learnedBatches: [], reviews: {}};
  });

  // Daily streak state
  const [studyDates, setStudyDates] = useState(() => {
    try { var d = localStorage.getItem('english_study_dates'); return d ? JSON.parse(d) : []; } catch { return []; }
  });

  // Calculate daily streak with rest-day freeze — pure logic lives in
  // lib/streak.ts (B-005) where it has regression tests.
  const dailyStreak = useMemo(
    () => computeDailyStreak(studyDates, todayDate(), prefs.restDays),
    [studyDates, prefs.restDays]
  );

  // Record today as a study day when user completes a batch or exercise
  function recordStudyDay() {
    var todayStr = dateKey(todayDate());
    setStudyDates(function(prev) {
      if (prev.includes(todayStr)) return prev;
      var updated = prev.concat([todayStr]);
      localStorage.setItem('english_study_dates', JSON.stringify(updated));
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
    var dateSet = new Set(studyDates);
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
        beforeStart: wd < startDate,
        date: dk
      });
    }
    return result;
  }, [studyDates, prefs.restDays, startDate]);

  // View-only card decks (word lookup, a card opened from Browse): never
  // rated, never persisted. Rated sessions live in useStudyCore.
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


  // Definition state
  const [wordDefinition, setWordDefinition] = useState('');
  const [defImage, setDefImage] = useState(null); // {url} for definition illustration

  // Push notification state
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);

  const [pushSubscription, setPushSubscription] = useState(null);
  const [reminderHour, setReminderHour] = useState(() => {
    try { return parseInt(localStorage.getItem('english_reminder_hour')) || 8; } catch { return 8; }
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
              localStorage.setItem('english_reminder_hour', data.reminderHour);
            }
          }).catch(function() {});
        }
      });
    });
    // Register service worker
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      var basePath = new URL('.', window.location.href).pathname;
      navigator.serviceWorker.register(basePath + 'sw.js?v=5').catch(function() {});
    }
  }, []);

  // Cloud sync state
  const [syncEmail, setSyncEmail] = useState(() => {
    try { return localStorage.getItem(ENGLISH_SYNC_EMAIL_KEY) || ''; } catch { return ''; }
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
    try { var d = localStorage.getItem('english_exercise_progress'); return d ? JSON.parse(d) : {}; } catch { return {}; }
  }); // {wordIdx: {attempts, correct, lastExercise, nextReview, streak}}
  const [exerciseSelectedIdx, setExerciseSelectedIdx] = useState(-1); // for multiple choice
  const [exerciseChecking, setExerciseChecking] = useState(false); // AI checking a written sentence
  const exerciseSessionRef = useRef(null);
  exerciseSessionRef.current = exerciseSession;

  // Save exercise progress
  useEffect(function() {
    try { localStorage.setItem('english_exercise_progress', JSON.stringify(exerciseProgress)); } catch(e) {}
  }, [exerciseProgress]);

  // Browse state lives here so filters, selection and scroll position
  // survive opening a card and coming back.
  const [browseState, setBrowseState] = useState({ q: '', filters: {}, selected: {}, shown: 100, scroll: 0 });

  const words = ENGLISH_VOCAB_DATA;
  const batches = useMemo(() => makeBatches(words.length, 8), [words]);
  const cats = ENGLISH_CATS;
  const today = useMemo(todayDate, []);

  // Next batch / completed count — pure logic in lib/streak.ts (B-005).
  // English progress is keyed by word index directly, so keyFor is identity.
  const idKey = useCallback(function(wi) { return wi; }, []);
  const nextBatch = useMemo(() => findNextBatch(batches, progress, idKey), [progress, batches, idKey]);
  const batchesCompleted = useMemo(() => countCompletedBatches(batches, progress, idKey), [progress, batches, idKey]);

  // Progress is keyed by word index (stored as "0", "1", ... in JSON).
  const keyFor = useCallback(function(wi) { return String(wi); }, []);
  const idxForKey = useCallback(function(k) {
    if (!/^\d+$/.test(String(k))) return undefined;
    var n = parseInt(k, 10);
    return n < words.length ? n : undefined;
  }, [words]);
  const saveErrorShown = useRef(false);
  const onSaveError = useCallback(function() {
    if (saveErrorShown.current) return;
    saveErrorShown.current = true;
    toast.error('Could not save on this device (storage is full or blocked). Your last saved progress is still safe \u2014 export a backup from Settings.');
  }, [toast]);
  const core = useStudyCore({
    storageKey: ENGLISH_STORAGE_KEY, courseId: 'english', words: words, batches: batches,
    progress: progress, setProgress: setProgress, exerciseProgress: exerciseProgress,
    keyFor: keyFor, idxForKey: idxForKey, getWord: getWord, today: today, startDate: startDate, started: started,
    excludeCats: null, nextBatch: nextBatch, batchesCompleted: batchesCompleted,
    setTodayCompleted: setTodayCompleted, setStudyDates: setStudyDates, studyDatesKey: 'english_study_dates',
    learnKind: 'learn', onSaveError: onSaveError, prefs: prefs, exportPrefix: 'english_progress_',
    snapshot: function() {
      return { startDate: dateKey(startDate), started: started, todayCompleted: todayCompleted,
        completedDate: dateKey(today), studyDates: studyDates };
    },
    applyRestored: function(r) {
      setProgress(r.progress);
      setExerciseProgress(r.exerciseProgress);
      try { localStorage.setItem('english_study_dates', JSON.stringify(r.studyDates)); } catch (e) {}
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
    // Look up a saved image only; drawing one needs the "Create a picture" button
    setImageLoading('checking');
    setWordImage(null);
    fetchWordImage(w.german, w.english, w.type).then(function(img) {
      if (cancelled) return;
      setWordImage(img);
      setImageLoading(false);
    }).catch(function() { if (!cancelled) setImageLoading(false); });
    // Auto-load cached explanation (no API cost)
    setAiExplanation('');
    setAiError('');
    setAiLoading(false);
    setAiSaveStatus('');
    fetchCachedExplanation(w.german, 'en').then(function(text) {
      if (cancelled) return;
      if (text) {
        setAiExplanation(text);
        setAiSaveStatus('saved');
      }
    });
    // Skip IPA/definition fetch for English (definition is already in the data)
    setWordIPA('');
    setWordDefinition('');
    setDefImage(null);
    // Autoplay pronunciation
    speakEnglish(w.german);
    return function() { cancelled = true; };
  }, [view, currentIdx, sessionWords]);


  const totalLearned = useMemo(() =>
    Object.keys(progress).filter(k => progress[k].learned).length
  , [progress]);

  const totalMastered = useMemo(() =>
    Object.keys(progress).filter(k => getMemoryStage(progress[k]) >= 5).length
  , [progress]);

  // ===== EXERCISE GENERATOR =====
  // Compute exercise stats for dashboard
  var exerciseStats = useMemo(function() {
    var weak = [], due = [], strong = [], neverPracticed = [];
    Object.keys(progress).forEach(function(k) {
      if (!progress[k] || !progress[k].learned) return;
      var wi = parseInt(k);
      var ep = exerciseProgress[wi] || {};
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
    });
    return {weak: weak, due: due, strong: strong, neverPracticed: neverPracticed,
      totalPracticed: totalLearned - neverPracticed.length};
  }, [progress, exerciseProgress, totalLearned, today]);

  const [exerciseLoading, setExerciseLoading] = useState(false);

  // Autoplay pronunciation for listening exercises
  useEffect(function() {
    if (view !== 'exercise' || !exerciseSession) return;
    var item = exerciseSession.items[exerciseIdx];
    if (item && item.type === 'listening' && !exerciseFeedback) {
      setTimeout(function() { speakEnglish(item.germanWord); }, 300);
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
        if (union.length === prev.length) return prev;
        localStorage.setItem('english_study_dates', JSON.stringify(union));
        return union;
      });
    }
  }, [progress, exerciseProgress]);

  // Auto-save to localStorage
  useEffect(() => {
    var ok = saveEnglishState({
      lang: 'english',
      schemaVersion: 2,
      startDate: dateKey(startDate),
      started,
      progress,
      todayCompleted,
      completedDate: dateKey(today)
    });
    if (!ok) onSaveError();
  }, [startDate, started, progress, todayCompleted, today]);

  // Cloud sync: pull on mount, merge with local, push merged result
  const isSyncingRef = useRef(false);
  useEffect(function() {
    if (!syncEmail || syncRef.current) return;
    syncRef.current = true;
    isSyncingRef.current = true;
    setSyncStatus('syncing');
    setSyncMsg('Syncing...');
    cloudPull(syncEmail, 'english').then(function(remote) {
      if (remote && remote.lang !== 'english' && remote.progress) remote = null;
      if (remote && remote.progress) {
        var localSnapshot = {
          progress: progress, exerciseProgress: exerciseProgress,
          todayCompleted: todayCompleted, completedDate: dateKey(today),
          startDate: dateKey(startDate), started: started,
        };
        var merged = mergeFullState(localSnapshot, remote, dateKey(today));
        setProgress(merged.progress);
        setExerciseProgress(merged.exerciseProgress);
        setTodayCompleted(merged.todayCompleted);
        if (merged.startDate && !saved?.startDate) setStartDate(parseDate(merged.startDate));
        if (merged.started) setStarted(true);
        localStorage.setItem('english_exercise_progress', JSON.stringify(merged.exerciseProgress));
        return cloudPush(syncEmail, {
          lang: 'english',
          startDate: merged.startDate || dateKey(startDate),
          started: merged.started,
          progress: merged.progress,
          todayCompleted: merged.todayCompleted,
          completedDate: dateKey(today),
          exerciseProgress: merged.exerciseProgress,
          studyDates: studyDates,
        }, 'english');
      } else if (Object.keys(progress).length > 0) {
        return cloudPush(syncEmail, {
          lang: 'english', startDate: dateKey(startDate), started: started,
          progress: progress, todayCompleted: todayCompleted,
          completedDate: dateKey(today), exerciseProgress: exerciseProgress,
          studyDates: studyDates,
        }, 'english');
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
        lang: 'english', startDate: dateKey(startDate), started: started,
        progress: progress, todayCompleted: todayCompleted,
        completedDate: dateKey(today), exerciseProgress: exerciseProgress,
        studyDates: studyDates,
      }, 'english').then(function(ok) {
        // B-006: surface auto-push failures instead of swallowing them.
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
        lang: 'english', startDate: dateKey(startDate), started: started,
        progress: progress, todayCompleted: todayCompleted,
        completedDate: dateKey(today), exerciseProgress: exerciseProgress,
        studyDates: studyDates,
      }, 'english');
    };
    window.addEventListener('beforeunload', handler);
    window.addEventListener('visibilitychange', handler);
    return function() {
      window.removeEventListener('beforeunload', handler);
      window.removeEventListener('visibilitychange', handler);
    };
  }, [syncEmail, started, startDate, progress, todayCompleted, today, exerciseProgress]);

  // B-006: "Sync now" — the sync bar in Nav emits this event on tap.
  useEffect(function() {
    if (!syncEmail) return;
    var handler = function() { connectSync(syncEmail); };
    window.addEventListener('vocab-sync-now', handler);
    return function() { window.removeEventListener('vocab-sync-now', handler); };
  });

  function connectSync(email) {
    localStorage.setItem(ENGLISH_SYNC_EMAIL_KEY, email);
    setSyncEmail(email);
    setSyncStatus('syncing');
    setSyncMsg('Connecting...');
    cloudPull(email, 'english').then(function(remote) {
      if (remote && remote.lang !== 'english' && remote.progress) remote = null;
      if (remote && remote.progress) {
        var localSnapshot = {
          progress: progress, exerciseProgress: exerciseProgress,
          todayCompleted: todayCompleted, completedDate: dateKey(today),
          startDate: dateKey(startDate), started: started,
        };
        var merged = mergeFullState(localSnapshot, remote, dateKey(today));
        setProgress(merged.progress);
        setExerciseProgress(merged.exerciseProgress);
        setTodayCompleted(merged.todayCompleted);
        if (remote.startDate) setStartDate(parseDate(remote.startDate));
        if (merged.started) setStarted(true);
        localStorage.setItem('english_exercise_progress', JSON.stringify(merged.exerciseProgress));
        cloudPush(email, {
          lang: 'english', startDate: merged.startDate || dateKey(startDate),
          started: merged.started, progress: merged.progress,
          todayCompleted: merged.todayCompleted, completedDate: dateKey(today),
          exerciseProgress: merged.exerciseProgress, studyDates: studyDates,
        }, 'english');
        setSyncStatus('done');
        setSyncMsg('Connected & synced!');
      } else {
        cloudPush(email, {
          lang: 'english', startDate: dateKey(startDate), started: started,
          progress: progress, todayCompleted: todayCompleted,
          completedDate: dateKey(today), exerciseProgress: exerciseProgress,
          studyDates: studyDates,
        }, 'english');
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
    localStorage.removeItem(ENGLISH_SYNC_EMAIL_KEY);
    setSyncEmail('');
    setSyncStatus('idle');
    setSyncMsg('');
  }

  function getWord(wi) {
    var w = words[wi];
    return {
      german: w[0],      // phrase (displayed as the "word" in views)
      english: w[1],     // definition
      cat: cats[w[2]],
      type: ENGLISH_TYPES[w[3]],
      typeClass: ENGLISH_TYPE_TAGS[w[3]] || 'tag-found',
      idx: wi
    };
  }

  // Opened from an exercise's "Review this word" link: show that one card.
  useEffect(function() {
    var link = readWordLink();
    if (!link || link.lang !== 'english') return;
    clearWordLink();
    var wi = findWordIndex(words, link.word);
    if (wi < 0 || !started) return;
    setViewOnly({words: [{idx: wi, ...getWord(wi)}], type: {type: 'lookup'}, idx: 0});
    setViewFlipped(false);
    setView('session');
  }, []);

  function wordLink(wi) {
    return wordLinkHref('english', words[wi][0]);
  }

  function batchLabel(n) { return n ? 'Lesson ' + n + ' \u00B7 ' + cats[words[batches[n - 1][0]][2]] : ''; }

  // ---- session actions handed to the screens ----
  function openSession(ok) { if (ok) { setViewOnly(null); setView('session'); } return ok; }
  function leaveSession() {
    stopSpeaking();
    var back = viewOnly && viewOnly.type.type === 'browse' ? 'browse'
      : core.session && core.session.kind === 'custom' && core.session.filter ? 'browse' : 'dashboard';
    if (!viewOnly) core.leave();
    setViewOnly(null);
    setView(back);
  }
  useEffect(function() {
    if (takeResumeIntent('english') && core.saved) { if (core.resume('main')) { setViewOnly(null); setView('session'); } }
  }, []);
  const actions = {
    learn: function() { return openSession(core.startLearn()); },
    review: function(max) { return openSession(core.startReview(max)); },
    resume: function(slot) { return openSession(core.resume(slot)); },
    // Quick Practice: a short round over items already met (lib/quick.ts).
    quick: function(size, dueOnly) { return openSession(core.startQuick(size, dueOnly)); },
    startOver: function(slot) { return openSession(core.startOver(slot)); },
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

  function startExercise() {
    var selected = selectExerciseWords(progress, exerciseProgress, words, today);
    if (!selected || selected.length < 3) {
      toast.info('You need at least 5 learned words to start exercises. Keep learning!');
      return;
    }
    setExerciseLoading(true);

    // Fetch AI sentences (async), then start exercise
    fetchExerciseSentences(selected, getWord).then(function(aiData) {
      // Extract passage from any word's data
      var aiPassage = null;
      if (aiData) {
        Object.keys(aiData).forEach(function(k) {
          if (aiData[k] && aiData[k].passage && !aiPassage) aiPassage = aiData[k].passage;
        });
      }
      var items = generateExerciseItems(selected, aiData, aiPassage, getWord, words, exerciseProgress, progress);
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
      var items = generateExerciseItems(selected, null, null, getWord, words, exerciseProgress, progress);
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

  function corePhrase(text) {
    return text
      .replace(/\s*\+\s*.*/g, '')
      .replace(/\s*\(.*?\)\s*/g, ' ')
      .replace(/\s*=\s*\w.*$/, '')
      .replace(/\s+/g, ' ')
      .trim().toLowerCase();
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
      checkSentence(userAnswer, item.targetWord, item.hint, 'en').then(function(r) {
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
      correct = item.options[exerciseSelectedIdx].wi === item.wordIdx;
    } else {
      // Generic text input comparison
      userAnswer = exerciseAnswer.trim();
      var stripTrailingPunct = function(s) { return s.replace(/[.,!?;:]+$/, '').trim(); };
      var na = stripTrailingPunct(userAnswer.toLowerCase());
      var nc = stripTrailingPunct(item.correctAnswer.toLowerCase());
      var fullAnswer = stripTrailingPunct((item.fullAnswer || item.germanWord || '').toLowerCase());
      correct = na === nc ||
                na === fullAnswer ||
                na === corePhrase(nc) ||
                corePhrase(na) === corePhrase(nc);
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
  // queues the same phrase again 3–5 questions later (exercise-core).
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

    // Update exercise progress for this word
    setExerciseProgress(function(prev) {
      return Object.assign({}, prev, {
        [item.wordIdx]: nextExerciseRecord(prev[item.wordIdx], correct, today, addDays, dateKey)
      });
    });

    // Propagate exercise correct count to main progress (for memory stage calculation)
    if (correct) {
      setProgress(function(p) {
        var prev = p[item.wordIdx] || {};
        return Object.assign({}, p, {
          [item.wordIdx]: Object.assign({}, prev, {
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
    id: 'english', variant: 'english', title: 'IELTS Speaking', desc: 'Express your ideas more naturally', lang: 'en',
    itemLabel: 'phrase', groupLabel: 'topic', isPattern: false,
    hasImages: true, genderDot: false, labelByCat: false,
    streakScope: 'English course only', excludeCats: null,
    words: words, cats: cats, batches: batches, types: ENGLISH_TYPES, typeTags: ENGLISH_TYPE_TAGS,
    emojis: undefined, keyFor: keyFor, idxForKey: idxForKey, getWord: getWord,
    storageKey: ENGLISH_STORAGE_KEY,
  };
  const media = {
    wordImage: wordImage, imageLoading: imageLoading, wordIPA: wordIPA, wordDefinition: wordDefinition,
    defImage: defImage, wordExtras: null,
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

  // ===== SETUP SCREEN =====
  if (!started) {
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
      onNextExamCard={null} progress={progress}
      cardMode="speak" setCardMode={null} batchLabel={batchLabel}
    /></Suspense>;
  }

  // ===== COMPLETION SCREEN =====
  if (view === "complete" && core.session) {
    return <Suspense fallback={loadingFallback}><CompleteView
      core={core} course={course} actions={actions} prefs={prefs} progress={progress} today={today}
      batchLabel={batchLabel} exerciseProgress={exerciseProgress}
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
      lang="en"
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
      focusCat={null} lektionStats={null} setFocusCat={null}
      examSets={null} startExam={null} cardMode="speak" setCardMode={null}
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
      reminderHourKey="english_reminder_hour"
      cardMode="speak" setCardMode={null}
    /></Suspense>;
  }

  return null;
}

export default EnglishApp;
