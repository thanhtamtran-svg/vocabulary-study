import React, { useMemo, useState } from 'react';
import Nav from '../components/Nav';
import Icon from '../components/Icon';
import { MEMORY_STAGES } from '../lib/constants';
import { dateKey, parseDate, addDays } from '../lib/dates';
import { attentionList } from '../lib/review';
import { useHabit } from '../lib/habit-store';
import { recap } from '../lib/habit';
import StreakDetails from './StreakDetails';
import { dayStats, weekDays, weekSummary, stageCounts, uniqueKeys, gardenPlots, GROWTH_NAMES, REFLECTION_QUESTIONS, reflectionWeek, skillCounts } from '../lib/stats';
import { minutesByDay } from '../lib/time-log';
import { weekStart } from '../lib/plan';
import { formatMinutes, formatMonthDay, formatShort, plural, pluralWord } from '../lib/text';
import { STAGE_NAMES } from './BrowseView';

function Plant({ growth }: { growth: number }) {
  return <svg className="plant" viewBox="0 0 120 56" aria-hidden="true" focusable="false">
    <ellipse className="soil" cx="60" cy="50" rx="46" ry="5" />
    {growth === 1 ? <ellipse className="seed" cx="60" cy="46" rx="5" ry="3.5" /> : null}
    {growth >= 2 ? <path className="stem" d={growth === 2 ? 'M60 48V34' : 'M60 48V16'} /> : null}
    {growth === 2 ? <><path className="leaf" d="M60 38c-8-1-11-6-11-9 7 0 11 4 11 9z" /><path className="leaf" d="M60 36c7-1 10-5 10-8-6 0-10 3-10 8z" /></> : null}
    {growth >= 3 ? <>
      <path className="leaf" d="M60 40c-12-1-17-8-17-13 10 0 17 6 17 13z" />
      <path className="leaf" d="M60 34c11-1 16-8 16-12-10 0-16 5-16 12z" />
      <path className="leaf" d="M60 26c-9-1-13-6-13-10 8 0 13 4 13 10z" />
    </> : null}
    {growth >= 4 ? <><circle className="bloom" cx="60" cy="12" r="7" /><circle className="trunk" cx="60" cy="12" r="2.5" /></> : null}
  </svg>;
}

export default React.memo(function ProgressView({ shell, core, course, actions, prefs, setPrefs, progress, exerciseProgress, today, dailyStreak, openBrowse }: any) {
  var item = course.itemLabel, items = pluralWord(2, item);
  var extras = core.extras;
  var u = useMemo(function() { return uniqueKeys(course.words.length, course.keyFor); }, [course.words]);
  var stages = useMemo(function() { return stageCounts(progress, u.keys); }, [progress, u]);
  var total = u.keys.length;
  var practised = total - stages[0];
  var by = useMemo(function() { return dayStats(progress, course.idxForKey); }, [progress]);
  var week = weekSummary(by, today);
  var days = weekDays(today);
  var mins = minutesByDay(core.timeLog, days.map(dateKey));
  var weekMinutes = mins.reduce(function(a, b) { return a + b; }, 0);
  var maxDay = Math.max.apply(null, days.map(function(d) { var s = by[dateKey(d)]; return s ? s.newItems + s.reviews + s.practice : 0; }).concat([1]));
  var attention = useMemo(function() { return attentionList(progress, exerciseProgress, course.idxForKey); }, [progress, exerciseProgress]);
  var lessonsDone = useMemo(function() {
    return course.batches.filter(function(b) { return b.every(function(wi) { var p = progress[course.keyFor(wi)]; return p && p.learned; }); }).length;
  }, [progress, course.batches]);
  var plots = useMemo(function() {
    return prefs.garden ? gardenPlots(progress, course.cats, function(wi) { return course.words[wi][2]; }, course.words.length, course.keyFor) : [];
  }, [prefs.garden, progress]);
  var ov = core.overview;
  var groupName = course.groupLabel === 'Lektion' ? 'Lektion' : course.groupLabel.toLowerCase();
  var skills = useMemo(function() { return course.isPattern ? skillCounts(progress, u.keys) : null; }, [progress, u]);

  var habitData = useHabit({ id: course.id, progress: progress, exerciseProgress: exerciseProgress });
  var hb = habitData.habit;
  var [streakOpen, setStreakOpen] = useState(false);

  // ---- weekly reflection -------------------------------------------------
  var invited = prefs.reflection ? reflectionWeek(extras, by, today) : null;
  var thisWeekKey = dateKey(weekStart(today));
  var reflWeek = invited || thisWeekKey;
  var existing = (extras.reflections || []).filter(function(r) { return r.week === reflWeek; })[0];
  var [answers, setAnswers] = useState<string[]>(existing ? existing.answers.slice() : ['', '', '']);
  var [savedMsg, setSavedMsg] = useState('');
  var reflSummary = weekSummary(by, parseDate(reflWeek));
  // Weekly recap (ST-13): the same definitions as the month and year recaps.
  var weekEnd = dateKey(addDays(parseDate(reflWeek), 6));
  var wk = recap(hb, habitData.history, habitData.minutes, reflWeek, weekEnd);            // all of Voca
  var wkCourse = recap(hb, habitData.history, {}, reflWeek, weekEnd, course.id);          // this course
  var wkSkills = Object.keys(wk.skills).filter(function(k) { return k !== 'unknown' && wk.skills[k] > 0; });
  function saveReflection(action?: string) {
    core.updateExtras(function(x) {
      var rest = (x.reflections || []).filter(function(r) { return r.week !== reflWeek; });
      return Object.assign({}, x, { reflections: rest.concat([{ week: reflWeek, answers: answers.map(function(a) { return a.trim().slice(0, 600); }), action: action || '', savedAt: Date.now() }]).slice(-52) });
    });
    setSavedMsg('Saved on this device.');
  }
  var past = (extras.reflections || []).filter(function(r) { return r.week !== reflWeek && !r.draft; }).slice().reverse();

  var segs = [1, 2, 3, 4, 5, 0];

  if (streakOpen) return <StreakDetails data={habitData} onClose={function() { setStreakOpen(false); }} />;

  return (
    <div className="app">
      <Nav active="progress" onNavigate={shell.onNavigate} onHome={shell.onHome}
        syncEmail={shell.syncEmail} syncStatus={shell.syncStatus} syncMsg={shell.syncMsg} />
      <main className="content w-960">
        <p className="eyebrow">{course.title}</p>
        <h1>Your progress</h1>

        <div className="stat-grid four">
          <div className="stat"><div className="num">{practised}</div><div className="label">Practised</div><div className="sub">{'of ' + total + ' ' + items}</div></div>
          <div className="stat"><div className="num">{stages[5]}</div><div className="label">Mastered</div><div className="sub">{total ? Math.round(stages[5] / total * 100) + '% of the course' : ''}</div></div>
          <div className="stat"><div className="num">{ov.dueCount}</div><div className="label">Due today</div><div className="sub">{ov.reviewedToday ? ov.reviewedToday + ' reviewed today' : 'for review'}</div></div>
          <button type="button" className="stat stat-btn" onClick={function() { setStreakOpen(true); }} aria-label={hb.streak + '-day streak, all Voca courses. Open streak details.'}>
            <div className="num">{hb.streak}</div><div className="label">{'Day streak'}</div><div className="sub">all Voca courses · details</div></button>
        </div>
        <details className="more">
          <summary>What these numbers mean</summary>
          <div className="more-body">
            <p><strong>Practised</strong>{' means you have rated the ' + item + ' at least once in a lesson or review. It does not mean you know it yet.'}</p>
            <p><strong>Mastered</strong>{' means you recalled it at "Easy" after at least six successful recalls (two correct exercise answers count as one).'}</p>
            <p><strong>Due today</strong>{' are ' + items + ' whose review date has arrived.'}</p>
            <p>{'Each ' + item + ' counts once, even if the course lists it in two places.'}</p>
          </div>
        </details>

        <div className="btn-group">
          {ov.dueCount > 0 ? <button type="button" className="btn btn-primary" onClick={function() { actions.review(); }}>{'Review ' + plural(Math.min(ov.dueCount, 20), item)}</button> : null}
          {attention.length > 0 ? <button type="button" className={'btn ' + (ov.dueCount > 0 ? 'btn-secondary' : 'btn-primary')}
            onClick={function() { actions.custom(attention.slice(0, 20).map(function(a) { return a.idx; }), { title: 'Difficult ' + items }); }}>
            {'Practise ' + plural(Math.min(attention.length, 20), 'difficult ' + item)}</button> : null}
        </div>

        <h2>Memory stages</h2>
        <section className="card" aria-label="Memory stages">
          <p className="small muted">{'Each ' + item + ' moves up as you recall it. Higher stages are reviewed less often. Choose a stage to see its ' + items + '.'}</p>
          <div className="seg-bar" aria-hidden="true">
            {segs.map(function(s) {
              return stages[s] ? <span key={s} style={{width: (stages[s] / total * 100) + '%', background: 'var(--stage-' + s + ')'}} /> : null;
            })}
          </div>
          <ul className="stage-list">
            {segs.map(function(s) {
              var st = s === 0 ? null : MEMORY_STAGES[s - 1];
              return <li key={s}>
                <button type="button" className="stage-btn" onClick={function() { openBrowse({ status: s }); }}
                  aria-label={STAGE_NAMES[s] + ': ' + plural(stages[s], item) + '. Show them.'}>
                  <span className="dot" style={{background: 'var(--stage-' + s + ')'}} />
                  <span>
                    <span style={{fontWeight:600}}>{STAGE_NAMES[s]}</span>
                    <span className="d" style={{display:'block'}}>{st ? 'Reviewed after ' + plural(st.interval, 'day') : 'Not practised yet'}</span>
                  </span>
                  <span className="n">{stages[s]}</span>
                  <Icon name="forward" />
                </button>
              </li>;
            })}
          </ul>
        </section>

        <h2>{capitalizeFirst(items) + ' that need your attention'}</h2>
        <section className="card" aria-label="Needs attention">
          {attention.length === 0 ? <p className="muted">
            {practised === 0 ? 'Nothing yet. This list fills in from your own answers once you start.'
              : 'Nothing stands out right now. This list is built from your answers: items you marked Again or Hard more than once, or missed in exercises.'}
          </p> : <>
            <ul className="attention-list">
              {attention.slice(0, 8).map(function(a) {
                var w = course.words[a.idx];
                return <li key={a.key}>
                  <div>
                    <div style={{fontWeight:600,overflowWrap:'anywhere'}} lang={course.lang}>{w[0]}</div>
                    <div className="small muted">{w[1]}</div>
                    <div className="small" style={{color:'var(--warning-text)'}}>{a.reasons.join(' · ')}</div>
                  </div>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={function() { actions.openCard(a.idx); }}>Open</button>
                </li>;
              })}
            </ul>
            {attention.length > 8 ? <button type="button" className="linkish" onClick={function() { openBrowse({ status: 'attention' }); }}>
              {'See all ' + attention.length}</button> : null}
          </>}
        </section>

        <h2>This week</h2>
        <section className="card" aria-label="This week">
          <p className="small muted">{'Monday to Sunday, ' + formatShort(days[0]) + ' \u2013 ' + formatShort(days[6]) + '. Answers per day.'}</p>
          <div className="bars" role="img" aria-label={'This week: ' + plural(week.newItems, 'new ' + item) + ', ' + plural(week.reviews, 'review') + ', ' + plural(week.practice, 'extra practice answer') + ' on ' + plural(week.daysStudied, 'day') + '.'}>
            {days.map(function(d) {
              var s = by[dateKey(d)] || { newItems: 0, reviews: 0, practice: 0 };
              var rev = s.reviews + s.practice, n = s.newItems + rev;
              return <div className="col" key={dateKey(d)}>
                <span className="v">{n || ''}</span>
                <div className="stackbar" style={{height: (n / maxDay * 100) + '%'}}>
                  <div className="bar new" style={{height: n ? (s.newItems / n * 100) + '%' : 0, borderRadius: rev ? 0 : undefined}} />
                  <div className="bar" style={{height: n ? (rev / n * 100) + '%' : 0}} />
                </div>
              </div>;
            })}
          </div>
          <div className="bars-x" aria-hidden="true">
            {days.map(function(d) {
              var rest = prefs.restDays.indexOf(d.getDay()) !== -1;
              return <span key={dateKey(d)} className={dateKey(d) === dateKey(today) ? 'today' : ''}>{['Su','Mo','Tu','We','Th','Fr','Sa'][d.getDay()] + (rest ? '*' : '')}</span>;
            })}
          </div>
          <div className="legend">
            <span><i style={{background:'var(--brand)'}} />{'New ' + items + ': ' + week.newItems}</span>
            <span><i style={{background:'var(--sage)'}} />{'Reviews and extra practice: ' + (week.reviews + week.practice)}</span>
            <span>* rest day</span>
          </div>
          <p className="small muted" style={{marginTop:'8px'}}>
            {plural(week.daysStudied, 'study day') + ' this week'}
            {weekMinutes > 0 ? ' · about ' + formatMinutes(weekMinutes) + ' of active time on this device' : ''}.
          </p>
        </section>

        <h2>The course</h2>
        <section className="card" aria-label="Course progress">
          <div className="row between"><span>{'Parts completed'}</span><strong>{lessonsDone + ' of ' + course.batches.length}</strong></div>
          <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={course.batches.length} aria-valuenow={lessonsDone} aria-label="Parts completed">
            <div className="progress-fill" style={{width: (course.batches.length ? lessonsDone / course.batches.length * 100 : 0) + '%'}} />
          </div>
          {core.finishDate && core.plan.state !== 'finished' ? <p className="small muted">
            {'At your current plan (about ' + plural(Math.round(core.itemsPerDay), 'new ' + item) + ' per study day) you would reach the last ' + item + ' around ' + formatMonthDay(core.finishDate) + '. This is a projection, not a deadline.'}
          </p> : null}
          <div className="row between wrap" style={{marginTop:'14px'}}>
            <h3 style={{margin:0}}>{'By ' + groupName}</h3>
            <div className="seg-toggle" role="group" aria-label={'Show each ' + groupName + ' as'}>
              <button type="button" className={!prefs.garden ? 'active' : ''} aria-pressed={!prefs.garden} onClick={function() { setPrefs({ garden: false }); }}>List</button>
              <button type="button" className={prefs.garden ? 'active' : ''} aria-pressed={!!prefs.garden} onClick={function() { setPrefs({ garden: true }); }}>Garden</button>
            </div>
          </div>
          {!prefs.garden ? gardenOrTopics(course, progress, u).map(function(c) {
            return <button type="button" key={c.cat} className="cat-row" style={{width:'100%',background:'none',border:'none',borderBottom:'1px solid var(--row-border)',textAlign:'left',minHeight:'52px',color:'inherit'}}
              onClick={function() { openBrowse({ cat: c.cat }); }} aria-label={c.name + ': ' + c.done + ' of ' + c.total + ' practised. Show them.'}>
              <span style={{overflowWrap:'anywhere'}}>{c.name}</span>
              <span className="small muted">{c.done + ' / ' + c.total}</span>
              <div className="progress-bar"><div className="progress-fill" style={{width: (c.done / c.total * 100) + '%', background:'var(--brand)'}} /></div>
            </button>;
          }) : <>
            <p className="small muted" style={{marginTop:'8px'}}>{'The same numbers as the list, drawn as one plant per ' + groupName + '. A plant grows only from what you actually remember, and it never wilts.'}</p>
            <div className="garden">
              {plots.map(function(p) {
                return <button type="button" className="plot" key={p.cat} onClick={function() { openBrowse({ cat: p.cat }); }}
                  aria-label={p.name + ': ' + GROWTH_NAMES[p.growth] + '. ' + p.practised + ' of ' + p.total + ' practised.'}>
                  <Plant growth={p.growth} />
                  <span className="t">{p.name}</span>
                  <span className="c">{GROWTH_NAMES[p.growth] + ' \u00B7 ' + p.practised + ' / ' + p.total}</span>
                </button>;
              })}
            </div>
          </>}
          {skills ? <p className="small muted" style={{marginTop:'12px'}}>
            {'How you practised (answers recorded since this was added): ' + ['speak', 'listen', 'respond'].map(function(k) { return capitalizeFirst(k) + ' ' + skills[k]; }).join(' \u00B7 ') +
              (skills.unknown ? ' \u00B7 earlier answers without a recorded skill: ' + skills.unknown : '') + '.'}
          </p> : null}
        </section>

        <h2>Weekly recap</h2>
        <section className="card" aria-label="Weekly recap">
          <p className="small muted">{'Week of ' + formatShort(parseDate(reflWeek)) + ' \u2013 ' + formatShort(addDays(parseDate(reflWeek), 6)) +
            (wk.ongoing ? ', so far' : '') + '. From your own answers.'}</p>
          <div className="stat-grid four recap">
            <div className="stat"><div className="num">{wk.studyDays}</div><div className="label">Study days</div><div className="sub">all Voca courses</div></div>
            <div className="stat"><div className="num">{wk.ms > 0 ? Math.max(1, Math.round(wk.ms / 60000)) : '\u2013'}</div><div className="label">Minutes</div><div className="sub">on this device</div></div>
            <div className="stat"><div className="num">{wkCourse.newItems}</div><div className="label">{'New ' + items}</div><div className="sub">{course.title}</div></div>
            <div className="stat"><div className="num">{wkCourse.mastered}</div><div className="label">Newly mastered</div><div className="sub">{course.title}</div></div>
          </div>
          <p className="small">{'In ' + course.title + ': ' + plural(wkCourse.reviews, 'due review') + ', ' + wkCourse.practice + ' extra practice' +
            (wkCourse.exercise ? ', ' + plural(wkCourse.exercise, 'exercise answer') : '') +
            (reflSummary.again ? ', ' + plural(reflSummary.again, 'answer') + ' marked Again' : '') + '.'}</p>
          {wkSkills.length ? <p className="small muted">{'Sentences by skill: ' + wkSkills.map(function(k) { return capitalizeFirst(k) + ' ' + wk.skills[k]; }).join(' \u00B7 ')}</p> : null}
          {wk.recovered > 0 ? <p className="tip-box">{plural(wk.recovered, 'item') + ' you had rated Again ' + (wk.recovered === 1 ? 'was' : 'were') + ' recalled at a later review this week.'}</p>
            : wk.mastered > 0 ? <p className="tip-box">{plural(wk.mastered, 'item') + ' reached Mastered this week.'}</p> : null}
          <button type="button" className="linkish" onClick={function() { setStreakOpen(true); }}>Month and year recaps</button>
        </section>

        {prefs.reflection ? <>
          <h2>Weekly reflection</h2>
          <section className="card" aria-label="Weekly reflection">
            <p className="small muted">Three optional questions about the week above.</p>
            {REFLECTION_QUESTIONS.map(function(q, i) {
              return <div key={i}>
                <label className="field" htmlFor={'refl-' + i}>{q}</label>
                <textarea id={'refl-' + i} value={answers[i] || ''} maxLength={600}
                  onChange={function(e) { var a = answers.slice(); a[i] = e.target.value; setAnswers(a); setSavedMsg(''); }} />
              </div>;
            })}
            <p className="small muted" style={{marginTop:'6px'}}>Your answers stay on this device and in your backup file. They are optional and are not sent anywhere.</p>
            <div className="btn-group">
              <button type="button" className="btn btn-primary" onClick={function() { saveReflection(existing && existing.action); }}>Save reflection</button>
            </div>
            {savedMsg ? <p className="notice ok" role="status">{savedMsg}</p> : null}
            <p className="small" style={{fontWeight:600,marginTop:'8px'}}>Turn it into one step for next week:</p>
            <div className="btn-group">
              {attention.length ? <button type="button" className="btn btn-secondary btn-sm" onClick={function() {
                saveReflection('difficult');
                actions.custom(attention.slice(0, 20).map(function(a) { return a.idx; }), { title: 'Difficult ' + items });
              }}>{'Practise my difficult ' + items}</button> : null}
              <button type="button" className="btn btn-secondary btn-sm" onClick={function() { saveReflection('pace'); shell.onNavigate('settings'); }}>Adjust my pace</button>
            </div>
            {past.length ? <details className="more">
              <summary>{'Earlier reflections (' + past.length + ')'}</summary>
              <div className="more-body">
                {past.map(function(r) {
                  return <div key={r.week} style={{marginBottom:'12px'}}>
                    <p style={{fontWeight:600}}>{'Week of ' + formatShort(parseDate(r.week))}</p>
                    {REFLECTION_QUESTIONS.map(function(q, i) {
                      return r.answers[i] ? <p className="small" key={i}><span className="muted">{q + ' '}</span>{r.answers[i]}</p> : null;
                    })}
                  </div>;
                })}
              </div>
            </details> : null}
          </section>
        </> : null}
      </main>
    </div>
  );
})

function capitalizeFirst(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }

// Practised count per topic over distinct items (same definition as the header).
function gardenOrTopics(course, progress, u) {
  var rows = course.cats.map(function(name, ci) { return { cat: ci, name: name, total: 0, done: 0 }; });
  u.keys.forEach(function(k, i) {
    var r = rows[course.words[u.firstIdx[i]][2]];
    if (!r) return;
    r.total++;
    if (progress[k] && progress[k].learned) r.done++;
  });
  return rows.filter(function(r) { return r.total > 0; });
}
