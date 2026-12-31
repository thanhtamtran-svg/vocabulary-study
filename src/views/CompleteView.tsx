import React, { useEffect, useMemo, useRef } from 'react';
import Icon from '../components/Icon';
import { RATINGS } from '../components/ConfidenceButtons';
import { plural, pluralWord } from '../lib/text';
import { dueSummary, dueSummaryText } from '../lib/review';
import { REVIEW_SESSION_SMALL } from '../lib/use-study-core';
import { useHabit, markSeen } from '../lib/habit-store';
import { freshNews, missingItems } from '../lib/habit';
import { sessionInsight } from '../lib/insight';

function formatActive(ms: number) {
  var sec = Math.round(ms / 1000);
  if (sec < 60) return sec + ' sec';
  var m = Math.floor(sec / 60), s = sec % 60;
  return m + ' min' + (s >= 10 && m < 10 ? ' ' + s + ' sec' : '');
}

// End of a rated session. Every number here is read from the session that
// just finished; there are no scores or praise that the data does not back.
export default React.memo(function CompleteView({ core, course, actions, prefs, progress, today, batchLabel, exerciseProgress, cardMode, setCardMode }: any) {
  var s = core.session, sum = core.summary;
  var item = course.itemLabel;
  var kind = s.kind;
  var answers = {};
  s.answers.forEach(function(a) { answers[a.key] = a; });
  var difficultIdx = sum.difficult.map(function(k) { return course.idxForKey(k); }).filter(function(i) { return i !== undefined; });
  var ov = core.overview;
  var moreDue = ov.dueCount;
  var canLearn = core.learnChunk.length > 0 && core.newPlanned > 0;
  var quick = kind === 'quick';
  // What each answer was saved as. In Quick Practice this differs per card.
  var schedKeys = s.answers.filter(function(a) { return a.type ? a.type !== 'practice' : (kind === 'learn' || kind === 'review'); }).map(function(a) { return a.key; });
  var scheduled = kind === 'learn' || kind === 'review' || (quick && schedKeys.length > 0);
  var extraCount = s.answers.length - schedKeys.length;

  // ---- streak news (ST-10): one combined message, told once ---------------
  var habitData = useHabit({ id: course.id, progress: progress, exerciseProgress: exerciseProgress });
  var hb = habitData.habit;
  var unit: 'word' | 'sentence' = course.isPattern ? 'sentence' : 'word';
  // Frozen at the first render of this screen, so marking it "seen" below
  // does not make it vanish while the learner is still reading.
  var newsRef = useRef<any>(null);
  if (!newsRef.current) newsRef.current = freshNews(hb, habitData.ledger.seen);
  var news = hb.secured ? newsRef.current : { secured: false, badge: null, freeze: false, earned: 0 };
  useEffect(function() {
    var n = newsRef.current;
    if (!hb.secured || !(n.secured || n.badge || n.freeze)) return;
    var patch: any = { secured: hb.today, awards: n.earned, ack: hb.today };
    if (n.badge) { patch.badges = {}; patch.badges[n.badge.days] = hb.today; }
    markSeen(patch);
  }, [hb.secured]);
  var bigDay = news.badge && [30, 100, 365].indexOf(news.badge.days) !== -1;
  var hasNews = news.secured || news.badge || news.freeze;
  var missing = missingItems(hb.need, unit);
  // ---- one personal remark (ST-15) ----------------------------------------
  var insight = useMemo(function() {
    return prefs.insights && prefs.feedback ? sessionInsight({ session: s, progress: progress, history: habitData.history, today: hb.today,
      courseId: course.id, isPattern: course.isPattern, item: item, cardMode: cardMode }) : null;
  }, [s.id, s.answers.length]);

  var heading = kind === 'learn' ? plural(sum.total, 'new ' + item) + ' practised'
    : kind === 'review' ? plural(sum.total, item) + ' reviewed'
    : quick ? 'Quick practice: ' + plural(sum.rated, item)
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
  var due = scheduled ? dueSummary(progress, schedKeys, today) : null;
  var dueLine = due && due.groups.length ? 'Next review: ' + dueSummaryText(due, function(n) { return plural(n, item); }) + '.' : '';
  var retryLabel = difficultIdx.length === 1 ? 'Practise it again' : 'Practise these ' + difficultIdx.length + ' again';

  var next = moreDue > 0 ? { label: 'Review ' + plural(Math.min(moreDue, REVIEW_SESSION_SMALL * 2), 'more ' + item), run: function() { actions.review(); } }
    : canLearn ? { label: 'Learn ' + plural(core.newPlanned, 'new ' + item), run: actions.learn }
    : null;

  return (
    <div className="app">
      <main className="content w-680" style={{paddingTop:'max(28px, env(safe-area-inset-top, 28px))'}}>
        <p className="eyebrow">{kind === 'learn' ? (batchLabel(s.batchIdx) || 'Lesson') : kind === 'review' ? 'Review' : quick ? 'Quick practice' : 'Extra practice'}</p>
        <h1>{heading}</h1>
        {prefs.feedback && feedback ? <p className="lede">{feedback}</p> : null}

        {hasNews ? <div className={'habit-news' + (bigDay ? ' big' : '') + (prefs.effects ? '' : ' calm')} role="status">
          <span className="coin" aria-hidden="true"><Icon name={news.badge ? 'award' : 'flame'} /></span>
          <div>
            <h2>{news.badge ? news.badge.name + ' \u00B7 ' + plural(news.badge.days, 'day') : 'Streak secured for today'}</h2>
            <p>{(news.badge ? 'Your streak is now ' + plural(hb.streak, 'day') + '. ' : hb.streak > 1 ? 'That makes ' + hb.streak + ' study days in this streak. ' : 'Your streak has started. ') +
              (news.freeze ? 'You also earned a Freeze: you hold ' + hb.freezes + ' now. ' : '') +
              (bigDay ? 'You have studied on ' + hb.totalDays + ' days in all. ' : '') +
              (!news.badge ? plural(hb.nextMilestone.left, 'study day') + ' to ' + hb.nextMilestone.name + '.' : '')}</p>
          </div>
        </div> : !hb.secured && !hb.vacationToday ? <p className="habit-line"><Icon name="flame" />
          <span>{plural(missing, 'more ' + item) + ' today to keep your streak.'}</span></p>
          : hb.secured && quick ? <p className="habit-line"><Icon name="flame" /><span>Streak secured for today.</span></p> : null}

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
          {quick ? (schedKeys.length ? plural(schedKeys.length, 'due review') + '. ' : '') + (extraCount ? extraCount + ' extra practice (review dates unchanged). ' : '') + dueLine
            : scheduled ? dueLine : 'Extra practice is recorded, and it does not change your review dates.'}
        </p>
        {insight ? <p className="tip-box">{insight.text}
          {insight.action ? <>{' '}<button type="button" className="linkish" onClick={function() {
            if (insight.action.mode && setCardMode) setCardMode(insight.action.mode);
            actions.done();
          }}>{insight.action.label}</button></> : null}
        </p> : null}

        <div className="stack" style={{margin:'18px 0'}}>
          {next ? <button type="button" className="btn btn-primary btn-lg" onClick={next.run}>{quick ? 'Continue learning: ' + next.label.charAt(0).toLowerCase() + next.label.slice(1) : next.label}</button>
            : <button type="button" className="btn btn-primary btn-lg" onClick={actions.done}>{core.planFinished ? 'Done for today' : 'Done for now'}</button>}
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
