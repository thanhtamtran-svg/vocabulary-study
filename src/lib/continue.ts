// Which course the picker's "Continue" block points at (V02 / V03).
//
// Three different things used to be mixed up: the course last LOOKED at, the
// course last ANSWERED in, and a lesson that is paused half-way. Opening a
// course and leaving without answering must not steal the block from a lesson
// the learner is actually in the middle of.
//
//   1. a paused lesson or review that has at least one answer; when several
//      courses have one, the most recently answered wins (the others stay
//      reachable from their own course card, which shows "Paused at card …")
//   2. otherwise the course last answered in, if it is still started
//   3. otherwise nothing: a brand-new learner just sees the course list

export type ContinueInput = { id: string; started: boolean; session: any };
export type ContinueTarget = { id: string; kind: 'resume' | 'course'; pos?: number; total?: number };

export function pausedSession(raw): { pos: number; total: number; at: number } | null {
  if (!raw || typeof raw !== 'object' || raw.done) return null;
  if (!Array.isArray(raw.keys) || typeof raw.pos !== 'number' || raw.pos >= raw.keys.length) return null;
  if (!Array.isArray(raw.answers) || raw.answers.length === 0) return null;
  return { pos: raw.pos, total: raw.keys.length, at: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0 };
}

export function pickContinue(courses: ContinueInput[], lastAnswered: string | null): ContinueTarget | null {
  var best: ContinueTarget | null = null, bestAt = -1;
  courses.forEach(function(c) {
    if (!c.started) return;
    var p = pausedSession(c.session);
    if (p && p.at > bestAt) { bestAt = p.at; best = { id: c.id, kind: 'resume', pos: p.pos, total: p.total }; }
  });
  if (best) return best;
  var last = courses.filter(function(c) { return c.id === lastAnswered && c.started; })[0];
  return last ? { id: last.id, kind: 'course' } : null;
}
