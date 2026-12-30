import { History } from './habit';
import { dateKey, parseDate, addDays } from './dates';

// One personal remark after a session (ST-15). Local rules only, on data the
// app really has; at most one remark, the most meaningful first. Nothing here
// judges pronunciation or accuracy: ratings are the learner's own.
//
//   1. an item rated Again before was recalled in this session
//   2. the learner came back after a gap of four days or more
//   3. one sentence skill has been practised far less than the others
export function sessionInsight(o: { session: any; progress: any; history: History; today: string; courseId: string;
  isPattern: boolean; item: string; cardMode?: string }) {
  var s = o.session, p = o.progress || {};
  var recalled = [];
  s.answers.forEach(function(a) {
    if (a.conf < 3 || (a.type && a.type === 'practice')) return;
    var sched = ((p[a.key] || {}).reviews || []).filter(function(r) { return r && (r.type === 'learn' || r.type === 'review'); });
    var prev = sched[sched.length - 2], cur = sched[sched.length - 1];
    if (prev && cur && cur.date === o.today && prev.conf === 1 && prev.date < o.today) recalled.push(a.key);
  });
  if (recalled.length) {
    return { text: recalled.length === 1
      ? 'One ' + o.item + ' you rated Again last time came back to you today.'
      : recalled.length + ' ' + o.item + 's you rated Again last time came back to you today.', action: null };
  }

  var days = Object.keys(o.history.days).filter(function(d) { return d < o.today; }).sort();
  var last = days[days.length - 1];
  if (last) {
    var gap = Math.round((parseDate(o.today).getTime() - parseDate(last).getTime()) / 86400000);
    var todayCount = Object.keys((o.history.days[o.today] || { courses: {} }).courses).length;
    if (gap >= 4 && todayCount > 0 && s.answers.length === (o.history.days[o.today].ats.length || s.answers.length)) {
      return { text: 'First session after ' + gap + ' days away. Starting again is the hard part, and it is done.', action: null };
    }
  }

  if (o.isPattern) {
    var from = dateKey(addDays(parseDate(o.today), -13)), by = { listen: 0, speak: 0, respond: 0 };
    Object.keys(o.history.days).forEach(function(d) {
      if (d < from) return;
      var sk = o.history.days[d].skills;
      Object.keys(by).forEach(function(k) { by[k] += sk[k] || 0; });
    });
    var total = by.listen + by.speak + by.respond;
    if (total >= 12) {
      var low = by.listen <= by.speak ? 'listen' : 'speak';
      var high = low === 'listen' ? 'speak' : 'listen';
      if (by[low] * 4 <= by[high] && o.cardMode !== low) {
        var name = low === 'listen' ? 'Listen' : 'Speak';
        return { text: 'In the last two weeks: ' + by.speak + ' sentences in Speak, ' + by.listen + ' in Listen, ' + by.respond + ' in Respond. ' +
          name + ' has had the least practice.', action: { label: 'Switch to ' + name + ' for the next round', mode: low } };
      }
    }
  }
  return null;
}
