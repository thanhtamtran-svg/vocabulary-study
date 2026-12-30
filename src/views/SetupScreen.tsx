import React, { useRef, useState } from 'react';
import { dateKey, parseDate } from '../lib/dates';
import { PACES } from '../lib/plan';
import { capitalize, formatDay, plural, pluralWord } from '../lib/text';
import { speakGerman, speakPattern, stopSpeaking } from '../lib/speech';
import { speakEnglish } from '../lib/english-speech';
import Flashcard from '../components/Flashcard';
import PatternCard from '../components/PatternCard';
import ConfidenceButtons from '../components/ConfidenceButtons';
import ImportDialog from '../components/ImportDialog';
import Icon from '../components/Icon';

var DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
var DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function RestDayPicker({ prefs, setPrefs }: any) {
  return <div className="day-toggle" role="group" aria-label="Rest days">
    {[1, 2, 3, 4, 5, 6, 0].map(function(d) {
      var on = prefs.restDays.indexOf(d) !== -1;
      return <button type="button" key={d} aria-pressed={on} aria-label={DAY_FULL[d] + (on ? ', rest day' : ', study day')}
        onClick={function() {
          var next = on ? prefs.restDays.filter(function(x) { return x !== d; }) : prefs.restDays.concat([d]);
          if (next.length >= 7) return; // at least one study day
          setPrefs({ restDays: next });
        }}>{DAY_NAMES[d]}</button>;
    })}
  </div>;
}

// Try a few cards before committing to anything. Nothing here is saved.
function TryIt({ course, onClose }: any) {
  var idxs = (course.batches[0] || []).slice(0, 3);
  var [pos, setPos] = useState(0);
  var [flipped, setFlipped] = useState(false);
  if (pos >= idxs.length) {
    return <section className="card card-accent" aria-live="polite">
      <h2 style={{marginTop:0}}>That is how a lesson works</h2>
      <p>You see a card, try to recall it, then say how it went. Your answer decides when it comes back. Nothing from this try-out was saved.</p>
      <button type="button" className="btn btn-secondary" style={{marginTop:'12px'}} onClick={onClose}>Close the try-out</button>
    </section>;
  }
  var w = Object.assign({ idx: idxs[pos] }, course.getWord(idxs[pos]));
  var isPattern = !!(w.meta && w.meta.pattern);
  function next() { stopSpeaking(); setFlipped(false); setPos(pos + 1); }
  return <section className="card" aria-label="Try-out">
    <div className="row between">
      <p className="eyebrow">{'Try-out · card ' + (pos + 1) + ' of ' + idxs.length}</p>
      <button type="button" className="linkish" onClick={function() { stopSpeaking(); onClose(); }}>Close</button>
    </div>
    <p className="small muted">Nothing here is saved.</p>
    {isPattern ? <PatternCard word={w} flipped={flipped} onFlip={function() { setFlipped(!flipped); }} mode="speak" turnKey={pos} />
      : <Flashcard word={w} flipped={flipped} onFlip={function() {
          if (!flipped) (course.lang === 'en' ? speakEnglish : speakGerman)(w.german);
          setFlipped(!flipped);
        }} mode="learn" lang={course.lang} showImages={false} />}
    {flipped ? <>
      <p className="rate-q">How well did you remember it?</p>
      <ConfidenceButtons onRate={next} />
    </> : null}
  </section>;
}

export default React.memo(function SetupScreen({ core, course, sync, shell, prefs, setPrefs, startDate, setStartDate, setStarted, today }: any) {
  var item = course.itemLabel, items = pluralWord(2, item);
  var [emailInput, setEmailInput] = useState('');
  var [trying, setTrying] = useState(false);
  var [pace, setPace] = useState('regular');
  var [when, setWhen] = useState('today');
  var [restoreOpen, setRestoreOpen] = useState(false);
  var fileRef = useRef<HTMLInputElement>(null);
  var total = core.counts.itemsTotal;
  var avgGroup = Math.round(total / Math.max(1, course.batches.length));
  var todayKey = dateKey(today);

  function start() {
    var d = when === 'today' ? today : startDate;
    if (d < today) d = today;
    setStartDate(d);
    core.setPace(pace, 'now');
    setStarted(true);
  }

  var paceOptions = [PACES.light, PACES.regular, PACES.intensive].map(function(p) {
    return { id: p.id, label: p.label, line: plural(p.perDay, 'new ' + item) + ' a day', time: p.time };
  });

  return (
    <div className="app">
      <header className="home-header">
        {shell.onHome ? <button type="button" onClick={shell.onHome}><Icon name="back" />Back to courses</button> : <span />}
        <span>{course.title}</span>
      </header>
      <main className="content w-680">
        <h1>{course.title}</h1>
        <p className="lede">{course.desc}</p>

        <section className="card" aria-label="What to expect">
          <h2 style={{marginTop:0}}>How it works</h2>
          <ul className="plan-list">
            <li><span className="plan-mark"><Icon name="plus" /></span>
              <div><div style={{fontWeight:600}}>{'A few new ' + items + ' each study day'}</div>
                <div className="small muted">{course.isPattern ? 'One everyday situation at a time. You say each one out loud.' : 'Each with its meaning, sound and an example.'}</div></div></li>
            <li><span className="plan-mark"><Icon name="repeat" /></span>
              <div><div style={{fontWeight:600}}>Short reviews, just before you would forget</div>
                <div className="small muted">After 1 day, then 3, 7, 14 and 30 days, depending on how well you recall each one.</div></div></li>
            <li><span className="plan-mark"><Icon name="chart" /></span>
              <div><div style={{fontWeight:600}}>{'You see each ' + item + ' grow from New to Mastered'}</div>
                <div className="small muted">{'This course has ' + total + ' ' + items + '.'}</div></div></li>
          </ul>
          {!trying ? <button type="button" className="btn btn-secondary" style={{marginTop:'12px'}} onClick={function() { setTrying(true); }}>
            {'Try 3 ' + (course.isPattern ? 'sentences' : items) + ' first'}</button> : null}
        </section>

        {trying ? <TryIt course={course} onClose={function() { setTrying(false); }} /> : null}

        <section className="card" aria-label="Your pace">
          <h2 style={{marginTop:0}}>Choose a pace</h2>
          <p className="small muted">You can change it at any time in Settings. The times are rough guides and include reviews.</p>
          <div className="choice-grid cols-3" role="radiogroup" aria-label="Pace" style={{marginTop:'10px'}}>
            {paceOptions.map(function(p) {
              return <button type="button" key={p.id} className="choice" role="radio" aria-checked={pace === p.id}
                onClick={function() { setPace(p.id); }}>
                <strong>{p.label}</strong><span>{p.line}</span><span>{p.time}</span>
              </button>;
            })}
          </div>
          <button type="button" className="choice" role="radio" aria-checked={pace === 'group'} style={{marginTop:'10px',width:'100%'}}
            onClick={function() { setPace('group'); }}>
            <strong>Lesson by lesson</strong>
            <span>{'One whole lesson a day, as the course groups them (about ' + avgGroup + ' ' + items + ').'}</span>
          </button>
        </section>

        <section className="card" aria-label="Start date and rest days">
          <h2 style={{marginTop:0}}>When do you want to start?</h2>
          <div className="choice-grid cols-2" role="radiogroup" aria-label="Start">
            <button type="button" className="choice" role="radio" aria-checked={when === 'today'} onClick={function() { setWhen('today'); }}>
              <strong>Today</strong><span>{formatDay(today)}</span>
            </button>
            <button type="button" className="choice" role="radio" aria-checked={when === 'later'} onClick={function() { setWhen('later'); }}>
              <strong>Another day</strong><span>Nothing counts as missed before it.</span>
            </button>
          </div>
          {when === 'later' ? <>
            <label className="field" htmlFor="start-date">First study day</label>
            <input id="start-date" type="date" min={todayKey} value={dateKey(startDate < today ? today : startDate)}
              onChange={function(e) {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) return;
                var d = parseDate(e.target.value);
                if (!isNaN(d.getTime()) && d >= today) setStartDate(d);
              }} />
          </> : null}
          <label className="field" id="rest-label">Rest days</label>
          <RestDayPicker prefs={prefs} setPrefs={setPrefs} />
          <p className="small muted" style={{marginTop:'6px'}}>Nothing is planned on rest days, and they never count as missed.</p>
        </section>

        <button type="button" className="btn btn-primary btn-lg" onClick={start}>
          {when === 'today' ? 'Start learning' : 'Save my plan'}
        </button>

        <section className="card" style={{marginTop:'20px'}} aria-label="Restore progress">
          <button type="button" className="linkish" aria-expanded={restoreOpen} onClick={function() { setRestoreOpen(!restoreOpen); }}>
            Already learning? Restore your progress</button>
          {restoreOpen ? <div>
            <label className="field" htmlFor="sync-email">From another device (sync by email)</label>
            <div className="row">
              <input id="sync-email" type="email" autoComplete="email" placeholder="you@example.com" value={emailInput}
                onChange={function(e) { setEmailInput(e.target.value); }}
                onKeyDown={function(e) { if (e.key === 'Enter' && emailInput.trim()) sync.connectSync(emailInput.trim()); }} />
              <button type="button" className="btn btn-secondary btn-auto"
                disabled={!emailInput.trim() || shell.syncStatus === 'syncing'}
                onClick={function() { sync.connectSync(emailInput.trim()); }}>
                {shell.syncStatus === 'syncing' ? 'Connecting\u2026' : 'Connect'}</button>
            </div>
            <p className="small muted" style={{marginTop:'6px'}}>Your progress for this course is stored online under this email so your devices can share it.</p>
            {shell.syncMsg ? <p className={'notice ' + (shell.syncStatus === 'error' ? 'error' : 'ok')} role="status">{shell.syncMsg}</p> : null}

            <label className="field">From a backup file</label>
            <button type="button" className="btn btn-secondary" onClick={function() { if (fileRef.current) fileRef.current.click(); }}>
              <Icon name="upload" />Choose a backup file</button>
            <input ref={fileRef} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden="true"
              onChange={function(e) { var f = e.target.files && e.target.files[0]; if (f) core.readImportFile(f); e.target.value = ''; }} />
            {core.importError ? <p className="notice error" role="alert">{core.importError}</p> : null}
          </div> : null}
        </section>
        <ImportDialog core={core} itemLabel={item} />
      </main>
    </div>
  );
})
