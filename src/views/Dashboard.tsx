import React, { useMemo, useState, useEffect } from 'react';
import Nav from '../components/Nav';
import Icon from '../components/Icon';
import { SCIENCE_TIPS } from '../lib/constants';
import { parseDate } from '../lib/dates';
import { capitalize, formatDay, formatShort, plural, pluralWord, relativeDay } from '../lib/text';
import { REVIEW_SESSION_SMALL } from '../lib/use-study-core';
import { dayStats, reflectionWeek } from '../lib/stats';
import { CARD_MODES } from './SessionView';
import { effectiveMode } from '../components/PatternCard';
import { addDays, dateKey } from '../lib/dates';
import StreakCard from '../components/StreakCard';
import StreakDetails from './StreakDetails';
import { useHabit } from '../lib/habit-store';
import { missingItems } from '../lib/habit';
import { QUICK_SIZE } from '../lib/quick';
import { writeReminderSnapshot } from '../lib/reminder-snapshot';
import { computeReviewsDue } from '../lib/review';
import { restDaysOn } from '../lib/habit';
import { estimateMinutes } from '../lib/time-log';

// Home: today's plan. One recommended action at a time, in this order:
// continue an unfinished session > reviews that are due > new material >
// optional extras. Everything else on the page is secondary.
export default React.memo(function Dashboard({
  shell, core, course, actions, prefs, today, startDate, progress,
  totalLearned, nextBatch, batchLabel, dailyStreak, weekDays,
  exerciseStats, exerciseLoading, startExercise,
  focusCat, lektionStats, setFocusCat, examSets, startExam,
  cardMode, setCardMode, exerciseProgress
}: any) {
  var item = course.itemLabel, items = pluralWord(2, item);
  var plan = core.plan, ov = core.overview, act = core.todayActivity;
  var saved = core.saved, savedPractice = core.savedPractice;
  var est = core.estimate;
  var chunk = core.learnChunk;
  var due = ov.dueCount;
  var future = plan.state === 'future';
  var finished = nextBatch === null;
  var [showMeanings, setShowMeanings] = useState(false);
  // Respond needs a real two-turn exchange. Count them honestly, for this
  // lesson and for the whole course, instead of quietly falling back.
  var replyInChunk = useMemo(function() {
    return course.isPattern ? chunk.filter(function(wi) { return effectiveMode(course.getWord(wi), 'respond') === 'respond'; }).length : 0;
  }, [chunk, course.isPattern]);
  var replyPool = useMemo(function() {
    if (!course.isPattern) return [];
    var met = [], rest = [];
    for (var wi = 0; wi < course.words.length; wi++) {
      if (effectiveMode(course.getWord(wi), 'respond') !== 'respond') continue;
      var p = progress[course.keyFor(wi)];
      (p && p.learned ? met : rest).push(wi);
    }
    return met.concat(rest);   // the ones already met come first
  }, [course.isPattern, course.words, progress]);
  var replyCount = Math.min(10, replyPool.length);
  function startReplies() { actions.custom(replyPool.slice(0, replyCount), { title: 'Reply practice' }); }
  // True when Respond is chosen, a new lesson would be next, and that lesson
  // has nothing to reply to while the course does.
  var replyFirst = course.isPattern && cardMode === 'respond' && !saved && due === 0 && !future && !finished &&
    chunk.length > 0 && core.newPlanned > 0 && replyInChunk === 0 && replyCount > 0;
  var perCard = est.minutes > 0 && (core.newPlanned + ov.dueCount) > 0 ? est.minutes / (core.newPlanned + Math.min(ov.dueCount, REVIEW_SESSION_SMALL * 2)) : 0;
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
      lead: 'You stopped at card ' + (saved.pos + 1) + ' of ' + saved.keys.length + '. ' + plural(left, 'card') + ' to go' +
        (perCard ? ', about ' + Math.max(1, Math.round(perCard * left)) + ' min' : '') + '.',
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
    hero = { eyebrow: 'Today', title: act.practisedToday > 0 ? 'Today\u2019s plan is done' : 'Nothing is due right now',
      lead: (act.practisedToday > 0 ? plural(act.practisedToday, item) + ' practised today. ' : '') +
        (ov.nextDue ? 'Next review: ' + relativeDay(parseDate(ov.nextDue), today) + ' (' + plural(ov.nextDueCount, item) + ').' : ''),
      primary: null,
      links: chunk.length ? [{ label: 'Learn ' + plural(chunk.length, 'more ' + item), run: actions.learn }] : [] };
  }

  // Paused lesson and reviews are waiting too: offer them without touching
  // the paused lesson (they run in the quick slot, as real reviews).
  if (saved && saved.kind !== 'review' && due > 0) {
    var dueNow = Math.min(due, REVIEW_SESSION_SMALL * 2);
    hero.lead += ' ' + plural(due, 'review') + (due === 1 ? ' is' : ' are') + ' also due.';
    hero.links = [{ label: 'Review ' + plural(dueNow, 'due ' + item) + ' first', run: function() { actions.quick(dueNow, true); } }].concat(hero.links);
  }
  // Respond is chosen: the main button must do what the choice says (review
  // 2026-12-31, finding 02). A lesson with no question to reply to cannot be
  // practised as Respond, so the main action becomes real exchanges from the
  // course, clearly as extra practice, with the lesson one press away.
  if (course.isPattern && cardMode === 'respond') {
    if (saved) {
      var replyLeft = saved.keys.slice(saved.pos).filter(function(k) {
        var wi = course.idxForKey(k); return wi !== undefined && effectiveMode(course.getWord(wi), 'respond') === 'respond'; }).length;
      var leftAll = saved.keys.length - saved.pos;
      hero.lead += replyLeft === 0 ? ' None of them has a question to reply to, so they are practised as Speak.'
        : replyLeft < leftAll ? ' ' + replyLeft + ' of them ' + (replyLeft === 1 ? 'has' : 'have') + ' a question to reply to; the others are practised as Speak.' : '';
    } else if (replyFirst) {
      var lessonRun = function() { setCardMode('speak'); actions.learn(); };
      hero = { eyebrow: 'Respond \u00B7 extra practice',
        title: 'Answer ' + plural(replyCount, 'question'),
        lead: 'Your next lesson (' + batchLabel(nextBatch) + ') has ' + plural(chunk.length, 'model sentence') +
          ' and no question to reply to. These exchanges come from the whole course. They count as practice and for your streak; they do not move your lesson.',
        primary: { label: 'Practise ' + plural(replyCount, 'reply', 'replies'), run: startReplies },
        links: [{ label: 'Switch to Speak and start the lesson', run: lessonRun }] };
    }
  }

  // ---- plan rows ---------------------------------------------------------
  var reviewRow = ov.state === 'none' ? { done: false, text: 'Reviews', sub: 'Reviews appear the day after you learn your first ' + items + '.' }
    : ov.state === 'due' ? { done: false, text: plural(due, 'review') + ' due', sub: ov.reviewedToday ? plural(ov.reviewedToday, item) + ' already reviewed today' : '' }
    : ov.state === 'done_today' ? { done: true, text: 'Reviews done', sub: plural(ov.reviewedToday, item) + ' reviewed today' }
    : { done: true, text: 'No reviews due today', sub: ov.nextDue ? 'Next: ' + relativeDay(parseDate(ov.nextDue), today) + ' (' + plural(ov.nextDueCount, item) + ')' : '' };
  var newRow = future ? { done: false, text: 'New ' + items, sub: 'Starts ' + formatShort(plan.startsOn) }
    : plan.restToday ? { done: true, text: 'Rest day', sub: 'No new ' + items + ' planned' }
    : finished ? { done: true, text: 'New ' + items, sub: 'All introduced' }
    : core.newPlanned > 0 ? { done: false, text: plural(core.newPlanned, 'new ' + item), sub: act.newToday ? plural(act.newToday, 'new ' + item) + ' already practised today' : '' }
    : { done: true, text: 'New ' + items + ' done', sub: plural(act.newToday, 'new ' + item) + ' practised today' };

  var statusLine = plan.state === 'behind'
    ? 'You are ' + plural(plan.behindBy, plan.unit === 'group' ? 'part' : item) + ' behind the plan you set. No need to catch up in one go.'
    : plan.state === 'ahead' ? 'You are ' + plural(plan.aheadBy, plan.unit === 'group' ? 'part' : item) + ' ahead of your plan.'
    : plan.state === 'on_track' ? 'You are on plan.' : '';

  // ---- streak (all of Voca) and daily goal (this course) -----------------
  var habitData = useHabit({ id: course.id, progress: progress, exerciseProgress: exerciseProgress });
  var hb = habitData.habit;
  var [details, setDetails] = useState(false);
  var unit: 'word' | 'sentence' = course.isPattern ? 'sentence' : 'word';
  var missing = missingItems(hb.need, unit);
  var quickSize = !hb.secured && hb.pts > 0 ? Math.min(QUICK_SIZE[unit], Math.max(1, missing)) : QUICK_SIZE[unit];
  var quickPick = useMemo(function() { return core.quickPool(quickSize); }, [core.quickPool, progress, quickSize, saved && saved.pos]);
  var quick = {
    ready: quickPick.keys.length, size: quickSize,
    minutes: Math.max(1, estimateMinutes(core.timeLog, { learn: 0, review: quickPick.keys.length }).minutes),
    start: function() { actions.quick(quickSize); },
    resume: core.savedQuick ? { left: core.savedQuick.keys.length - core.savedQuick.pos, run: function() { actions.resume('quick'); } } : null,
  };
  // Daily goal = this course's plan for today, counted in its own items.
  var goalDone = ov.reviewedToday + act.newToday;
  var goalTotal = future ? 0 : goalDone + due + core.newPlanned;

  // A note for the daily reminder, kept on this device (lib/reminder-snapshot).
  useEffect(function() {
    var dueMap = {};
    for (var i = 0; i <= 7; i++) {
      var d = addDays(today, i);
      dueMap[dateKey(d)] = computeReviewsDue(progress, d, course.idxForKey).length;
    }
    // Each entry is "waiting on that day if nothing is reviewed before".
    var flat = {}; flat[dateKey(today)] = dueMap[dateKey(today)];
    for (var j = 1; j <= 7; j++) { var k = dateKey(addDays(today, j)); flat[k] = Math.max(0, dueMap[k] - dueMap[dateKey(addDays(today, j - 1))]); }
    writeReminderSnapshot({
      day: hb.today, secured: hb.secured, streak: hb.streak, nextLeft: hb.nextMilestone.left, nextName: hb.nextMilestone.name,
      restDays: restDaysOn(habitData.ledger, hb.today), vacations: habitData.ledger.vacations.map(function(v) { return { from: v.from, to: v.to }; }),
      paused: saved ? saved.keys.length - saved.pos : 0, due: flat, item: unit,
    });
  }, [hb.today, hb.secured, hb.streak, habitData.ledger, saved && saved.pos, due]);

  if (details) return <StreakDetails data={habitData} onClose={function() { setDetails(false); }} />;

  return (
    <div className="app">
      <Nav active="dashboard" onNavigate={shell.onNavigate} onHome={shell.onHome}
        syncEmail={shell.syncEmail} syncStatus={shell.syncStatus} syncMsg={shell.syncMsg} />
      <main className="content w-800">
        <p className="eyebrow">{course.title}</p>
        <h1>{"Today's plan"}</h1>
        <p className="muted">{formatDay(today)}</p>

        <StreakCard data={habitData} unit={unit} noun={item} quick={quick} effects={prefs.effects}
          paused={saved ? { left: saved.keys.length - saved.pos } : null}
          onDetails={function() { setDetails(true); }} />

        {course.isPattern && setCardMode ? <section className="mode-strip" aria-label="Practice mode">
          <div className="row between wrap">
            <span className="small" style={{fontWeight:600}}>Practise by</span>
            <div className="seg-toggle" role="group" aria-label="Practice mode">
              {CARD_MODES.map(function(m) {
                return <button type="button" key={m.id} className={cardMode === m.id ? 'active' : ''} aria-pressed={cardMode === m.id}
                  onClick={function() { setCardMode(m.id); setShowMeanings(false); }}>{m.label}</button>;
              })}
            </div>
          </div>
          <p className="small muted" style={{marginTop:'6px'}}>
            {CARD_MODES.filter(function(m) { return m.id === cardMode; }).map(function(m) { return m.desc; })[0]}
            {cardMode === 'respond' && chunk.length && !finished ? ' ' + (replyInChunk
              ? replyInChunk + ' of the ' + chunk.length + ' in the next lesson ' + (replyInChunk === 1 ? 'has' : 'have') + ' a question to reply to; the others are practised as Speak.'
              : 'None of the ' + chunk.length + ' in the next lesson has a question to reply to, so they are practised as Speak.') : ''}
          </p>
          {cardMode === 'respond' && replyPool.length && !replyFirst ? <button type="button" className="linkish"
            onClick={startReplies}>
            {'Practise ' + plural(replyCount, 'real exchange') + ' (' + replyPool.length + ' in this course)'}</button> : null}
        </section> : null}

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

        {core.staleSession ? <div className="notice warn" role="status">
          <Icon name="alert" />
          <div>Your paused lesson could not be reopened because the course content has changed since. The answers you had already given are saved. You can start the lesson again below.
            <div><button type="button" className="linkish" onClick={core.dismissStale}>OK</button></div>
          </div>
        </div> : null}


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
            {estText && !future ? <span className="chip plain" title={est.measured ? 'Based on your own recent pace on this device.' : 'A rough estimate until the app has seen a few of your sessions.'}><Icon name="clock" />{estText}</span> : null}
          </div>
          <p className="small muted" style={{margin:'4px 0 0'}}>
            {goalTotal > 0 ? 'Daily goal in ' + course.title + ': ' + goalDone + ' of ' + plural(goalTotal, item) + ' done.' +
                (hb.secured && goalDone < goalTotal ? ' Your streak is already secured: the rest is up to you.' : '')
              : future ? 'Your plan in this course has not started yet.' : 'Nothing is planned in this course today.'}
          </p>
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

        {!finished && chunk.length && !saved ? <section className="card" aria-label="Next lesson">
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
                      {name + ' (' + st.done + ' of ' + plural(st.total, 'part') + (st.next === null ? ', done' : '') + ')'}
                    </option>;
                  })}
                </select>) : null}
          </div>
          {focusCat !== null && lektionStats && lektionStats[focusCat] ? <p className="small muted">
            {'You chose to focus on this ' + course.groupLabel + ': ' + lektionStats[focusCat].done + ' of ' + plural(lektionStats[focusCat].total, 'part') + ' done.'}
          </p> : null}
          {course.isPattern && cardMode !== 'speak'
            ? <p className="small muted">{plural(chunk.length, item) + '. They stay hidden here so that you can try them by ear first.'}</p>
            : <details className="more" onToggle={function(e) { if (!(e.target as HTMLDetailsElement).open) setShowMeanings(false); }}>
              <summary>{course.isPattern ? 'See the ' + plural(chunk.length, 'situation') + ' you will be asked about' : 'Preview the ' + plural(chunk.length, item) + ' (meanings hidden)'}</summary>
              <div className="more-body">
                <ul className="word-preview">
                  {chunk.map(function(wi) {
                    var wd = course.getWord(wi);
                    // Speak: the situation is the prompt, the German is the answer and stays out.
                    return course.isPattern ? <li key={wi}><span className="m" style={{gridColumn:'1 / -1'}}>{(wd.meta && wd.meta.cue) || wd.english}</span></li>
                      : <li key={wi}>
                        <span className={'tag ' + wd.typeClass} style={{justifySelf:'start'}}>{wd.type}</span>
                        <span className="w" lang={course.lang}>{wd.german}</span>
                        <span className="m">{showMeanings ? wd.english : ''}</span>
                      </li>;
                  })}
                </ul>
                {!course.isPattern ? <button type="button" className="linkish" aria-pressed={showMeanings} onClick={function() { setShowMeanings(!showMeanings); }}>
                  {showMeanings ? 'Hide the meanings' : 'Show the meanings'}</button> : null}
              </div>
            </details>}
        </section> : null}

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
