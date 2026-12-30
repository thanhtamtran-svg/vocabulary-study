import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import Icon from './components/Icon';
import { COURSES } from './lib/course-config';
import { lastCourse } from './lib/prefs';
import { plural } from './lib/text';
import { SUPABASE_URL } from './lib/supabase';
import App from './App';
import { VOCAB_DATA } from './vocab-data';
import { VOCAB_A11_DATA } from './vocab-a11-data';
import { readWordLink } from './lib/word-link';
const EnglishApp = lazy(() => import('./EnglishApp'));
const PatternsCourse = lazy(() => import('./PatternsCourse'));

// Courses anyone can open without the password.
const PUBLIC_COURSES = ['german_a11', 'german_patterns'];
const COURSE_IDS = ['german', 'german_a11', 'german_patterns', 'english'];

const VERIFY_URL = SUPABASE_URL + '/functions/v1/verify-password';

// What the picker shows for each course. Counts are never typed in here:
// they are read from the course data itself (see useCourseSizes).
const CARDS = [
  { tone: 'c-navy', id: 'german', name: 'German Vocabulary', purpose: COURSES.full.desc, flag: 'de', icon: 'book',
    storageKey: COURSES.full.storageKey, unit: 'word', group: 'topic' },
  { tone: 'c-green', id: 'german_a11', name: 'Schritte A1', purpose: COURSES.a11.desc, flag: 'de', icon: 'note',
    storageKey: COURSES.a11.storageKey, unit: 'word', group: 'Lektion' },
  { tone: 'c-orange', id: 'german_patterns', name: 'H\u00F6ren & Sprechen A1', purpose: COURSES.patterns.desc, flag: 'de', icon: 'speak',
    storageKey: COURSES.patterns.storageKey, unit: 'sentence', group: 'situation' },
  { tone: 'c-gold', id: 'english', name: 'IELTS Speaking', purpose: 'Express your ideas more naturally', flag: 'gb', icon: 'reply',
    storageKey: 'english_ielts', unit: 'phrase', group: 'topic' },
];

function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }

// Distinct items a course teaches, and how many the learner has practised.
// keyOf mirrors each app's progress key (German: lowercase word; English: index).
function sizeOf(words, cats, keyOf, progress) {
  var seen = {}, total = 0, done = 0;
  for (var i = 0; i < words.length; i++) {
    var k = keyOf(words[i], i);
    if (seen[k]) continue;
    seen[k] = 1; total++;
    if (progress && progress[k] && progress[k].learned) done++;
  }
  var usedCats = {};
  words.forEach(function(w) { usedCats[w[2]] = 1; });
  return { total: total, done: done, groups: Object.keys(usedCats).length };
}
var germanKey = function(w) { return String(w[0]).toLowerCase().trim(); };

function useCourseSizes() {
  var [sizes, setSizes] = useState(function() {
    var st: any = {};
    CARDS.forEach(function(c) { st[c.id] = readJSON(c.storageKey); });
    return {
      state: st,
      german: sizeOf(VOCAB_DATA.words, VOCAB_DATA.cats, germanKey, st.german && st.german.progress),
      german_a11: sizeOf(VOCAB_A11_DATA.words, VOCAB_A11_DATA.cats, germanKey, st.german_a11 && st.german_a11.progress),
    } as any;
  });
  // The other two courses keep their data in separate files; read their
  // sizes once the page is idle so the picker itself opens fast.
  useEffect(function() {
    var alive = true;
    var t = setTimeout(function() {
      import('./patterns-a1-data').then(function(m) {
        if (!alive) return;
        setSizes(function(s) { return Object.assign({}, s, { german_patterns:
          sizeOf(m.VOCAB_PATTERNS_DATA.words, m.VOCAB_PATTERNS_DATA.cats, germanKey, s.state.german_patterns && s.state.german_patterns.progress) }); });
      }).catch(function() {});
      import('./english-vocab-data').then(function(m) {
        if (!alive) return;
        setSizes(function(s) { return Object.assign({}, s, { english:
          sizeOf(m.ENGLISH_VOCAB_DATA, m.ENGLISH_CATS, function(w, i) { return String(i); }, s.state.english && s.state.english.progress) }); });
      }).catch(function() {});
    }, 200);
    return function() { alive = false; clearTimeout(t); };
  }, []);
  return sizes;
}

function CoursePicker({ authenticated, onPick }) {
  var sizes = useCourseSizes();
  var last = useMemo(function() {
    var id = lastCourse();
    var card = CARDS.filter(function(c) { return c.id === id; })[0];
    return card && sizes.state[id] && sizes.state[id].started ? card : null;
  }, [sizes.state]);

  function status(c) {
    var st = sizes.state[c.id], size = sizes[c.id];
    var paused = readJSON(c.storageKey + '_session');
    if (!st || !st.started) return { text: 'Not started', cls: 'plain' };
    if (paused && paused.keys && paused.pos < paused.keys.length) return { text: 'Paused at card ' + (paused.pos + 1) + ' of ' + paused.keys.length, cls: 'warn' };
    if (size) return { text: size.done + ' of ' + size.total + ' practised', cls: size.done ? 'ok' : 'plain' };
    return { text: 'In progress', cls: 'ok' };
  }

  return (
    <div className="app">
      <header className="home-header">
        <span>Vocabulary Study</span>
      </header>
      <main className="content w-900">
        <a className="home-brand" href="https://uniques.vn/" target="_blank" rel="noopener noreferrer" aria-label="UniqueS website (opens in a new tab)">
          <picture>
            <source srcSet={import.meta.env.BASE_URL + 'uniques-logo.webp'} type="image/webp" />
            <img src={import.meta.env.BASE_URL + 'uniques-logo.png'} alt="UniqueS" />
          </picture>
        </a>
        <h1 className="home-title">{"Choose what you'd like to practice"}</h1>
        <p className="lede">Each course keeps its own plan and progress. You can switch at any time.</p>

        {last ? <section className="continue-card" aria-label="Continue">
          <div>
            <p className="eyebrow">Continue where you left off</p>
            <div style={{fontFamily:'Montserrat,sans-serif',fontWeight:700,fontSize:'20px'}}>{last.name}</div>
            <div style={{opacity:.9}}>{status(last).text}</div>
          </div>
          <button type="button" className="btn btn-lg" onClick={function() { onPick(last.id); }}>Continue</button>
        </section> : null}

        <div className="course-grid">
          {CARDS.map(function(c) {
            var size = sizes[c.id], st = status(c);
            var locked = !authenticated && PUBLIC_COURSES.indexOf(c.id) === -1;
            return <button type="button" className={'course-card ' + c.tone} key={c.id} onClick={function() { onPick(c.id); }}>
              <span className="course-art" aria-hidden="true"><Icon name={c.icon} /></span>
              <span>
                <span className="course-name">
                  <img className="course-flag" src={'https://flagcdn.com/w40/' + c.flag + '.png'} alt={c.flag === 'de' ? 'German' : 'English'} />
                  {c.name}
                </span>
                <span className="course-purpose" style={{display:'block'}}>{c.purpose}</span>
                <span className="course-meta">
                  <span className={'chip ' + st.cls}>{st.text}</span>
                  {size ? <span className="chip plain">{plural(size.total, c.unit) + ' \u00B7 ' + plural(size.groups, c.group)}</span> : null}
                  {locked ? <span className="chip plain"><Icon name="lock" />Password needed</span> : null}
                </span>
                {size && size.done > 0 ? <span className="course-bar" aria-hidden="true"><i style={{width: Math.max(1, Math.round(size.done / size.total * 100)) + '%'}} /></span> : null}
              </span>
            </button>;
          })}
        </div>
      </main>
      <footer style={{padding:'12px 16px 20px',textAlign:'center',fontSize:'13px',color:'var(--text-muted)',lineHeight:1.6}}>
        <div>{'\u00A9 2026 Tam Tran Thanh. All rights reserved.'}</div>
        <div>Contact: <a href="mailto:uniques@officience.com">uniques@officience.com</a></div>
      </footer>
    </div>
  );
}

export default function Home() {
  const [language, setLanguage] = useState(() => {
    // A word link from an exercise names its course; it wins over the saved
    // choice for this tab only (not persisted).
    var link = readWordLink();
    if (link && COURSE_IDS.indexOf(link.lang) !== -1) return link.lang;
    try { return localStorage.getItem('vocab_language') || null; } catch { return null; }
  });
  const [authenticated, setAuthenticated] = useState(() => {
    try {
      var token = localStorage.getItem('vocab_auth_token');
      if (!token) return false;
      var parts = token.split(':');
      if (parts.length < 3 || parts[0] !== 'vocab_auth') return false;
      var expires = parseInt(parts[1], 10);
      if (isNaN(expires) || Date.now() > expires) {
        localStorage.removeItem('vocab_auth_token');
        return false;
      }
      return true;
    } catch { return false; }
  });
  const [pendingLang, setPendingLang] = useState(null);
  const [passInput, setPassInput] = useState('');
  const [passError, setPassError] = useState('');
  const [passLoading, setPassLoading] = useState(false);

  function trySelectLanguage(lang) {
    // Schritte A1.1 and Hören & Sprechen A1 are publicly open — no password
    if (authenticated || PUBLIC_COURSES.indexOf(lang) !== -1) {
      localStorage.setItem('vocab_language', lang);
      setLanguage(lang);
    } else {
      setPendingLang(lang);
      setPassInput('');
      setPassError('');
    }
  }

  function submitPassword() {
    if (!passInput.trim()) return;
    setPassLoading(true);
    setPassError('');
    fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: passInput })
    }).then(function(res) { return res.json(); }).then(function(data) {
      setPassLoading(false);
      if (data.ok && data.token) {
        localStorage.setItem('vocab_auth_token', data.token);
        localStorage.setItem('vocab_language', pendingLang);
        setAuthenticated(true);
        setLanguage(pendingLang);
        setPendingLang(null);
      } else {
        setPassError(data.error || 'Incorrect password');
      }
    }).catch(function() {
      setPassLoading(false);
      setPassError('Connection error. Please try again.');
    });
  }

  function goHome() {
    localStorage.removeItem('vocab_language');
    setLanguage(null);
  }

  if (language === 'german' && authenticated) {
    return <App onHome={goHome} vocabData={VOCAB_DATA} variant="full" />;
  }

  if (language === 'german_a11') {
    return <App onHome={goHome} vocabData={VOCAB_A11_DATA} variant="a11" />;
  }

  var spinner = <div style={{display:'flex',justifyContent:'center',alignItems:'center',height:'60vh'}}>
    <div style={{width:'32px',height:'32px',border:'3px solid var(--border)',borderTopColor:'var(--brand)',borderRadius:'50%',animation:'spin 0.6s linear infinite'}} />
  </div>;

  if (language === 'german_patterns') {
    return <Suspense fallback={spinner}><PatternsCourse onHome={goHome} /></Suspense>;
  }

  if (language === 'english' && authenticated) {
    return <Suspense fallback={spinner}><EnglishApp onHome={goHome} /></Suspense>;
  }

  // Password prompt
  if (pendingLang) {
    var pendingCard = CARDS.filter(function(c) { return c.id === pendingLang; })[0];
    return (
      <div className="app">
        <header className="home-header">
          <button type="button" onClick={function() { setPendingLang(null); }}><Icon name="back" />Back to courses</button>
          <span>Vocabulary Study</span>
        </header>
        <main className="content w-680" style={{paddingTop:'40px'}}>
          <h1>{pendingCard ? pendingCard.name : 'Private course'}</h1>
          <p className="lede">This course is private. Enter the password you were given to open it.</p>
          <form onSubmit={function(e) { e.preventDefault(); if (!passLoading) submitPassword(); }}>
            <label className="field" htmlFor="course-pass">Password</label>
            <input id="course-pass" type="password" autoComplete="current-password" autoFocus value={passInput}
              aria-invalid={!!passError} aria-describedby={passError ? 'course-pass-err' : undefined}
              onChange={function(e) { setPassInput(e.target.value); setPassError(''); }} />
            {passError ? <p id="course-pass-err" className="notice error" role="alert">{passError}</p> : null}
            <div className="btn-group">
              <button type="submit" className="btn btn-primary" disabled={passLoading || !passInput.trim()}>
                {passLoading ? 'Checking\u2026' : 'Open the course'}</button>
              <button type="button" className="btn btn-secondary" onClick={function() { setPendingLang(null); }}>Back to courses</button>
            </div>
          </form>
          <p className="small muted" style={{marginTop:'16px'}}>Schritte A1 and {'H\u00F6ren & Sprechen A1'} are open to everyone, without a password.</p>
        </main>
      </div>
    );
  }

  return <CoursePicker authenticated={authenticated} onPick={trySelectLanguage} />;
}
