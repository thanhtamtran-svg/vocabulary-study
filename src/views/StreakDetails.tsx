import React, { useState, useEffect, useRef } from 'react';
import Icon from '../components/Icon';
import { dayLook } from '../components/StreakCard';
import { plural, formatDay, formatShort, formatMinutes } from '../lib/text';
import { parseDate, dateKey, addDays } from '../lib/dates';
import { HabitData } from '../lib/habit-store';
import { statusOf, recap, MILESTONES, MAX_FREEZES, FREEZE_EVERY, THRESHOLD, POINTS, HABIT_COURSES, LANG_NAMES, habitCourse, vacationOn } from '../lib/habit';

var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
var LEGEND: [string, boolean, string][] = [
  ['done', false, 'Study day (the streak grows)'], ['today', true, 'Some practice, below the streak line'],
  ['protected', false, 'Protected by a Freeze'], ['rest', false, 'Rest day you planned'],
  ['vacation', false, 'Break (vacation mode)'], ['missed', false, 'A streak ended here'],
];
var SKILL_NAMES = { listen: 'Listen', speak: 'Speak', respond: 'Respond', unknown: 'Not recorded' };

function minutesText(ms: number) { return ms > 0 ? formatMinutes(Math.max(1, Math.round(ms / 60000))) : 'not measured'; }
function ymd(y: number, m: number, d: number) { return dateKey(new Date(y, m, d)); }

// Streak details (ST-08, 09, 17, 18): opened from the streak block on Today
// or on Courses, closed with Back, which returns to that same screen.
export default function StreakDetails({ data, onClose }: { data: HabitData; onClose: () => void }) {
  var h = data.habit, l = data.ledger, hist = data.history;
  var t = parseDate(h.today);
  var [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });
  var [picked, setPicked] = useState(h.today);
  var [period, setPeriod] = useState<'month' | 'year'>('month');
  var top = useRef<HTMLHeadingElement>(null);
  useEffect(function() {
    if (top.current) top.current.focus();
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    window.addEventListener('keydown', onKey);
    return function() { window.removeEventListener('keydown', onKey); };
  }, []);

  function move(n: number) {
    var d = new Date(ym.y, ym.m + (period === 'year' ? n * 12 : n), 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  }
  var first = new Date(ym.y, ym.m, 1), daysIn = new Date(ym.y, ym.m + 1, 0).getDate();
  var lead = (first.getDay() + 6) % 7;
  var cells: (string | null)[] = [];
  for (var i = 0; i < lead; i++) cells.push(null);
  for (var d = 1; d <= daysIn; d++) cells.push(ymd(ym.y, ym.m, d));
  var isThisMonth = ym.y === t.getFullYear() && ym.m === t.getMonth();
  var canForward = period === 'year' ? ym.y < t.getFullYear() : (ym.y < t.getFullYear() || ym.m < t.getMonth() + 2);

  var from = period === 'year' ? ymd(ym.y, 0, 1) : ymd(ym.y, ym.m, 1);
  var to = period === 'year' ? ymd(ym.y, 11, 31) : ymd(ym.y, ym.m, daysIn);
  var r = recap(h, hist, data.minutes, from, to);
  var periodName = period === 'year' ? String(ym.y) : MONTHS[ym.m] + ' ' + ym.y;
  var future = from > h.today;

  // ---- the chosen day ------------------------------------------------------
  var st = statusOf(h, l, picked), agg = hist.days[picked], info = h.days[picked];
  var look = dayLook(st, !!(info && info.partial));
  var dayTitle = picked > h.today ? (vacationOn(l, picked) ? 'Planned break' : 'Not here yet')
    : st === 'legacy' ? 'Study day (counted by the earlier rule)'
    : st === 'done' ? (info && info.why === 'plan' ? 'Study day: the day\u2019s plan was finished'
        : info && info.why === 'earlier' ? 'Study day: counted by the earlier rule, on the day the update arrived'
        : info && info.why === 'kept' ? 'Study day: kept when a course was reset' : 'Study day') : st === 'protected' ? 'Protected by a Freeze' : st === 'rest' ? 'Rest day'
    : st === 'vacation' ? 'Break' : st === 'missed' ? 'No study: a streak ended here'
    : st === 'today' ? (info && info.partial ? 'Today: started, not yet secured' : 'Today: not yet') 
    : info && info.partial ? 'Some practice, below the streak line'
    : picked < h.cutover ? 'No record for this day' : 'No study';
  var newThatDay = hist.news.filter(function(m) { return m.date === picked; }).length;
  var plans = Object.keys(l.planDone[picked] || {});

  var earned = {};
  h.badges.forEach(function(b) { earned[b.days] = b; });
  var freezeLog = h.log.filter(function(e) { return e.kind === 'freeze-used' || e.kind === 'freeze-earned'; }).slice(-8).reverse();
  var skillKeys = Object.keys(r.skills).filter(function(k) { return r.skills[k] > 0; });

  return (
    <div className="app streak-details" role="dialog" aria-modal="true" aria-labelledby="streak-h">
      <div className="nav">
        <div className="nav-inner">
          <button type="button" onClick={onClose}><Icon name="back" /><span>Back</span></button>
        </div>
      </div>
      <main className="content w-800">
        <p className="eyebrow">Voca</p>
        <h1 id="streak-h" tabIndex={-1} ref={top}>Your streak</h1>
        <p className="muted">One streak for all your courses. A study day counts once, whichever course you study in.</p>

        <div className="stat-grid four">
          <div className="stat"><div className="num">{h.streak}</div><div className="label">Current streak</div>
            <div className="sub">{h.streak ? 'study days' + (h.secured ? ', today included' : '') : 'starts with your next study day'}</div></div>
          <div className="stat"><div className="num">{h.longest}</div><div className="label">Longest streak</div><div className="sub">your record</div></div>
          <div className="stat"><div className="num">{h.totalDays}</div><div className="label">Study days</div><div className="sub">in all, never reset</div></div>
          <div className="stat"><div className="num">{h.freezes}<span className="of">{'/' + MAX_FREEZES}</span></div><div className="label">Freezes</div>
            <div className="sub">{h.nextFreezeIn === null ? 'full' : 'next in ' + plural(h.nextFreezeIn, 'study day')}</div></div>
        </div>

        <section className="card" aria-label="Next milestone">
          <div className="row between wrap">
            <strong>{'Next: ' + h.nextMilestone.name + ' \u00B7 ' + h.nextMilestone.days + ' days'}</strong>
            <span className="small muted">{h.streak + ' of ' + h.nextMilestone.days + ', ' + plural(h.nextMilestone.left, 'study day') + ' to go'}</span>
          </div>
          <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={h.nextMilestone.days} aria-valuenow={h.streak}
            aria-label={'Progress to ' + h.nextMilestone.name}>
            <div className="progress-fill" style={{width: Math.round(h.streak / h.nextMilestone.days * 100) + '%'}} />
          </div>
          {h.carried > 0 ? <p className="small muted" style={{marginTop:'8px'}}>
            {'Your streak of ' + plural(h.carried, 'day') + ' from before ' + formatShort(parseDate(h.cutover)) +
              ' was carried over as it was. Days since then are counted by the rule below.'}</p> : null}
        </section>

        <h2>Calendar and recap</h2>
        <section className="card" aria-label="Calendar">
          <div className="row between wrap" style={{gap:'8px'}}>
            <div className="seg-toggle" role="group" aria-label="Period">
              <button type="button" className={period === 'month' ? 'active' : ''} aria-pressed={period === 'month'} onClick={function() { setPeriod('month'); }}>Month</button>
              <button type="button" className={period === 'year' ? 'active' : ''} aria-pressed={period === 'year'} onClick={function() { setPeriod('year'); }}>Year</button>
            </div>
            <div className="row cal-nav">
              <button type="button" className="icon-btn" aria-label={'Previous ' + period} onClick={function() { move(-1); }}><Icon name="back" /></button>
              <strong aria-live="polite">{periodName}</strong>
              <button type="button" className="icon-btn" aria-label={'Next ' + period} disabled={!canForward} onClick={function() { move(1); }}><Icon name="forward" /></button>
            </div>
          </div>

          {period === 'month' ? <>
            <div className="cal-grid" role="grid" aria-label={periodName}>
              {WEEKDAYS.map(function(w) { return <div className="cal-wd" role="columnheader" key={w}>{w}</div>; })}
              {cells.map(function(k, i) {
                if (!k) return <div key={'e' + i} />;
                var s = statusOf(h, l, k), di = h.days[k], lk = dayLook(s, !!(di && di.partial));
                var n = parseInt(k.slice(8), 10);
                return <button type="button" role="gridcell" key={k} className={'cal-day ' + lk.cls + (k === h.today ? ' today' : '') + (k === picked ? ' picked' : '')}
                  aria-pressed={k === picked} aria-label={formatDay(parseDate(k)) + (lk.label ? ': ' + lk.label : '')}
                  onClick={function() { setPicked(k); }}>
                  <span className="n">{n}</span>
                  <span className="g" aria-hidden="true">{lk.icon ? <Icon name={lk.icon} /> : null}</span>
                </button>;
              })}
            </div>
            <ul className="cal-legend" aria-label="What the signs mean">
              {LEGEND.map(function(x) {
                var lk = dayLook(x[0], x[1]);
                return <li key={x[2]}><span className={'cal-key ' + lk.cls} aria-hidden="true"><Icon name={lk.icon} /></span>{x[2]}</li>;
              })}
            </ul>

            <div className="cal-detail" aria-live="polite">
              <div className="row between wrap">
                <strong>{formatDay(parseDate(picked))}</strong>
                <span className={'chip ' + (look.cls === 'studied' ? 'ok' : '')}>{dayTitle}</span>
              </div>
              {agg ? <>
                <p className="small" style={{margin:'8px 0 4px'}}>
                  {'Active time: ' + minutesText(data.minutes[picked] || 0) + ' \u00B7 ' + plural(newThatDay, 'new item') +
                    (info ? ' \u00B7 ' + info.pts + ' of ' + THRESHOLD + ' streak points' : '')}
                </p>
                <ul className="plain-list">
                  {Object.keys(agg.courses).map(function(id) {
                    var c = agg.courses[id], hc = habitCourse(id);
                    return <li key={id}><strong>{hc.name}</strong>{': ' + plural(c.items, hc.unit) +
                      ' (' + [c.learn ? c.learn + ' new' : '', c.review ? plural(c.review, 'due review') : '', c.practice ? c.practice + ' extra practice' : '',
                        c.exercise ? plural(c.exercise, 'exercise answer') : ''].filter(Boolean).join(', ') + ')' +
                      (plans.indexOf(id) !== -1 ? '. Day plan finished.' : '')}</li>;
                  })}
                </ul>
                {Object.keys(agg.skills).length ? <p className="small muted">{'Skills: ' + Object.keys(agg.skills).map(function(s) {
                  return (SKILL_NAMES[s] || s) + ' ' + agg.skills[s]; }).join(' \u00B7 ')}</p> : null}
              </> : <p className="small muted" style={{marginTop:'8px'}}>
                {st === 'legacy' ? 'The earlier version only kept the fact that you studied on this day.'
                  : picked > h.today ? 'Nothing to show yet.' : 'No answers were recorded on this day.'}</p>}
            </div>
          </> : null}

          <h3 style={{marginTop:'16px'}}>{periodName + (r.ongoing && !future ? ' so far' : '')}</h3>
          {future ? <p className="small muted">This period has not started.</p> : <>
            <div className="stat-grid four recap">
              <div className="stat"><div className="num">{r.studyDays}</div><div className="label">Study days</div></div>
              <div className="stat"><div className="num">{r.longestRun}</div><div className="label">Longest streak in it</div></div>
              <div className="stat"><div className="num">{r.ms > 0 ? Math.max(1, Math.round(r.ms / 60000)) : '\u2013'}</div><div className="label">Minutes of practice</div></div>
              <div className="stat"><div className="num">{r.mastered}</div><div className="label">Newly mastered</div></div>
            </div>
            <p className="small">
              {plural(r.newItems, 'new item') + ' met \u00B7 ' + plural(r.reviews, 'due review') + ' \u00B7 ' + r.practice + ' extra practice' +
                (r.exercise ? ' \u00B7 ' + plural(r.exercise, 'exercise answer') : '')}
            </p>
            {skillKeys.length ? <p className="small muted">{'Sentences by skill: ' + skillKeys.map(function(s) { return (SKILL_NAMES[s] || s) + ' ' + r.skills[s]; }).join(' \u00B7 ')}</p> : null}
            {r.recovered > 0 ? <p className="tip-box" style={{marginTop:'8px'}}>
              {plural(r.recovered, 'item') + ' you had rated Again ' + (r.recovered === 1 ? 'was' : 'were') + ' recalled at a later review in this period.'}</p> : null}
            {r.badges.length ? <p className="small">{'Badges earned: ' + r.badges.map(function(b) { return b.name; }).join(', ') + '.'}</p> : null}
            {r.ms === 0 && r.studyDays > 0 ? <p className="tiny muted">Practice time is measured on this device only, and only for recent sessions.</p> : null}
          </>}
        </section>

        <h2>Badges</h2>
        <section className="card" aria-label="Badges">
          <ul className="badge-grid">
            {MILESTONES.map(function(m) {
              var b = earned[m[0]];
              return <li key={m[0]} className={b ? 'got' : ''}>
                <span className="badge-coin" aria-hidden="true">{b ? <Icon name="award" /> : <Icon name="lock" />}</span>
                <span className="badge-name">{m[1]}</span>
                <span className="small muted">{m[0] + (m[0] === 1 ? ' day' : ' days') + (b ? (b.on ? ' \u00B7 ' + formatShort(parseDate(b.on)) : ' \u00B7 earned') : ' \u00B7 ' + plural(Math.max(0, m[0] - h.streak), 'day') + ' to go')}</span>
              </li>;
            })}
          </ul>
          <p className="small muted">A badge is earned once and stays, whatever happens to the streak afterwards.</p>
        </section>

        <h2>By language</h2>
        <section className="card" aria-label="By language">
          <ul className="plain-list">
            {(['de', 'en'] as const).map(function(g) {
              return <li key={g}><strong>{LANG_NAMES[g]}</strong>{' (' + HABIT_COURSES.filter(function(c) { return c.lang === g; }).map(function(c) { return c.name; }).join(', ') + '): ' +
                plural(h.lang[g].current, 'study day') + ' in the current streak, ' + h.lang[g].total + ' in all.'}</li>;
            })}
          </ul>
          <p className="small muted">A day counts for a language when that language alone reaches the line. Studying only one language is never held against you.</p>
        </section>

        <details className="more">
          <summary>How the streak works</summary>
          <div className="more-body">
            <p><strong>What keeps a day.</strong>{' Answer and rate ' + Math.ceil(THRESHOLD / POINTS.word) + ' words, or ' + Math.ceil(THRESHOLD / POINTS.sentence) +
              ' sentences, or a mix (a word counts ' + POINTS.word + ', a sentence ' + POINTS.sentence + ', and ' + THRESHOLD +
              ' keeps the day). Again, Hard, Good and Easy all count the same: the streak rewards showing up, not the score.'}</p>
            <p><strong>What does not count.</strong> Opening the app, listening, looking at answers, browsing or settings. The same item in the same skill counts once a day, however often you repeat it.</p>
            <p><strong>Short plans.</strong> If a course gives you less than that on a day and you finish all of it, the day is kept.</p>
            <p><strong>Two languages.</strong> Points add up across courses: 3 German words and 2 English phrases keep the Voca day, even though neither language reached its own line that day.</p>
            <p><strong>Freezes.</strong>{' You start with ' + 1 + '. Every ' + FREEZE_EVERY + ' study days adds one, up to ' + MAX_FREEZES + '. If a study day ends without enough practice, one Freeze is used and the streak stays. With none left, the streak ends; your record, badges, notes, review dates and progress are untouched.'}</p>
            <p><strong>Rest days and breaks.</strong> A planned rest day or a break never costs a Freeze. If you study anyway, it counts as a study day.</p>
            <p><strong>Days.</strong> A day is the date on your device when you answer. Answers after midnight belong to the new day.</p>
            <p><strong>Streak and daily goal are separate.</strong> The streak is about coming back. The daily goal on Today is that course's plan. You can keep the streak without finishing the plan.</p>
            <p className="muted">The streak is worked out from the learning history on this device. If you sync a course, its history comes along; vacation dates, rest-day changes and finished day plans are in your backup file.</p>
          </div>
        </details>

        {freezeLog.length ? <details className="more">
          <summary>{'Freeze history (' + freezeLog.length + ')'}</summary>
          <div className="more-body"><ul className="plain-list">
            {freezeLog.map(function(e, i) {
              return <li key={i}>{formatShort(parseDate(e.date)) + ': ' + (e.kind === 'freeze-used' ? 'a Freeze protected your streak' : 'you earned a Freeze') + ' (' + e.value + ' held after).'}</li>;
            })}
          </ul></div>
        </details> : null}
        {h.past.length ? <details className="more">
          <summary>{'Earlier streaks (' + h.past.length + ')'}</summary>
          <div className="more-body"><ul className="plain-list">
            {h.past.slice(-8).reverse().map(function(p, i) {
              return <li key={i}>{plural(p.length, 'day') + ', ' + formatShort(parseDate(p.start)) + ' to ' + formatShort(parseDate(p.end))}</li>;
            })}
          </ul></div>
        </details> : null}

        <button type="button" className="btn btn-secondary" style={{marginTop:'14px',width:'100%'}} onClick={onClose}><Icon name="back" />Back</button>
      </main>
    </div>
  );
}
