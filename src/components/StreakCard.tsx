import React from 'react';
import Icon from './Icon';
import { plural } from '../lib/text';
import { parseDate, dateKey, addDays } from '../lib/dates';
import { formatShort } from '../lib/text';
import { missingItems, statusOf, welcomeBack, MAX_FREEZES } from '../lib/habit';
import { markSeen, HabitData } from '../lib/habit-store';

// How one day looks, everywhere a day is drawn (week strip, month calendar).
// Colour is never the only signal: every state has its own sign and words.
export function dayLook(status: string, partial: boolean) {
  return status === 'done' || status === 'legacy' ? { cls: 'studied', icon: 'check', label: 'studied' }
    : status === 'protected' ? { cls: 'frozen', icon: 'snow', label: 'protected by a Freeze' }
    : status === 'rest' ? { cls: 'rest', icon: 'moon', label: 'rest day' }
    : status === 'vacation' ? { cls: 'away', icon: 'sun', label: 'break' }
    : status === 'missed' ? { cls: 'missed', icon: 'minus', label: 'streak ended here' }
    : partial ? { cls: 'partial', icon: 'dot', label: status === 'today' ? 'today, started' : 'some practice' }
    : status === 'today' ? { cls: '', icon: null, label: 'today, not yet' }
    : { cls: '', icon: null, label: '' };
}

var NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function WeekStrip({ data }: { data: HabitData }) {
  var h = data.habit, t = parseDate(h.today);
  var monday = addDays(t, -((t.getDay() + 6) % 7));
  return <div className="week-strip" role="list" aria-label="This week">
    {NAMES.map(function(name, i) {
      var k = dateKey(addDays(monday, i));
      var st = statusOf(h, data.ledger, k), info = h.days[k];
      var look = dayLook(st, !!(info && info.partial));
      var linked = look.cls === 'studied' && i > 0 && ['done', 'legacy'].indexOf(statusOf(h, data.ledger, dateKey(addDays(monday, i - 1)))) !== -1;
      return <div className={'week-day' + (k === h.today ? ' is-today' : '') + (linked ? ' linked' : '')} role="listitem" key={k}
        aria-label={name + (look.label ? ': ' + look.label : '')} style={{ '--i': i } as any}>
        <span aria-hidden="true">{name.slice(0, 2)}</span>
        <div className={'week-dot ' + look.cls + (k === h.today ? ' today' : '')} aria-hidden="true">
          {look.icon ? <Icon name={look.icon} /> : null}
        </div>
      </div>;
    })}
  </div>;
}

// The streak block near the top of Today (ST-04): the number, the Freezes,
// the week, and the ONE thing still missing today. It never competes with
// the page's main button: its own action is a quieter, shorter way in.
export default function StreakCard({ data, unit, noun, quick, paused, onDetails, effects }: {
  data: HabitData; unit: 'word' | 'sentence'; noun: string; onDetails: () => void; effects?: boolean;
  quick: { ready: number; size: number; minutes: number; start: () => void; resume: null | { left: number; run: () => void } };
  paused: null | { left: number };
}) {
  var h = data.habit, miss = missingItems(h.need, unit);
  var vac = h.vacationToday;
  var back = welcomeBack(h, data.ledger.seen.ack);
  function ack() { markSeen({ ack: h.today }); }
  var line = vac ? 'On a break until ' + formatShort(parseDate(vac.to)) + '. Nothing is expected, and your streak waits for you.'
    : h.secured ? 'Streak secured for today.'
    : h.pts > 0 ? plural(miss, 'more ' + noun) + ' today'
    : h.restToday ? 'Rest day: nothing is needed today.'
    : plural(miss, noun) + ' to keep your streak';
  var sub = h.secured ? plural(h.nextMilestone.left, 'study day') + ' to ' + h.nextMilestone.name + ' (' + h.nextMilestone.days + ' days).'
    : h.restToday && !vac && h.pts === 0 ? plural(miss, noun) + ' today would still add a day.' : '';

  return <section className={'streak-card' + (h.streak > 0 ? ' on' : '') + (h.secured ? ' done' : '') + (effects === false ? ' calm' : '')} aria-label="Streak">
    <div className="streak-head">
      <span className="streak-flame" aria-hidden="true"><Icon name="flame" /></span>
      <div className="streak-text">
        <div className="streak-title">
          {h.streak > 0 ? <><span className="streak-num">{h.streak}</span>{'-day streak'}</>
            : h.totalDays > 0 ? 'Start a new streak today' : 'Start your streak today'}
        </div>
        <div className="streak-msg" role="status">{line}{sub ? <span className="streak-sub">{' ' + sub}</span> : null}</div>
      </div>
      <span className="chip freeze" title={'Freezes protect your streak on a day you miss. You hold ' + h.freezes + ' of ' + MAX_FREEZES + '.'}>
        <Icon name="snow" />{h.freezes + (h.freezes === 1 ? ' Freeze' : ' Freezes')}
      </span>
    </div>

    {back && !vac ? <div className="streak-back" role="status">
      {back.kind === 'protected'
        ? <p>{'Welcome back. ' + plural(back.used, 'Freeze') + ' kept your ' + back.streak + '-day streak while you were away. ' +
            (back.left ? plural(back.left, 'Freeze') + ' left.' : 'None left for now: the next one comes with study days.')}</p>
        : <p>{'Welcome back. Your ' + back.length + '-day streak ended on ' + formatShort(parseDate(back.date)) + '. Everything you learned is still here: ' +
            plural(back.total, 'study day') + ' in all, and your record is ' + plural(back.longest, 'day') + '.'}</p>}
      <div className="row wrap">
        {back.kind === 'ended' && quick.ready > 0 ? <button type="button" className="btn btn-secondary" onClick={function() { ack(); quick.start(); }}>Restart with 3 minutes</button> : null}
        <button type="button" className="linkish" onClick={ack}>OK</button>
      </div>
    </div> : null}

    <WeekStrip data={data} />

    <div className="streak-actions">
      {vac ? null
        : quick.resume ? <button type="button" className="btn btn-secondary" onClick={quick.resume.run}>
            {'Continue quick practice \u00B7 ' + plural(quick.resume.left, 'card') + ' left'}</button>
        : h.secured ? (quick.ready > 0 ? <button type="button" className="linkish" onClick={quick.start}>Quick practice</button> : null)
        : paused && paused.left <= 8 ? <span className="small muted">{'Your paused lesson has ' + plural(paused.left, 'card') + ' left: resuming it is the shortest way.'}</span>
        : quick.ready > 0 ? <>
            <button type="button" className="btn btn-secondary" onClick={quick.start}>
              <Icon name="bolt" />{'Quick practice \u00B7 about ' + quick.minutes + ' min'}</button>
            {quick.ready < miss ? <span className="small muted">{'Only ' + plural(quick.ready, noun) + (quick.ready === 1 ? ' is' : ' are') +
              ' ready for a quick round. Your lesson covers the rest.'}</span> : null}
          </>
        : <span className="small muted">Your lesson below counts toward it.</span>}
      <button type="button" className="linkish streak-more" onClick={onDetails}>Streak details<Icon name="forward" /></button>
    </div>
  </section>;
}
