import React, { useMemo, useState } from 'react';
import Nav from '../components/Nav';
import Icon from '../components/Icon';
import { SCIENCE_TIPS } from '../lib/constants';
import { parseDate } from '../lib/dates';
import { capitalize, formatDay, formatShort, plural, pluralWord, relativeDay } from '../lib/text';
import { REVIEW_SESSION_SMALL } from '../lib/use-study-core';
import { dayStats, reflectionWeek } from '../lib/stats';
import { CARD_MODES } from './SessionView';

// Home: today's plan. One recommended action at a time, in this order:
// continue an unfinished session > reviews that are due > new material >
// optional extras. Everything else on the page is secondary.
export default React.memo(function Dashboard({
  shell, core, course, actions, prefs, today, startDate, progress,
  totalLearned, nextBatch, batchLabel, dailyStreak, weekDays,
  exerciseStats, exerciseLoading, startExercise,
  focusCat, lektionStats, setFocusCat, examSets, startExam,
  cardMode, setCardMode
}: any) {
  var item = course.itemLabel, items = pluralWord(2, item);
  var plan = core.plan, ov = core.overview, act = core.todayActivity;
  var saved = core.saved, savedPractice = core.savedPractice;
  var est = core.estimate;
  var chunk = core.learnChunk;
  var due = ov.dueCount;
  var future = plan.state === 'future';
  var finished = nextBatch === null;
  var [showAll, setShowAll] = useState(false);
  // Tips only (the list also holds quotes; those stay out of the plan screen).
  var tip = useMemo(function() {
    var tips = SCIENCE_TIPS.slice(0, 15);
    return tips[Math.floor(Math.random() * tips.length)];
  }, []);
  var reflectWeek = useMemo(function() {
    if (!prefs.reflection) return null;
    return reflectionWeek(core.extras, dayStats(progress, course.idxForKey), today);
  }, [prefs.reflection, core.extras, progress, today]);

  var estText = est.minutes > 0 ? 'About ' + est.minutes + ' min' : '';

  // ---- the one recommended action -------------------------------------
  var hero;
  if (saved) {
    var left = saved.keys.length - saved.pos;
    hero = { eyebrow: 'Pick up where you left off',
      title: saved.kind === 'review' ? 'Continue your review' : 'Continue your lesson',
      lead: 'You stopped at card ' + (saved.pos + 1) + ' of ' + saved.keys.length + '. ' + plural(left, 'card') + ' to go.',
      primary: { label: 'Resume from card ' + (saved.pos + 1), run: function() { actions.resume('main'); } },
      links: [{ label: 'Start over', run: function() { actions.startOver('main'); } }] };
  } else if (due > 0) {
    var small = due > REVIEW_SESSION_SMALL * 2;
    hero = { eyebrow: 'Recommended now',
      title: 'Review ' + plural(due, item),
      lead: (ov.overdueCount > REVIEW_SESSION_SMALL
        ? 'Some have been waiting a while. There is no need to clear them all at once: start with a small group.'
        : 'These are ready to be recalled today. Reviewing first makes new ' + items + ' stick better.'),
      primary: small ? { label: 'Review ' + REVIEW_SESSION_SMALL * 2 + ' now', run: function() { actions.review(); } }
        : { label: 'Start review', run: function() { actions.review(); } },
      links: (due > REVIEW_SESSION_SMALL ? [{ label: 'Just ' + REVIEW_SESSION_SMALL + ' for now', run: function() { actions.review(REVIEW_SESSION_SMALL); } }] : [])
        .concat(chunk.length && !future ? [{ label: 'Learn new ' + items + ' instead', run: actions.learn }] : []) };
  } else if (future) {
    hero = { eyebrow: 'Your plan',
      title: 'Your plan starts ' + relativeDay(plan.startsOn, today),
      lead: formatDay(plan.startsOn) + '. Nothing is expected before then.',
      primary: chunk.length ? { label: 'Start early: learn ' + plural(chunk.length, item), run: actions.learn } : null,
      links: [{ label: 'Change the start date', run: function() { shell.onNavigate('settings'); } }] };
  } else if (chunk.length && core.newPlanned > 0) {
    hero = { eyebrow: plan.state === 'first' ? 'Welcome' : 'Recommended now',
      title: plan.state === 'first' ? 'Your first lesson is ready' : 'Learn ' + plural(core.newPlanned, 'new ' + item),
      lead: batchLabel(nextBatch) + '. ' + plural(chunk.length, item) + (estText ? ', ' + estText.toLowerCase() : '') + '.',
      primary: { label: plan.state === 'first' ? 'Start my first lesson' : 'Start learning', run: actions.learn }, links: [] };
  } else if (plan.restToday && act.practisedToday === 0) {
    hero = { eyebrow: 'Rest day', title: 'Nothing is planned today',
      lead: 'Rest days are part of the plan and never count against you.',
      primary: null,
      links: chunk.length ? [{ label: 'Learn ' + plural(chunk.length, item) + ' anyway', run: actions.learn }] : [] };
  } else if (finished) {
    hero = { eyebrow: 'Course', title: 'You have met every ' + item + ' in this course',
      lead: ov.nextDue ? 'Your next review is ' + relativeDay(parseDate(ov.nextDue), today) + '.' : 'Reviews will keep them fresh.',
      primary: null, links: [] };
  } else {
    hero = { eyebrow: 'Today', title: act.practisedToday > 0 ? 'You are done for today' : 'Nothing is due right now',
      lead: (act.practisedToday > 0 ? plural(act.practisedToday, item) + ' practised today. ' : '') +
        (ov.nextDue ? 'Next review: ' + relativeDay(parseDate(ov.nextDue), today) + ' (' + plural(ov.nextDueCount, item) + ').' : ''),
      primary: null,
      links: chunk.length ? [{ label: 'Learn ' + plural(chunk.length, 'more ' + item), run: actions.learn }] : [] };
  }

  // ---- plan rows ---------------------------------------------------------
  var reviewRow = ov.state === 'none' ? { done: false, text: 'Reviews', sub: 'Reviews appear the day after you learn your first ' + items + '.' }
    : ov.state === 'due' ? { done: false, text: plural(due, 'review') + ' due', sub: ov.reviewedToday ? plural(ov.reviewedToday, item) + ' already reviewed today' : '' }
    : ov.state === 'done_today' ? { done: true, text: 'Reviews done', sub: plural(ov.reviewedToday, item) + ' reviewed today' }
    : { done: true, text: 'No reviews due today', sub: ov.nextDue ? 'Next: ' + relativeDay(parseDate(ov.nextDue), today) + ' (' + plural(ov.nextDueCount, item) + ')' : '' };
  var newRow = future ? { done: false, text: 'New ' + items, sub: 'Starts ' + formatShort(plan.startsOn) }
    : plan.restToday ? { done: true, text: 'Rest day', sub: 'No new ' + items + ' planned' }
    : finished ? { done: true, text: 'New ' + items, sub: 'All introduced' }
    : core.newPlanned > 0 ? { done: false, text: plural(core.newPlanned, 'new ' + item), sub: act.newToday ? plural(act.newToday, item) + ' already learned today' : batchLabel(nextBatch) }
    : { done: true, text: 'New ' + items + ' done', sub: plural(act.newToday, 'new ' + item) + ' learned today' };

  var statusLine = plan.state === 'behind'
    ? 'You are ' + plural(plan.behindBy, plan.unit === 'group' ? 'lesson' : item) + ' behind the plan you set. No need to catch up in one go.'
    : plan.state === 'ahead' ? 'You are ' + plural(plan.aheadBy, plan.unit === 'group' ? 'lesson' : item) + ' ahead of your plan.'
    : plan.state === 'on_track' ? 'You are on plan.' : '';

  var streakMsg = dailyStreak.status === 'warning' && !dailyStreak.studiedToday ? 'Study today to keep your streak going.'
    : dailyStreak.status === 'danger' ? 'One more missed day ends this streak.'
    : dailyStreak.status === 'lost' ? 'A new streak starts with your next session.'
    : dailyStreak.status === 'rest' ? 'Rest day: your streak is safe.' : '';

  return (
    <div className="app">
      <Nav active="dashboard" onNavigate={shell.onNavigate} onHome={shell.onHome}
        syncEmail={shell.syncEmail} syncStatus={shell.syncStatus} syncMsg={shell.syncMsg} />
      <main className="content w-800">
        <p className="eyebrow">{course.title}</p>
        <h1>{"Today's plan"}</h1>
        <p className="muted">{formatDay(today)}</p>

        <section className={'today-hero' + (hero.primary ? '' : ' tone-done')} aria-label="Recommended next step">
          <p className="eyebrow">{hero.eyebrow}</p>
          <h2>{hero.title}</h2>
          <p className="lead">{hero.lead}</p>
          {hero.primary ? <button type="button" className="btn btn-primary btn-lg" onClick={hero.primary.run}>{hero.primary.label}</button> : null}
          {hero.links.length ? <div className="sub-actions">
            {hero.links.map(function(l, i) {
              return <button type="button" className="linkish" key={i} onClick={l.run}>{l.label}</button>;
            })}
          </div> : null}
        </section>

        {core.advice && !saved && !future ? <div className="notice info">
          <Icon name="clock" />
          <div>
            {core.advice.kind === 'reviews_only'
              ? 'Today\u2019s reviews alone are about as long as your usual session (' + core.advice.budget + ' min). New ' + items + ' can wait until tomorrow.'
              : 'Today\u2019s plan is longer than your usual session (' + core.advice.budget + ' min). A lighter day is fine.'}
            <div>
              <button type="button" className="linkish" onClick={function() { core.setTodayOverride(core.advice.kind === 'reviews_only' ? 0 : 4); }}>
                {core.advice.kind === 'reviews_only' ? 'Skip new ' + items + ' today' : 'Make today lighter'}</button>
            </div>
          </div>
        </div> : null}
        {core.pace.today && core.pace.today.date === core.todayKey ? <div className="notice">
          <Icon name="info" />
          <div>{'Today only: ' + (core.pace.today.perDay === 0 ? 'no new ' + items : plural(core.pace.today.perDay, 'new ' + item)) + '. Your plan is unchanged.'}
            <div><button type="button" className="linkish" onClick={function() { core.setTodayOverride(null); }}>Back to my usual plan</button></div>
          </div>
        </div> : null}

        <section className="card" aria-label="Today at a glance">
          <div className="row between wrap">
            <h2 style={{margin:0}}>Today at a glance</h2>
            {estText && !future ? <span className="chip plain"><Icon name="clock" />{estText}</span> : null}
          </div>
          {estText && !future ? <p className="tiny muted">{est.measured ? 'Time based on your own recent pace on this device.' : 'The time is a rough estimate until the app has seen a few of your sessions.'}</p> : null}
          <ul className="plan-list">
            {[reviewRow, newRow].map(function(r, i) {
              return <li key={i}>
                <span className={'plan-mark' + (r.done ? ' done' : '')}><Icon name={r.done ? 'check' : i === 0 ? 'repeat' : 'plus'} /></span>
                <div className="grow">
                  <div style={{fontWeight:600}}>{r.text}</div>
                  {r.sub ? <div className="small muted">{r.sub}</div> : null}
                </div>
              </li>;
            })}
          </ul>
          {statusLine && !future ? <p className="small muted" style={{marginTop:'8px'}}>{statusLine}
            {plan.state === 'behind' ? <>{' '}<button type="button" className="linkish" style={{minHeight:'32px',padding:'0 2px'}}
              onClick={function() { shell.onNavigate('settings'); }}>Adjust my pace</button></> : null}
          </p> : null}
        </section>

        {savedPractice ? <div className="notice">
          <Icon name="info" />
          <div>{'Extra practice paused at card ' + (savedPractice.pos + 1) + ' of ' + savedPractice.keys.length + '.'}
            <div className="row wrap">
              <button type="button" className="linkish" onClick={function() { actions.resume('practice'); }}>Resume</button>
              <button type="button" className="linkish" onClick={function() { core.discardSaved('practice'); }}>Discard</button>
            </div>
          </div>
        </div> : null}

        {!finished && chunk.length ? <section className="card" aria-label="Next lesson">
          <div className="focus-row">
            <div>
              <p className="eyebrow">Next lesson</p>
              <h3>{batchLabel(nextBatch)}</h3>
            </div>
            {course.labelByCat && lektionStats ? (focusCat !== null && lektionStats[focusCat]
              ? <button type="button" className="btn btn-secondary btn-sm" onClick={function() { setFocusCat(null); }}>Back to the normal order</button>
              : <select aria-label={'Jump to a ' + course.groupLabel} value=""
                  onChange={function(e) { var v = parseInt(e.target.value, 10); if (!isNaN(v)) setFocusCat(v); }}>
                  <option value="">{'Jump to a ' + course.groupLabel + '\u2026'}</option>
                  {course.cats.map(function(name, ci) {
                    var st = lektionStats[ci] || {total: 0, done: 0, next: null};
                    if (!st.total) return null;
                    return <option key={ci} value={ci} disabled={st.next === null}>
                      {name + ' (' + st.done + ' of ' + plural(st.total, 'lesson') + (st.next === null ? ', done' : '') + ')'}
                    </option>;
                  })}
                </select>) : null}
          </div>
          {focusCat !== null && lektionStats && lektionStats[focusCat] ? <p className="small muted">
            {'You chose to focus on this ' + course.groupLabel + ': ' + lektionStats[focusCat].done + ' of ' + plural(lektionStats[focusCat].total, 'lesson') + ' done.'}
          </p> : null}
          <ul className="word-preview">
            {(showAll ? chunk : chunk.slice(0, 4)).map(function(wi) {
              var wd = course.getWord(wi);
              return <li key={wi}>
                <span className={'tag ' + wd.typeClass} style={{justifySelf:'start'}}>{String(wd.type).slice(0, 4)}</span>
                <span className="w" lang={course.lang}>{wd.german}</span>
                <span className="m">{wd.english}</span>
              </li>;
            })}
          </ul>
          {chunk.length > 4 ? <button type="button" className="linkish" aria-expanded={showAll} onClick={function() { setShowAll(!showAll); }}>
            {showAll ? 'Show fewer' : 'Show all ' + chunk.length}</button> : null}
          {course.isPattern && setCardMode ? <div style={{marginTop:'10px'}}>
            <p className="small" style={{fontWeight:600,marginBottom:'6px'}}>How do you want to practise?</p>
            <div className="mode-picker" role="group" aria-label="Practice mode">
              {CARD_MODES.map(function(m) {
                return <button type="button" key={m.id} className="choice" aria-pressed={cardMode === m.id}
                  onClick={function() { setCardMode(m.id); }}>
                  <strong>{m.label}</strong><span>{m.desc}</span>
                </button>;
              })}
            </div>
          </div> : null}
        </section> : null}

        <section className="card" aria-label="Streak">
          <div className="row between wrap">
            <div className="row">
              <span className="plan-mark" style={dailyStreak.count > 0 ? {background:'var(--warning-bg)',color:'var(--warning-text)'} : undefined}><Icon name="flame" /></span>
              <div>
                <div style={{fontWeight:700,fontSize:'18px'}}>{plural(dailyStreak.count, 'day') + ' in a row'}</div>
                <div className="small muted">{course.streakScope + '. Rest days do not break it.'}</div>
              </div>
            </div>
          </div>
          {streakMsg ? <p className="small" style={{marginTop:'8px'}}>{streakMsg}</p> : null}
          <div className="week-strip" role="list" aria-label="This week">
            {weekDays.map(function(wd, i) {
              var state = wd.studied ? 'studied' : wd.isRest ? 'rest day' : wd.isToday ? 'today, not yet' : wd.beforeStart || !wd.isPast ? '' : 'no study';
              return <div className="week-day" role="listitem" key={i} aria-label={wd.name + (state ? ': ' + state : '')}>
                <span aria-hidden="true">{wd.name.slice(0, 2)}</span>
                <div className={'week-dot' + (wd.studied ? ' studied' : '') + (wd.isToday ? ' today' : '') + (wd.isRest && !wd.studied ? ' rest' : '')} aria-hidden="true">
                  {wd.studied ? <Icon name="check" /> : wd.isRest ? <Icon name="moon" /> : null}
                </div>
              </div>;
            })}
          </div>
        </section>

        {reflectWeek ? <div className="notice info">
          <Icon name="pencil" />
          <div>
            A two-minute look back at your week helps you plan the next one.
            <div className="row wrap">
              <button type="button" className="linkish" onClick={function() { shell.onNavigate('progress'); }}>Open the weekly reflection</button>
              <button type="button" className="linkish" onClick={function() {
                core.updateExtras(function(x) { return Object.assign({}, x, { reflectionSkipped: reflectWeek }); });
              }}>Not this week</button>
            </div>
          </div>
        </div> : null}

        <section className="card" aria-label="More practice">
          <h2 style={{marginTop:0}}>More practice <span className="chip plain">Optional</span></h2>
          <ul className="plan-list">
            {totalLearned >= 5 ? <li>
              <span className="plan-mark"><Icon name="target" /></span>
              <div className="grow">
                <div style={{fontWeight:600}}>Exercises</div>
                <div className="small muted">{[
                  exerciseStats.weak.length ? exerciseStats.weak.length + ' need work' : '',
                  exerciseStats.due.length ? exerciseStats.due.length + ' due' : '',
                  exerciseStats.neverPracticed.length ? exerciseStats.neverPracticed.length + ' not tried yet' : '',
                ].filter(Boolean).join(' · ') || 'All caught up'}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" disabled={exerciseLoading} onClick={startExercise}>
                {exerciseLoading ? 'Preparing\u2026' : 'Start'}</button>
            </li> : null}
            <li>
              <span className="plan-mark"><Icon name="filter" /></span>
              <div className="grow">
                <div style={{fontWeight:600}}>Custom practice</div>
                <div className="small muted">{'Pick your own ' + items + ' in Browse: difficult ones, favourites, one topic.'}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={function() { shell.onNavigate('browse'); }}>Choose</button>
            </li>
          </ul>
          {examSets && examSets.length ? <div style={{marginTop:'10px'}}>
            <h3>Goethe Sprechen exam practice</h3>
            <p className="small muted">A random card, as in the exam. It does not change your reviews.</p>
            {examSets.map(function(s) { return s.level; })
              .filter(function(lv, i, all) { return all.indexOf(lv) === i; })
              .map(function(level) {
                return <div key={level} className="exam-drill">
                  <div className="exam-drill-head"><strong>{level}</strong></div>
                  <div className="exam-drill-sets">
                    {[2, 3].map(function(teil) {
                      var pool = [];
                      examSets.forEach(function(s, si) { if (s.level === level && s.teil === teil) pool.push(si); });
                      if (!pool.length) return null;
                      return <button type="button" key={teil} className="btn btn-sm btn-secondary"
                        onClick={function() { startExam(pool[Math.floor(Math.random() * pool.length)]); }}
                      >{'Teil ' + teil + (teil === 2 ? ' · Ask and answer' : ' · Ask for something')}</button>;
                    })}
                  </div>
                </div>;
              })}
          </div> : null}
        </section>

        <p className="tip-box"><strong>Tip: </strong>{tip}</p>
      </main>
    </div>
  );
})
