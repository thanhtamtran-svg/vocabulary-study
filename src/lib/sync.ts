import { SUPABASE_URL } from './supabase';
import { sweepUndone } from './undone';
import { isIndexKeyedProgress, migrateProgressToStringKeys, migrateExerciseProgressToStringKeys } from './progress';

var SYNC_URL = SUPABASE_URL + '/functions/v1/sync-progress';

// mergeFullState accepts optional vocabData to migrate index-keyed remote data
// during the transition period (old devices may still push old format)
export function mergeFullState(local, remote, todayDateStr, vocabData) {
  var remoteProgress = remote.progress || {};
  var remoteExerciseProgress = remote.exerciseProgress || {};

  // If remote is still in old format, migrate before merging
  if (vocabData && isIndexKeyedProgress(remoteProgress)) {
    remoteProgress = migrateProgressToStringKeys(remoteProgress, vocabData);
  }
  if (vocabData && isIndexKeyedProgress(remoteExerciseProgress)) {
    remoteExerciseProgress = migrateExerciseProgressToStringKeys(remoteExerciseProgress, vocabData);
  }

  var mp = mergeProgress(local.progress || {}, remoteProgress);

  var mex = mergeExerciseProgress(local.exerciseProgress || {}, remoteExerciseProgress);

  var mtc = local.todayCompleted || {};
  if (remote.todayCompleted && remote.completedDate === todayDateStr) {
    var rLC = remote.todayCompleted.learnCount || (remote.todayCompleted.learn ? 1 : 0);
    var lLC = (local.todayCompleted && local.todayCompleted.learnCount) || 0;
    mtc = {
      learnCount: Math.max(lLC, rLC),
      learnedBatches: [...new Set([
        ...((local.todayCompleted && local.todayCompleted.learnedBatches) || []),
        ...(remote.todayCompleted.learnedBatches || [])
      ])],
      reviews: {
        ...(remote.todayCompleted.reviews || {}),
        ...((local.todayCompleted && local.todayCompleted.reviews) || {})
      }
    };
  }

  // Prefer the EARLIER of local vs remote startDate. A fresh device
  // (e.g. incognito tab) will have local.startDate = today, but the
  // user has been studying since their real start date stored in the
  // cloud. Picking the earlier date prevents the dashboard's Day /
  // Week / "X batches ahead" calculation from resetting to Day 1.
  // ISO date strings (YYYY-MM-DD) compare correctly via < / >.
  var pickEarlier = function(a, b) {
    if (!a) return b;
    if (!b) return a;
    return a < b ? a : b;
  };

  return {
    progress: mp,
    exerciseProgress: mex,
    todayCompleted: mtc,
    startDate: pickEarlier(local.startDate, remote.startDate),
    started: local.started || remote.started,
  };
}

// Per-word exercise records from two sources (two devices, or a course migration).
export function mergeExerciseProgress(local, remote) {
  var mex = {...local};
  Object.keys(remote).forEach(function(k) {
    if (!mex[k]) { mex[k] = remote[k]; return; }
    var l = mex[k], r = remote[k];
    // Last-5 answer window: take the device that practiced most recently.
    var newer = (l.lastExercise || '') >= (r.lastExercise || '') ? l : r;
    mex[k] = {
      recent: newer.recent || l.recent || r.recent,
      attempts: Math.max(l.attempts || 0, r.attempts || 0),
      correct: Math.max(l.correct || 0, r.correct || 0),
      streak: Math.max(l.streak || 0, r.streak || 0),
      lastExercise: (l.lastExercise || '') > (r.lastExercise || '') ? l.lastExercise : r.lastExercise,
      nextReview: (l.nextReview || '') < (r.nextReview || '') ? l.nextReview : r.nextReview
    };
  });
  return mex;
}

export function mergeProgress(local, remote) {
  // Prefer the LATER of two ISO date strings, tolerating a missing side.
  // A bare `a > b` is false whenever either side is undefined, which used
  // to pick the missing side and silently drop a word's real lastReview
  // when the other device hadn't recorded one yet.
  var pickLater = function(a, b) {
    if (!a) return b;
    if (!b) return a;
    return a > b ? a : b;
  };
  var merged = {...local};
  Object.keys(remote).forEach(function(k) {
    if (!merged[k]) { merged[k] = sweepUndone(remote[k]); return; }
    merged[k] = mergeWord(merged[k], remote[k], pickLater);
  });
  return merged;
}

// Latest date among the ratings that drive the schedule.
function lastScheduledDate(reviews) {
  var last = '';
  (reviews || []).forEach(function(r) {
    if (r && (r.type === 'learn' || r.type === 'review') && r.date > last) last = r.date;
  });
  return last;
}

function mergeWord(l, r, pickLater) {
  // Tombstones (2026-12, Undo): a rating the learner took back carries its
  // record id in `undone`. The cloud only ever ADDS reviews, so without this
  // an undone rating would come straight back on the next pull.
  var undone = (l.undone || []).concat((r.undone || []).filter(function(x) { return (l.undone || []).indexOf(x) === -1; }));
  var alive = function(rv) { return !rv || !rv.rid || undone.indexOf(rv.rid) === -1; };
  var allReviews = (l.reviews || []).filter(alive);
  (r.reviews || []).filter(alive).forEach(function(rr) {
    var dup = allReviews.some(function(lr) { return lr.date === rr.date && lr.type === rr.type; });
    if (!dup) allReviews.push(rr);
  });
  // Unknown fields survive the merge (local wins), mirroring the server.
  var out = Object.assign({}, r, l, {
    learned: l.learned || r.learned,
    confidence: Math.max(l.confidence || 0, r.confidence || 0),
    lastReview: pickLater(l.lastReview, r.lastReview),
    reviews: allReviews
  });
  // A word only ever practised (never rated in a lesson) has no confidence;
  // do not invent a 0 for it, or importing the same backup twice would differ.
  if (l.confidence === undefined && r.confidence === undefined) delete out.confidence;
  if (l.learned === undefined && r.learned === undefined) delete out.learned;
  if (out.lastReview === undefined) delete out.lastReview;
  // Correct exercise answers feed the memory stage; before 2026-12 a merge
  // dropped the counter whenever a word existed on both sides.
  var ec = Math.max(l.exerciseCorrect || 0, r.exerciseCorrect || 0);
  if (ec) out.exerciseCorrect = ec; else delete out.exerciseCorrect;
  if (undone.length) {
    out.undone = undone.slice(-12);
    // The side holding the tombstone already restored the word's schedule
    // fields; the other side still reflects the undone rating. Trust the
    // other side only if it has a newer surviving rating of its own.
    var knower = (l.undone && l.undone.length) ? l : r;
    var other = knower === l ? r : l;
    var otherLast = lastScheduledDate((other.reviews || []).filter(alive));
    if (!otherLast || (knower.lastReview && otherLast <= knower.lastReview)) {
      ['learned', 'confidence', 'lastReview'].forEach(function(f) {
        if (knower[f] === undefined) delete out[f]; else out[f] = knower[f];
      });
    }
  } else {
    delete out.undone;
  }
  return out;
}

function authHeaders() {
  var token = '';
  try { token = localStorage.getItem('vocab_auth_token') || ''; } catch (e) {}
  var h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) h['Authorization'] = 'Bearer ' + token;
  return h;
}

export async function cloudPull(email, lang) {
  if (!email) return null;
  try {
    var res = await fetch(SYNC_URL, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action: 'pull', email: email, lang: lang })
    });
    if (!res.ok) return null;
    var json = await res.json();
    return json.data || null;
  } catch (e) {
    return null;
  }
}

export async function cloudPush(email, state, lang) {
  if (!email) return false;
  try {
    var res = await fetch(SYNC_URL, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action: 'push', email: email, lang: lang, data: state })
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

// Does `incoming` know something `local` does not? Used when another tab of
// the same browser saved progress: merging only on real news keeps two open
// tabs from re-saving each other's copy forever.
export function progressHasNews(local, incoming) {
  var l = local || {}, inc = incoming || {};
  for (var k in inc) {
    var iw = inc[k];
    if (!iw) continue;
    var lw = l[k];
    if (!lw) return true;
    var lUndone = lw.undone || [];
    var iUndone = iw.undone || [];
    for (var u = 0; u < iUndone.length; u++) if (lUndone.indexOf(iUndone[u]) === -1) return true;
    if (iw.learned && !lw.learned && !lUndone.length) return true;
    var lr = lw.reviews || [], ir = iw.reviews || [];
    for (var i = 0; i < ir.length; i++) {
      var r = ir[i];
      if (!r) continue;
      if (r.rid && lUndone.indexOf(r.rid) !== -1) continue;
      var known = lr.some(function(x) { return x && ((r.rid && x.rid === r.rid) || (x.date === r.date && x.type === r.type)); });
      if (!known) return true;
    }
  }
  return false;
}
