import React from 'react';
import { previewNextReview } from '../lib/review';

// The four answers. The stored values (1-4) are unchanged from the earlier
// "No idea / Partial / Slow / Instant" buttons, so old history keeps its meaning.
export var RATINGS = [
  { conf: 1, label: 'Again', desc: "I couldn't recall it" },
  { conf: 2, label: 'Hard', desc: 'Recalled with real effort' },
  { conf: 3, label: 'Good', desc: 'Recalled after a moment' },
  { conf: 4, label: 'Easy', desc: 'Knew it straight away' },
];
export function ratingLabel(conf: number) {
  var r = RATINGS.filter(function(x) { return x.conf === conf; })[0];
  return r ? r.label : '';
}

// "Next review" under a button is the real result of the app's schedule for
// that answer (lib/review.previewNextReview). When two answers lead to the
// same day the buttons say so honestly; extra practice shows no date at all
// because it does not move the schedule.
export default function ConfidenceButtons({ onRate, wp, todayKey, kind }:
  { onRate: (c: number) => void; wp?: any; todayKey?: string; kind?: string }) {
  var scheduled = kind === 'learn' || kind === 'review';
  return (
    <div className="confidence-btns" role="group" aria-label="How well did you remember it?">
      {RATINGS.map(function(r) {
        var next = scheduled && todayKey ? previewNextReview(wp, r.conf, todayKey, kind) : null;
        var nextText = next ? (next.days === 1 ? 'Next review: tomorrow' : 'Next review: in ' + next.days + ' days') : null;
        return <button key={r.conf} type="button" className={'conf-btn conf-' + r.conf}
          aria-label={r.label + '. ' + r.desc + '.' + (nextText ? ' ' + nextText + '.' : '')}
          onClick={function() { onRate(r.conf); }}>
          <span className="lbl">{r.label}<span className="key" aria-hidden="true">{r.conf}</span></span>
          <span className="desc">{r.desc}</span>
          {nextText ? <span className="next">{nextText}</span> : null}
        </button>;
      })}
    </div>
  );
}
