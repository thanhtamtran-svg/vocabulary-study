import { mergeProgress, mergeExerciseProgress } from './sync';
import { normalizeExtras, Extras } from './prefs';

// Backup file format (export / import) — T10.
//
//   v1 (before 2026-12): { startDate, started, progress, todayCompleted,
//                          completedDate, exportDate }
//   v2:                  v1 + { backupVersion: 2, course, exerciseProgress,
//                          studyDates, extras }
//
// v2 only ADDS fields, so an old app can still read a new file (it ignores
// what it does not know) and this app reads both. Email addresses, sync
// tokens and the unfinished session are never written to a backup.

export const BACKUP_VERSION = 2;

// Fields from retired features (the key-result link removed on 2026-12-30)
// are neither written to new backups nor read from old ones. An old file
// that has one still imports all of its learning data. Whatever is already
// stored on the device is left alone: it is ignored, not erased.
var RETIRED_EXTRAS = ['unis'];
function withoutRetired<T>(extras: T): T {
  if (!extras || typeof extras !== 'object') return extras;
  var out: any = Object.assign({}, extras);
  RETIRED_EXTRAS.forEach(function(k) { delete out[k]; });
  return out;
}

export function buildBackup(o: {
  course: string; startDate: string; started: boolean; progress; exerciseProgress;
  todayCompleted; completedDate: string; studyDates: string[]; extras: Extras; now: Date;
  habit?: any;   // the streak ledger (breaks, rest-day changes, finished day plans); shared by all courses
}) {
  return {
    backupVersion: BACKUP_VERSION,
    course: o.course,
    startDate: o.startDate,
    started: o.started,
    progress: o.progress,
    exerciseProgress: o.exerciseProgress || {},
    todayCompleted: o.todayCompleted,
    completedDate: o.completedDate,
    studyDates: o.studyDates || [],
    extras: withoutRetired(o.extras),
    habit: o.habit || undefined,
    exportDate: o.now.toISOString(),
  };
}

export type ParsedBackup = {
  version: number; course: string | null; startDate: string | null; started: boolean;
  progress; exerciseProgress; todayCompleted; completedDate: string | null;
  studyDates: string[]; extras: Extras | null; wordCount: number;
  habit: any | null;   // absent in backups made before the streak system
};

// Throws Error('…') with a learner-readable message when the file is not a
// backup of this app.
export function parseBackup(text: string): ParsedBackup {
  var data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('This file is not valid JSON.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('This file is not a Vocabulary Study backup.');
  if (!data.progress || typeof data.progress !== 'object' || Array.isArray(data.progress)) {
    throw new Error('This file has no progress in it.');
  }
  var version = typeof data.backupVersion === 'number' ? data.backupVersion : 1;
  if (version > BACKUP_VERSION) throw new Error('This backup was made by a newer version of the app. Update the app, then import again.');
  var okDate = function(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null; };
  return {
    version: version,
    course: typeof data.course === 'string' ? data.course : null,
    startDate: okDate(data.startDate),
    started: !!data.started || !!okDate(data.startDate),
    progress: data.progress,
    exerciseProgress: data.exerciseProgress && typeof data.exerciseProgress === 'object' ? data.exerciseProgress : {},
    todayCompleted: data.todayCompleted || null,
    completedDate: okDate(data.completedDate),
    studyDates: Array.isArray(data.studyDates) ? data.studyDates.filter(okDate) : [],
    extras: data.extras ? withoutRetired(normalizeExtras(data.extras)) : null,
    habit: data.habit && typeof data.habit === 'object' && !Array.isArray(data.habit) ? data.habit : null,
    wordCount: Object.keys(data.progress).filter(function(k) { return data.progress[k] && data.progress[k].learned; }).length,
  };
}

// 'merge' (default) keeps everything on both sides — importing the same file
// twice changes nothing the second time. 'replace' takes the file as is.
export function applyBackup(current: { progress; exerciseProgress; studyDates: string[]; extras: Extras; startDate: string },
  b: ParsedBackup, mode: 'merge' | 'replace') {
  if (mode === 'replace') {
    return {
      progress: b.progress, exerciseProgress: b.exerciseProgress,
      studyDates: b.studyDates.slice().sort(),
      extras: b.extras || current.extras,
      startDate: b.startDate || current.startDate,
    };
  }
  var studyDates = current.studyDates.concat(b.studyDates.filter(function(d) { return current.studyDates.indexOf(d) === -1; })).sort();
  var extras = current.extras;
  if (b.extras) {
    var notes = Object.assign({}, b.extras.notes);
    Object.keys(current.extras.notes).forEach(function(k) {
      var mine = current.extras.notes[k], theirs = notes[k];
      if (!theirs || (mine.at || 0) >= (theirs.at || 0)) notes[k] = mine;
    });
    var seenWeeks = {};
    var reflections = current.extras.reflections.concat(b.extras.reflections).filter(function(r) {
      if (seenWeeks[r.week]) return false;
      seenWeeks[r.week] = true; return true;
    });
    extras = Object.assign({}, current.extras, {
      favorites: Object.assign({}, b.extras.favorites, current.extras.favorites),
      notes: notes,
      reflections: reflections,
      imageOverrides: Object.assign({}, b.extras.imageOverrides, current.extras.imageOverrides),
    });
  }
  var earlier = b.startDate && b.startDate < current.startDate ? b.startDate : current.startDate;
  return {
    progress: mergeProgress(current.progress, b.progress),
    exerciseProgress: mergeExerciseProgress(current.exerciseProgress, b.exerciseProgress),
    studyDates: studyDates, extras: extras, startDate: earlier,
  };
}

// Safety copy taken right before an import or a schema upgrade, so a bad
// file (or a failed write) can be rolled back from Settings.
export function recoveryKey(storageKey: string) { return storageKey + '_recovery'; }

export function saveRecovery(storageKey: string, snapshot, reason: string, now: Date): boolean {
  try {
    localStorage.setItem(recoveryKey(storageKey), JSON.stringify({ reason: reason, savedAt: now.toISOString(), snapshot: snapshot }));
    return true;
  } catch (e) { return false; }
}

export function loadRecovery(storageKey: string) {
  try {
    var raw = JSON.parse(localStorage.getItem(recoveryKey(storageKey)) || 'null');
    return raw && raw.snapshot ? raw : null;
  } catch (e) { return null; }
}
