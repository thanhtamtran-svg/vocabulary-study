import React from 'react';
import Icon from '../components/Icon';
import { RATINGS } from '../components/ConfidenceButtons';
import { plural, pluralWord } from '../lib/text';
import { dueSummary, dueSummaryText } from '../lib/review';
import { REVIEW_SESSION_SMALL } from '../lib/use-study-core';

function formatActive(ms: number) {
  var sec = Math.round(ms / 1000);
  if (sec < 60) return sec + ' sec';
  var m = Math.floor(sec / 60), s = sec % 60;
  return m + ' min' + (s >= 10 && m < 10 ? ' ' + s + ' sec' : '');
}

// End of a rated session. Every number here is read from the session that
// just finished; there are no scores or praise that the data does not back.
export default React.memo(function CompleteView({ core, course, actions, prefs, progress, today, batchLabel }: any) {
  var s = core.session, sum = core.summary;
  var item = course.itemLabel;
  var kind = s.kind;
  var answers = {};
  s.answers.forEach(function(a) { answers[a.key] = a; });
  var difficultIdx = sum.difficult.map(function(k) { return course.idxForKey(k); }).filter(function(i) { return i !== undefined; });
  var ov = core.overview;
  var moreDue = ov.dueCount;
  var canLearn = core.learnChunk.length > 0 && core.newPlanned > 0;
  var scheduled = kind === 'learn' || kind === 'review';

  var heading = kind === 'learn' ? plural(sum.total, 'new ' + item) + ' practised'
    : kind === 'review' ? plural(sum.total, item) + ' reviewed'
    : 'Extra practice done';

  // One honest sentence about how it went. It never promises a date: the
  // line under the numbers states the real schedule, read back from what was
  // saved, and extra practice says plainly that it changes none of it.
  var good = sum.good + sum.easy, hard = sum.rated - good;
  var feedback = sum.rated === 0 ? ''
    : hard === 0 ? (sum.rated === 1 ? 'You recalled it.' : 'You recalled every one of them.')
    : sum.rated === 1 ? 'That ' + item + ' took some effort. Try it once more?'
    : good === 0 ? 'These all took effort today. That happens, especially the first time you meet them.'
    : 'You recalled ' + good + ' of ' + sum.rated + '. ' + (hard === 1 ? 'One took some effort.' : hard + ' took some effort.');

  // When these cards really come back (lesson / review only).
  var due = scheduled ? dueSummary(progress, s.answers.map(function(a) { return a.key; }), today) : null;
  var dueLine = due && due.groups.length ? 'Next review: ' + dueSummaryText(due, function(n) { return plural(n, item); }) + '.' : '';
  var retryLabel = difficultIdx.length === 1 ? 'Practise it again' : 'Practise these ' + difficultIdx.length + ' again';

  var next = moreDue > 0 ? { label: 'Review ' + plural(Math.min(moreDue, REVIEW_SESSION_SMALL * 2), 'more ' + item), run: function() { actions.review(); } }
    : canLearn ? { label: 'Learn ' + plural(core.newPlanned, 'new ' + item), run: actions.learn }
    : null;

  return (
    <div className="app">
      <main className="content w-680" style={{paddingTop:'max(28px, env(safe-area-inset-top, 28px))'}}>
        <p className="eyebrow">{kind === 'learn' ? (batchLabel(s.batchIdx) || 'Lesson') : kind === 'review' ? 'Review' : 'Extra practice'}</p>
        <h1>{heading}</h1>
        {prefs.feedback && feedback ? <p className="lede">{feedback}</p> : null}

        <div className="stat-grid four" role="list" aria-label="Your answers">
          {RATINGS.map(function(r) {
            var n = [0, sum.again, sum.hard, sum.good, sum.easy][r.conf];
            return <div className="stat" role="listitem" key={r.conf}>
              <div className="num">{n}</div>
              <div className="label">{r.label}</div>
            </div>;
          })}
        </div>
        <p className="small muted">
          {sum.activeMs > 3000 ? 'Active time: ' + formatActive(sum.activeMs) + '. ' : ''}
          {sum.hints ? plural(sum.hints, 'hint') + ' used. ' : ''}
          {scheduled ? dueLine : 'Extra practice is recorded, and it does not change your review dates.'}
        </p>

        <div className="stack" style={{margin:'18px 0'}}>
          {next ? <button type="button" className="btn btn-primary btn-lg" onClick={next.run}>{next.label}</button>
            : <button type="button" className="btn btn-primary btn-lg" onClick={actions.done}>Done for now</button>}
          {next ? <button type="button" className="btn btn-secondary" onClick={actions.done}>Done for now</button> : null}
          {difficultIdx.length > 0 ? <button type="button" className="btn btn-secondary"
            onClick={function() { actions.custom(difficultIdx, { title: 'Difficult ' + pluralWord(2, item) }); }}>
            {retryLabel}
          </button> : null}
          {difficultIdx.length > 0 && scheduled ? <p className="tiny muted center" style={{margin:0}}>
            Practising again is extra practice: your review dates stay as shown above.</p> : null}
          <button type="button" className="linkish" style={{alignSelf:'center'}} onClick={actions.undo}>
            <Icon name="undo" />Undo last answer</button>
        </div>

        <section className="card" aria-label="Cards in this session">
          <h2 style={{marginTop:0}}>In this session</h2>
          <ul className="attention-list">
            {core.cards.map(function(w, i) {
              var a = answers[w.key];
              var r = a ? RATINGS[a.conf - 1] : null;
              return <li key={i}>
                <div>
                  <div style={{fontWeight:600,overflowWrap:'anywhere'}} lang={course.lang}>{w.german}</div>
                  <div className="small muted">{w.english}</div>
                </div>
                <span className={'chip ' + (a && a.conf <= 2 ? 'warn' : 'ok')}>{r ? r.label : ''}</span>
              </li>;
            })}
          </ul>
        </section>

        {kind === 'learn' ? <p className="tip-box">
          A short break now helps these settle before their first review.
        </p> : null}
      </main>
    </div>
  );
})
