import React, { useEffect, useMemo, useState } from 'react';
import Nav from '../components/Nav';
import Icon from '../components/Icon';
import { Dialog } from '../components/ImportDialog';
import { MEMORY_STAGES } from '../lib/constants';
import { getMemoryStage } from '../lib/memory-stages';
import { attentionList } from '../lib/review';
import { capitalize, matchesSearch, plural, pluralWord } from '../lib/text';

var PAGE = 100;
export var STAGE_NAMES = ['Not started'].concat(MEMORY_STAGES.map(function(s) { return s.name; }));

// Browse: search and combine filters, keep notes and favourites, and build a
// custom practice session from any selection. Filters, selection, how many
// rows are shown and the scroll position live in the app (props.state), so
// opening a card and coming back lands in the same place.
export default React.memo(function BrowseView({ shell, core, course, actions, prefs, progress, exerciseProgress, today, state, setState }: any) {
  var item = course.itemLabel, items = pluralWord(2, item);
  var words = course.words;
  var f = state.filters || {};
  var extras = core.extras;
  var [noteFor, setNoteFor] = useState<number | null>(null);
  var [noteText, setNoteText] = useState('');
  var [practice, setPractice] = useState<number[] | null>(null);
  var [practiceCount, setPracticeCount] = useState(20);
  var [shuffle, setShuffle] = useState(true);

  function patch(p) { setState(Object.assign({}, state, p)); }
  function setFilter(name, value) {
    var nf = Object.assign({}, f); if (value === '' || value === undefined || value === false) delete nf[name]; else nf[name] = value;
    patch({ filters: nf, shown: PAGE });
  }

  useEffect(function() {
    if (state.scroll) window.scrollTo(0, state.scroll);
  }, []);

  var dueSet = useMemo(function() {
    var s = {}; core.overview.due.forEach(function(d) { s[d.idx] = 1; }); return s;
  }, [core.overview]);
  var attention = useMemo(function() {
    var s = {}; attentionList(progress, exerciseProgress, course.idxForKey).forEach(function(a) { s[a.key] = a.reasons; }); return s;
  }, [progress, exerciseProgress]);

  var typeCounts = useMemo(function() {
    var c = {}; words.forEach(function(w) { c[w[3]] = (c[w[3]] || 0) + 1; }); return c;
  }, [words]);

  var filtered = useMemo(function() {
    var out = [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i], key = course.keyFor(i);
      if (f.type !== undefined && w[3] !== f.type) continue;
      if (f.cat !== undefined && w[2] !== f.cat) continue;
      if (f.fav && !extras.favorites[key]) continue;
      if (f.noted && !extras.notes[key]) continue;
      if (f.status !== undefined) {
        var st = getMemoryStage(progress[key]);
        if (f.status === 'due') { if (!dueSet[i]) continue; }
        else if (f.status === 'attention') { if (!attention[key]) continue; }
        else if (f.status === 'practised') { if (st === 0) continue; }
        else if (st !== f.status) continue;
      }
      if (state.q) {
        var note = extras.notes[key] ? extras.notes[key].text : '';
        if (!matchesSearch(w[0], state.q) && !matchesSearch(w[1], state.q) && !(note && matchesSearch(note, state.q))) continue;
      }
      out.push(i);
    }
    return out;
  }, [words, f, state.q, progress, extras.favorites, extras.notes, dueSet, attention]);

  var shown = filtered.slice(0, state.shown || PAGE);
  var selected = state.selected || {};
  var selectedIdx = Object.keys(selected).map(Number).filter(function(i) { return i < words.length; });
  var filtersOn = Object.keys(f).length > 0 || !!state.q;

  function toggleFav(i) {
    var key = course.keyFor(i);
    core.updateExtras(function(x) {
      var fav = Object.assign({}, x.favorites);
      if (fav[key]) delete fav[key]; else fav[key] = 1;
      return Object.assign({}, x, { favorites: fav });
    });
  }
  function saveNote() {
    var key = course.keyFor(noteFor);
    var text = noteText.trim().slice(0, 500);
    core.updateExtras(function(x) {
      var notes = Object.assign({}, x.notes);
      if (text) notes[key] = { text: text, at: Date.now() }; else delete notes[key];
      return Object.assign({}, x, { notes: notes });
    });
    setNoteFor(null);
  }
  function describeFilter() {
    var parts = [];
    if (state.q) parts.push('"' + state.q + '"');
    if (f.cat !== undefined) parts.push(course.cats[f.cat]);
    if (f.type !== undefined) parts.push(course.types[f.type]);
    if (f.status !== undefined) parts.push(typeof f.status === 'number' ? STAGE_NAMES[f.status] : f.status === 'due' ? 'due today' : f.status === 'attention' ? 'needs attention' : 'practised');
    if (f.fav) parts.push('favourites');
    if (f.noted) parts.push('with notes');
    return parts.join(', ');
  }
  function startPractice() {
    var list = practice.slice();
    if (shuffle) for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = list[i]; list[i] = list[j]; list[j] = t; }
    list = list.slice(0, practiceCount);
    setPractice(null);
    patch({ scroll: window.scrollY });
    actions.custom(list, { title: 'Custom practice', filter: describeFilter() || 'selection' });
  }

  return (
    <div className="app">
      <Nav active="browse" onNavigate={shell.onNavigate} onHome={shell.onHome}
        syncEmail={shell.syncEmail} syncStatus={shell.syncStatus} syncMsg={shell.syncMsg} />
      <main className="content w-900">
        <h1>{'Browse ' + items}</h1>

        <div className="browse-tools">
          <label className="sr-only" htmlFor="browse-q">{'Search ' + items}</label>
          <input id="browse-q" type="search" value={state.q}
            placeholder={course.lang === 'en' ? 'Search phrases, meanings or your notes' : 'Search German, English or your notes'}
            onChange={function(e) { patch({ q: e.target.value, shown: PAGE }); }} />
          <div className="filter-row">
            <select aria-label="Topic" value={f.cat === undefined ? '' : f.cat}
              onChange={function(e) { setFilter('cat', e.target.value === '' ? '' : parseInt(e.target.value, 10)); }}>
              <option value="">All topics</option>
              {course.cats.map(function(c, ci) { return <option key={ci} value={ci}>{c}</option>; })}
            </select>
            <select aria-label="Type" value={f.type === undefined ? '' : f.type}
              onChange={function(e) { setFilter('type', e.target.value === '' ? '' : parseInt(e.target.value, 10)); }}>
              <option value="">All types</option>
              {course.types.map(function(t, ti) { return typeCounts[ti] ? <option key={ti} value={ti}>{t}</option> : null; })}
            </select>
            <select aria-label="Status" value={f.status === undefined ? '' : String(f.status)}
              onChange={function(e) { var v = e.target.value; setFilter('status', v === '' ? '' : /^\d$/.test(v) ? parseInt(v, 10) : v); }}>
              <option value="">Any status</option>
              <option value="due">Due for review today</option>
              <option value="attention">Needs attention</option>
              <option value="practised">Practised (any stage)</option>
              {STAGE_NAMES.map(function(n, si) { return <option key={si} value={si}>{n}</option>; })}
            </select>
          </div>
          <div className="filter-row">
            <button type="button" className="filter-chip" aria-pressed={!!f.fav} onClick={function() { setFilter('fav', !f.fav); }}>
              <Icon name="star" />Favourites</button>
            <button type="button" className="filter-chip" aria-pressed={!!f.noted} onClick={function() { setFilter('noted', !f.noted); }}>
              <Icon name="note" />With notes</button>
            {filtersOn ? <button type="button" className="linkish" onClick={function() { patch({ q: '', filters: {}, shown: PAGE }); }}>Clear filters</button> : null}
          </div>
        </div>

        <div className="row between wrap" style={{margin:'6px 0 10px'}}>
          <p className="small muted" role="status">
            {filtered.length === words.length ? plural(words.length, item)
              : plural(filtered.length, 'result') + ' of ' + words.length}
            {filtered.length > shown.length ? ' · showing the first ' + shown.length : ''}
          </p>
          {filtered.length > 0 ? <button type="button" className="btn btn-secondary btn-sm"
            onClick={function() { setPractice(filtered); setPracticeCount(Math.min(20, filtered.length)); }}>
            {filtersOn ? 'Practise these results' : 'Custom practice'}</button> : null}
        </div>

        {filtered.length === 0 ? <div className="card empty-state">
          <Icon name="search" />
          <p>{'No ' + items + ' match these filters.'}</p>
          <button type="button" className="linkish" onClick={function() { patch({ q: '', filters: {}, shown: PAGE }); }}>Clear filters</button>
        </div> : <ul className="browse-list">
          {shown.map(function(i) {
            var w = words[i], key = course.keyFor(i);
            var st = getMemoryStage(progress[key]);
            var fav = !!extras.favorites[key], note = extras.notes[key];
            var sel = !!selected[i];
            return <li className={'browse-row' + (sel ? ' sel' : '')} key={i}>
              <button type="button" className="check" role="checkbox" aria-checked={sel} aria-label={'Select ' + w[0]}
                onClick={function() {
                  var ns = Object.assign({}, selected); if (sel) delete ns[i]; else ns[i] = 1;
                  patch({ selected: ns });
                }}><i>{sel ? <Icon name="check" /> : null}</i></button>
              <button type="button" className="browse-main" onClick={function() { patch({ scroll: window.scrollY }); actions.openCard(i); }}>
                <span className="browse-word"><span lang={course.lang}>{w[0]}</span>
                  <span className={'tag ' + course.typeTags[w[3]]}>{course.types[w[3]]}</span></span>
                <span className="browse-meaning">{w[1]}</span>
                <span className="browse-sub">
                  <span className="stage-pip" style={{['--pip' as any]: 'var(--stage-' + st + ')'}}>{STAGE_NAMES[st]}</span>
                  {dueSet[i] ? <span className="chip warn">Due</span> : null}
                  {attention[key] ? <span className="chip warn">{attention[key][0]}</span> : null}
                  {note ? <span className="muted">{'Note: ' + note.text.slice(0, 60) + (note.text.length > 60 ? '\u2026' : '')}</span> : null}
                </span>
              </button>
              <button type="button" className={'icon-btn plain' + (note ? ' on' : '')} aria-label={(note ? 'Edit note for ' : 'Add a note to ') + w[0]}
                onClick={function() { setNoteFor(i); setNoteText(note ? note.text : ''); }}><Icon name="note" /></button>
              <button type="button" className={'icon-btn plain' + (fav ? ' on' : '')} aria-pressed={fav}
                aria-label={(fav ? 'Remove from favourites: ' : 'Add to favourites: ') + w[0]}
                onClick={function() { toggleFav(i); }}><Icon name="star" /></button>
            </li>;
          })}
        </ul>}

        {filtered.length > shown.length ? <button type="button" className="btn btn-secondary" style={{marginTop:'12px'}}
          onClick={function() { patch({ shown: (state.shown || PAGE) + PAGE }); }}>
          {'Show ' + Math.min(PAGE, filtered.length - shown.length) + ' more (' + (filtered.length - shown.length) + ' left)'}
        </button> : null}

        {selectedIdx.length > 0 ? <div className="select-bar" role="region" aria-label="Selection">
          <strong>{plural(selectedIdx.length, item) + ' selected'}</strong>
          <div className="row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={function() { patch({ selected: {} }); }}>Clear</button>
            <button type="button" className="btn btn-primary btn-sm"
              onClick={function() { setPractice(selectedIdx); setPracticeCount(selectedIdx.length); }}>Practise selected</button>
          </div>
        </div> : null}

        {practice ? <Dialog title="Custom practice" onClose={function() { setPractice(null); }}>
          <p>{plural(practice.length, item) + ' to choose from' + (describeFilter() && practice === filtered ? ' (' + describeFilter() + ')' : '') + '.'}</p>
          <p className="small muted">Extra practice is recorded in your history but does not change your review dates.</p>
          <label className="field" htmlFor="cp-count">How many cards?</label>
          <div className="seg-toggle" id="cp-count" role="group" aria-label="How many cards">
            {[10, 20, 30].filter(function(n) { return n < practice.length; }).concat([Math.min(practice.length, 50)])
              .map(function(n) {
                var val = n;
                return <button type="button" key={n} className={practiceCount === val ? 'active' : ''} aria-pressed={practiceCount === val}
                  onClick={function() { setPracticeCount(val); }}>{val === practice.length ? 'All ' + val : val}</button>;
              })}
          </div>
          <div className="settings-row">
            <div><div style={{fontWeight:600}}>Mix the order</div></div>
            <button type="button" className="switch" role="switch" aria-checked={shuffle} aria-label="Mix the order" onClick={function() { setShuffle(!shuffle); }} />
          </div>
          <div className="stack" style={{marginTop:'12px'}}>
            <button type="button" className="btn btn-primary" onClick={startPractice}>{'Start with ' + plural(Math.min(practiceCount, practice.length), 'card')}</button>
            <button type="button" className="btn btn-ghost" onClick={function() { setPractice(null); }}>Cancel</button>
          </div>
        </Dialog> : null}

        {noteFor !== null ? <Dialog title={'Note for ' + words[noteFor][0]} onClose={function() { setNoteFor(null); }}>
          <label className="sr-only" htmlFor="note-text">Your note</label>
          <textarea id="note-text" value={noteText} maxLength={500} autoFocus
            placeholder={'A memory hook, an example of your own, a mistake to avoid\u2026'}
            onChange={function(e) { setNoteText(e.target.value); }} />
          <p className="small muted">Notes stay on this device and in your backup file. They are not sent anywhere.</p>
          <div className="stack" style={{marginTop:'12px'}}>
            <button type="button" className="btn btn-primary" onClick={saveNote}>{noteText.trim() ? 'Save note' : 'Remove note'}</button>
            <button type="button" className="btn btn-ghost" onClick={function() { setNoteFor(null); }}>Cancel</button>
          </div>
        </Dialog> : null}
      </main>
    </div>
  );
})
