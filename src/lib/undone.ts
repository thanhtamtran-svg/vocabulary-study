// Tombstone sweep (Undo, 2026-12).
//
// A rating the learner took back leaves its record id in `wp.undone`. On the
// device that did the Undo the record itself is gone, but the cloud only ever
// ADDS (its merge unions reviews and ORs `learned`), so a cloud row can carry
// the undone record AND the tombstone side by side. A device that has no local
// entry for that word receives the row as-is. This function is the one place
// that turns such a row back into what the learner actually did: the undone
// records are dropped and the schedule fields are re-derived from the ratings
// that survive. It changes nothing when there is nothing to sweep.
function drivesSchedule(r) { return r && (r.type === 'learn' || r.type === 'review' || !r.type); }

export function sweepUndone(wp) {
  if (!wp || !wp.undone || !wp.undone.length || !wp.reviews) return wp;
  var kept = wp.reviews.filter(function(r) { return !r || !r.rid || wp.undone.indexOf(r.rid) === -1; });
  if (kept.length === wp.reviews.length) return wp;
  var out = Object.assign({}, wp, { reviews: kept });
  var last = null;
  kept.forEach(function(r) { if (drivesSchedule(r) && r.date && (!last || r.date >= last.date)) last = r; });
  if (!last) {
    delete out.learned; delete out.confidence; delete out.lastReview;
  } else {
    out.learned = true; out.confidence = last.conf; out.lastReview = last.date;
  }
  return out;
}
