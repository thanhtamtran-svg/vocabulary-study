// What the daily reminder may say (ST-11). The reminder itself is sent by the
// server at the chosen hour and knows nothing about the learner. So each time
// the app is used it leaves a small note for the service worker, on this
// device only: is today already secured, is a break or rest day on, and what
// is really waiting. The service worker turns that into honest words.
// Nothing here leaves the device.
export type ReminderSnapshot = {
  day: string;                 // local date the note was written
  secured: boolean;            // streak already kept on `day`
  streak: number;
  nextLeft: number; nextName: string;
  restDays: number[];          // weekdays off (0 = Sunday)
  vacations: { from: string; to: string }[];
  paused: number;              // cards left in a paused lesson
  due: Record<string, number>; // reviews waiting on each of the next days
  item: string;                // 'word' | 'sentence'
};

var DB = 'voca-reminder', STORE = 'kv', KEY = 'snapshot';

export function writeReminderSnapshot(s: ReminderSnapshot) {
  try {
    if (typeof indexedDB === 'undefined') return;
    var open = indexedDB.open(DB, 1);
    open.onupgradeneeded = function() { open.result.createObjectStore(STORE); };
    open.onsuccess = function() {
      try {
        var tx = open.result.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(s, KEY);
        tx.oncomplete = function() { open.result.close(); };
      } catch (e) {}
    };
  } catch (e) {}
}

function pl(n: number, w: string) { return n + ' ' + w + (n === 1 ? '' : 's'); }

// The words for a reminder that arrives on `today` (a local date key). Kept
// in step with the copy of this function in public/sw.js, which cannot import
// modules; reminder-snapshot.test.ts checks the two agree.
export function reminderText(s: ReminderSnapshot | null, today: string, weekday: number) {
  if (!s) return { body: 'A few minutes of practice keeps your streak going.', quiet: false };
  if (s.vacations.some(function(v) { return v.from <= today && today <= v.to; }))
    return { body: 'You are on a break. Nothing is expected today.', quiet: true };
  if (s.day === today && s.secured) return { body: 'Your streak is secured for today. Nothing more is needed.', quiet: true };
  if (s.restDays.indexOf(weekday) !== -1) return { body: 'Rest day: nothing is needed today.', quiet: true };
  if (s.paused > 0) return { body: pl(s.paused, 'card') + ' left in your lesson.', quiet: false };
  var due = 0;
  Object.keys(s.due || {}).forEach(function(d) { if (d <= today) due += s.due[d]; });
  if (s.streak > 0 && s.nextLeft === 1 && s.day < today) return { body: 'One study day to reach ' + s.nextName + '.', quiet: false };
  if (due > 0) return { body: pl(due, s.item) + ' ready for review.', quiet: false };
  return { body: 'A few minutes of practice keeps your streak going.', quiet: false };
}
