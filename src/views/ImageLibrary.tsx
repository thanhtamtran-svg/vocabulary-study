import React, { useMemo, useRef, useState } from 'react';
import Nav from '../components/Nav';
import Icon from '../components/Icon';
import { fetchWordImage, fetchImageWordList } from '../lib/api';
import { matchesSearch, plural, pluralWord } from '../lib/text';

var PAGE = 12;
var MAX_OWN = 40;

// Shrink a chosen photo in the browser so it fits in local storage.
function fileToSmallDataUrl(file: File): Promise<string> {
  return new Promise(function(resolve, reject) {
    var reader = new FileReader();
    reader.onerror = function() { reject(new Error('read')); };
    reader.onload = function() {
      var img = new Image();
      img.onerror = function() { reject(new Error('image')); };
      img.onload = function() {
        var scale = Math.min(1, 480 / img.width, 320 / img.height);
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

// Picture manager. Everything the learner changes here is a local override
// on this device (hide a picture, use one of their own, flag one to check).
// Nothing is uploaded and the shared picture library is never modified.
export default function ImageLibrary({ shell, core, course, prefs }: any) {
  var item = course.itemLabel, items = pluralWord(2, item);
  var words = course.words;
  var overrides = core.extras.imageOverrides;
  var [q, setQ] = useState('');
  var [only, setOnly] = useState('all');
  var [page, setPage] = useState(0);
  var [thumbs, setThumbs] = useState<Record<number, string | null>>({});
  var [loading, setLoading] = useState(false);
  var [have, setHave] = useState<Set<string> | null>(null);
  var [checking, setChecking] = useState(false);
  var [msg, setMsg] = useState('');
  var fileRef = useRef<HTMLInputElement>(null);
  var targetRef = useRef<number | null>(null);

  var list = useMemo(function() {
    var out = [];
    for (var i = 0; i < words.length; i++) {
      var key = course.keyFor(i), ov = overrides[key];
      if (only === 'mine' && !ov) continue;
      if (only === 'review' && !(ov && ov.review)) continue;
      if (only === 'missing' && !(have && !have.has(String(words[i][0]).toLowerCase()) && !(ov && ov.url))) continue;
      if (q && !matchesSearch(words[i][0], q) && !matchesSearch(words[i][1], q)) continue;
      out.push(i);
    }
    return out;
  }, [words, overrides, only, q, have]);
  var pages = Math.max(1, Math.ceil(list.length / PAGE));
  var cur = Math.min(page, pages - 1);
  var shown = list.slice(cur * PAGE, cur * PAGE + PAGE);
  var ownCount = Object.keys(overrides).filter(function(k) { return overrides[k].url; }).length;

  function setOverride(i: number, patch) {
    var key = course.keyFor(i);
    core.updateExtras(function(x) {
      var o = Object.assign({}, x.imageOverrides);
      if (patch === null) delete o[key];
      else {
        var next = Object.assign({}, o[key], patch, { at: Date.now() });
        ['url', 'none', 'review'].forEach(function(f) { if (!next[f]) delete next[f]; });
        if (!next.url && !next.none && !next.review) delete o[key]; else o[key] = next;
      }
      return Object.assign({}, x, { imageOverrides: o });
    });
  }
  function loadPage() {
    setLoading(true);
    Promise.all(shown.map(function(i) {
      if (thumbs[i] !== undefined) return Promise.resolve([i, thumbs[i]]);
      return fetchWordImage(words[i][0], words[i][1], course.types[words[i][3]]).then(function(img) { return [i, img ? img.url : null]; });
    })).then(function(res) {
      var t = Object.assign({}, thumbs);
      res.forEach(function(r) { t[r[0] as number] = r[1] as any; });
      setThumbs(t); setLoading(false);
    });
  }
  function checkAll() {
    setChecking(true); setMsg('');
    fetchImageWordList().then(function(set) {
      setChecking(false);
      if (!set) { setMsg('The picture library could not be reached. Please try again when you are online.'); return; }
      setHave(set);
      var missing = 0;
      for (var i = 0; i < words.length; i++) if (!set.has(String(words[i][0]).toLowerCase())) missing++;
      setMsg(missing === 0 ? 'Every ' + item + ' has a picture.' : plural(missing, item) + ' of ' + words.length + ' have no picture yet.');
    });
  }
  function exportList() {
    var rows = [['word', 'meaning', 'topic', 'reason']];
    for (var i = 0; i < words.length; i++) {
      var ov = overrides[course.keyFor(i)];
      var reasons = [];
      if (have && !have.has(String(words[i][0]).toLowerCase())) reasons.push('no picture');
      if (ov && ov.review) reasons.push('flagged to check');
      if (ov && ov.none) reasons.push('hidden by learner');
      if (reasons.length) rows.push([words[i][0], words[i][1], course.cats[words[i][2]], reasons.join('; ')]);
    }
    var csv = rows.map(function(r) { return r.map(function(c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'pictures-to-fix_' + course.id + '_' + core.todayKey + '.csv'; a.click();
    URL.revokeObjectURL(url);
  }
  function onFile(e) {
    var f = e.target.files && e.target.files[0];
    var i = targetRef.current;
    e.target.value = '';
    if (!f || i === null) return;
    if (ownCount >= MAX_OWN && !(overrides[course.keyFor(i)] && overrides[course.keyFor(i)].url)) {
      setMsg('You can keep up to ' + MAX_OWN + ' of your own pictures on this device. Remove one first.'); return;
    }
    fileToSmallDataUrl(f).then(function(url) { setOverride(i, { url: url, none: false }); setMsg('Your picture is saved on this device.'); })
      .catch(function() { setMsg('That file could not be used as a picture.'); });
  }

  return (
    <div className="app">
      <Nav active="settings" onNavigate={shell.onNavigate} onHome={shell.onHome}
        syncEmail={shell.syncEmail} syncStatus={shell.syncStatus} syncMsg={shell.syncMsg} />
      <main className="content w-900">
        <button type="button" className="linkish" onClick={function() { shell.onNavigate('settings'); }}><Icon name="back" />Settings</button>
        <h1>Pictures</h1>
        <p className="lede">Hide a picture that does not help you, use one of your own, or flag one to be checked. Your changes stay on this device; the shared pictures are not changed and nothing is uploaded.</p>

        <section className="card" aria-label="Missing pictures">
          <h2 style={{marginTop:0}}>What is missing?</h2>
          <div className="btn-group">
            <button type="button" className="btn btn-secondary" disabled={checking} onClick={checkAll}>
              {checking ? 'Checking\u2026' : 'Check the whole course'}</button>
            <button type="button" className="btn btn-secondary" disabled={!have && !Object.keys(overrides).length} onClick={exportList}>
              <Icon name="download" />Save the list to fix</button>
          </div>
          {msg ? <p className="notice" role="status">{msg}</p> : null}
          <p className="small muted">The list is a spreadsheet file with the items that have no picture, plus the ones you flagged or hid.</p>
        </section>

        <label className="sr-only" htmlFor="img-q">{'Search ' + items}</label>
        <input id="img-q" type="search" placeholder={'Search ' + items} value={q} onChange={function(e) { setQ(e.target.value); setPage(0); }} />
        <div className="filter-row">
          {[['all', 'All'], ['mine', 'Changed by me'], ['review', 'Flagged']].concat(have ? [['missing', 'No picture']] : []).map(function(o) {
            return <button type="button" key={o[0]} className="filter-chip" aria-pressed={only === o[0]} onClick={function() { setOnly(o[0]); setPage(0); }}>{o[1]}</button>;
          })}
        </div>
        <div className="row between wrap" style={{margin:'6px 0'}}>
          <p className="small muted" role="status">{plural(list.length, item) + ' · page ' + (cur + 1) + ' of ' + pages}</p>
          <button type="button" className="btn btn-secondary btn-sm" disabled={loading || !shown.length} onClick={loadPage}>
            {loading ? 'Loading\u2026' : 'Show the pictures on this page'}</button>
        </div>

        <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile} />
        <div className="img-grid">
          {shown.map(function(i) {
            var key = course.keyFor(i), ov = overrides[key] || {};
            var src = ov.none ? null : ov.url || thumbs[i] || null;
            var status = ov.none ? 'Hidden by you' : ov.url ? 'Your picture' : thumbs[i] === undefined ? 'Not loaded' : thumbs[i] ? '' : 'No picture';
            return <div className="img-tile" key={i}>
              <div className="thumb">{src ? <img src={src} alt={'Picture for ' + words[i][0]} loading="lazy" /> : <span>{status}</span>}</div>
              <div style={{fontWeight:600,overflowWrap:'anywhere'}} lang={course.lang}>{words[i][0]}</div>
              <div className="small muted">{words[i][1]}</div>
              {ov.review ? <span className="chip warn">Flagged to check</span> : null}
              {ov.url ? <span className="chip sage">Your picture</span> : null}
              <button type="button" className="btn btn-secondary btn-sm" aria-pressed={!!ov.none} onClick={function() { setOverride(i, { none: !ov.none }); }}>
                {ov.none ? 'Show the picture again' : 'Hide the picture'}</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={function() { targetRef.current = i; if (fileRef.current) fileRef.current.click(); }}>
                {ov.url ? 'Change my picture' : 'Use my own picture'}</button>
              <button type="button" className="btn btn-secondary btn-sm" aria-pressed={!!ov.review} onClick={function() { setOverride(i, { review: !ov.review }); }}>
                {ov.review ? 'Remove the flag' : 'Flag to check'}</button>
              {ov.url || ov.none || ov.review ? <button type="button" className="linkish" onClick={function() { setOverride(i, null); }}>Undo my changes</button> : null}
            </div>;
          })}
        </div>
        {shown.length === 0 ? <p className="card empty-state">{'No ' + items + ' here.'}</p> : null}
        <div className="btn-group">
          <button type="button" className="btn btn-secondary" disabled={cur === 0} onClick={function() { setPage(cur - 1); window.scrollTo(0, 0); }}>Previous page</button>
          <button type="button" className="btn btn-secondary" disabled={cur >= pages - 1} onClick={function() { setPage(cur + 1); window.scrollTo(0, 0); }}>Next page</button>
        </div>
      </main>
    </div>
  );
}
