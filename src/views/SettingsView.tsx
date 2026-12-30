import React, { useRef, useState } from 'react';
import Nav from '../components/Nav';
import Icon from '../components/Icon';
import ImportDialog from '../components/ImportDialog';
import { useToast } from '../components/Toast';
import { SUPABASE_URL } from '../lib/supabase';
import { dateKey, parseDate } from '../lib/dates';
import { VAPID_PUBLIC_KEY } from '../lib/constants';
import { PACES } from '../lib/plan';
import { formatDay, formatMonthDay, plural, pluralWord } from '../lib/text';
import { dayStats } from '../lib/stats';
import { buildUnisExport, UNIS_UNITS } from '../lib/unis';
import { RestDayPicker } from './SetupScreen';
import { CARD_MODES } from './SessionView';
import ImageLibrary from './ImageLibrary';

function urlBase64ToUint8Array(base64String) {
  var padding = '='.repeat((4 - base64String.length % 4) % 4);
  var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  var rawData = window.atob(base64);
  var outputArray = new Uint8Array(rawData.length);
  for (var i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  var basePath = new URL('.', window.location.href).pathname;
  var reg = await navigator.serviceWorker.register(basePath + 'sw.js?v=5');
  await navigator.serviceWorker.ready;
  return reg;
}

async function subscribeToPush(reg) {
  var sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
  });
  return sub;
}

const PUSH_SUB_URL = SUPABASE_URL + '/functions/v1/push-subscription';

function authHeaders() {
  var token = '';
  try { token = localStorage.getItem('vocab_auth_token') || ''; } catch (e) {}
  return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token };
}

async function savePushSubscription(sub, email, reminderHour) {
  var keys = sub.toJSON().keys;
  var res = await fetch(PUSH_SUB_URL, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      action: 'save',
      endpoint: sub.endpoint,
      email: email || null,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
      reminderHour: reminderHour || 8,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh',
    })
  });
  return res.ok;
}

async function updateReminderHour(endpoint, hour) {
  var res = await fetch(PUSH_SUB_URL, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action: 'update-hour', endpoint, reminderHour: hour })
  });
  return res.ok;
}

async function deactivatePushSubscription(endpoint) {
  var res = await fetch(PUSH_SUB_URL, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action: 'deactivate', endpoint })
  });
  return res.ok;
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className="switch" role="switch" aria-checked={on} aria-label={label}
    onClick={function() { onChange(!on); }} />;
}

function download(name: string, text: string, type: string) {
  var blob = new Blob([text], { type: type });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export default React.memo(function SettingsView({
  shell, core, course, sync, prefs, setPrefs, subview,
  startDate, setStartDate, today, progress,
  pushEnabled, setPushEnabled, pushLoading, setPushLoading,
  pushSubscription, setPushSubscription,
  reminderHour, setReminderHour,
  // localStorage key the reminder hour persists under — differs per course
  // (German reads 'vocab_reminder_hour', English 'english_reminder_hour').
  reminderHourKey, cardMode, setCardMode
}: any) {
  var toast = useToast();
  var item = course.itemLabel, items = pluralWord(2, item);
  // B-010: dark mode state mirrors the data-theme attribute set in main.tsx
  var [darkMode, setDarkMode] = useState(function() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  });
  var [emailInput, setEmailInput] = useState('');
  var [paceWhen, setPaceWhen] = useState<'now' | 'tomorrow'>('tomorrow');
  var [resetOpen, setResetOpen] = useState(false);
  var [resetText, setResetText] = useState('');
  var [startDraft, setStartDraft] = useState('');
  var fileRef = useRef<HTMLInputElement>(null);
  var extras = core.extras, unis = extras.unis;
  var syncEmail = shell.syncEmail, syncStatus = shell.syncStatus;
  var pace = core.pace;
  var avgGroup = Math.round(core.counts.itemsTotal / Math.max(1, course.batches.length));

  if (subview === 'images') {
    return <ImageLibrary shell={shell} core={core} course={course} prefs={prefs} />;
  }

  function setUnis(patch) {
    core.updateExtras(function(x) { return Object.assign({}, x, { unis: Object.assign({}, x.unis, patch) }); });
  }
  function exportUnis() {
    var mins = {};
    core.timeLog.forEach(function(s) { mins[s.d] = (mins[s.d] || 0) + s.ms / 60000; });
    var file = buildUnisExport({ course: course.id, courseTitle: course.title, krId: unis.krId.trim(), krName: unis.krName.trim(),
      unit: unis.unit, byDay: dayStats(progress, course.idxForKey), minutesByDay: mins, now: new Date() });
    download('unis-world_' + course.id + '_' + core.todayKey + '.json', JSON.stringify(file, null, 2), 'application/json');
    toast.success('File saved to this device. Nothing was sent to Unis World.');
  }

  var paceChoices = [
    { id: 'light', label: PACES.light.label, line: plural(PACES.light.perDay, 'new ' + item) + ' a day' },
    { id: 'regular', label: PACES.regular.label, line: plural(PACES.regular.perDay, 'new ' + item) + ' a day' },
    { id: 'intensive', label: PACES.intensive.label, line: plural(PACES.intensive.perDay, 'new ' + item) + ' a day' },
    { id: 'group', label: 'Lesson by lesson', line: 'One whole lesson a day (about ' + avgGroup + ')' },
  ];

  return (
    <div className="app">
      <Nav active="settings" onNavigate={shell.onNavigate} onHome={shell.onHome}
        syncEmail={shell.syncEmail} syncStatus={shell.syncStatus} syncMsg={shell.syncMsg} />
      <main className="content w-680">
        <p className="eyebrow">{course.title}</p>
        <h1>Settings</h1>

        <h2>Study plan</h2>
        <section className="card" aria-label="Study plan">
          <h3>Pace</h3>
          <div className="choice-grid cols-2" role="radiogroup" aria-label="Pace">
            {paceChoices.map(function(p) {
              return <button type="button" key={p.id} className="choice" role="radio" aria-checked={pace.mode === p.id}
                onClick={function() { if (pace.mode !== p.id) core.setPace(p.id, paceWhen); }}>
                <strong>{p.label}</strong><span>{p.line}</span>
              </button>;
            })}
          </div>
          <div className="settings-row">
            <div><div style={{fontWeight:600}}>A new pace applies</div>
              <div className="desc">What you have done so far is never recounted or marked as behind.</div></div>
            <div className="seg-toggle" role="group" aria-label="A new pace applies">
              <button type="button" className={paceWhen === 'tomorrow' ? 'active' : ''} aria-pressed={paceWhen === 'tomorrow'} onClick={function() { setPaceWhen('tomorrow'); }}>From tomorrow</button>
              <button type="button" className={paceWhen === 'now' ? 'active' : ''} aria-pressed={paceWhen === 'now'} onClick={function() { setPaceWhen('now'); }}>From today</button>
            </div>
          </div>
          {core.finishDate ? <p className="small muted">{'At this pace you would reach the last ' + item + ' around ' + formatMonthDay(core.finishDate) + ' (a projection).'}</p> : null}

          <h3 style={{marginTop:'16px'}}>Rest days</h3>
          <RestDayPicker prefs={prefs} setPrefs={setPrefs} />
          <p className="small muted" style={{marginTop:'6px'}}>Nothing is planned on rest days and they never break your streak. This applies to all your courses.</p>

          <h3 style={{marginTop:'16px'}}>Start date</h3>
          <p className="small muted">{'Your plan started on ' + formatDay(startDate) + '. Changing it only moves the plan: your history and review dates stay exactly as they are.'}</p>
          <div className="row" style={{marginTop:'8px'}}>
            <label className="sr-only" htmlFor="start-date">Start date</label>
            <input id="start-date" type="date" value={startDraft || dateKey(startDate)}
              onChange={function(e) { setStartDraft(e.target.value); }} />
            <button type="button" className="btn btn-secondary btn-auto" disabled={!startDraft || startDraft === dateKey(startDate)}
              onClick={function() {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(startDraft)) return;
                var d = parseDate(startDraft);
                if (isNaN(d.getTime())) return;
                setStartDate(d); setStartDraft('');
                toast.success('Start date changed.');
              }}>Change</button>
          </div>
        </section>

        <h2>Cards and practice</h2>
        <section className="card" aria-label="Cards and practice">
          {setCardMode ? <>
            <h3>Practice mode</h3>
            <div className="mode-picker" role="radiogroup" aria-label="Practice mode">
              {CARD_MODES.map(function(m) {
                return <button type="button" key={m.id} className="choice" role="radio" aria-checked={cardMode === m.id}
                  onClick={function() { setCardMode(m.id); }}>
                  <strong>{m.label}</strong><span>{m.desc}</span>
                </button>;
              })}
            </div>
            <p className="small muted" style={{margin:'6px 0 10px'}}>The app plays audio and shows text. It does not listen to you or score your pronunciation.</p>
          </> : null}
          {course.hasImages !== false ? <div className="settings-row">
            <div><div style={{fontWeight:600}}>Pictures on cards</div><div className="desc">Turn off to save data or to focus on the words.</div></div>
            <Switch on={prefs.images} onChange={function(v) { setPrefs({ images: v }); }} label="Pictures on cards" />
          </div> : null}
          <div className="settings-row">
            <div><div style={{fontWeight:600}}>Feedback after a session</div><div className="desc">One sentence about how the session went, from your own answers.</div></div>
            <Switch on={prefs.feedback} onChange={function(v) { setPrefs({ feedback: v }); }} label="Feedback after a session" />
          </div>
          <div className="settings-row">
            <div><div style={{fontWeight:600}}>Weekly reflection</div><div className="desc">Three short questions at the end of the week, on the Progress page.</div></div>
            <Switch on={prefs.reflection} onChange={function(v) { setPrefs({ reflection: v }); }} label="Weekly reflection" />
          </div>
          <div className="settings-row">
            <div><div style={{fontWeight:600}}>Learning garden</div><div className="desc">{'A plant per ' + course.groupLabel.toLowerCase() + ' on the Progress page. It only reflects what you remember.'}</div></div>
            <Switch on={prefs.garden} onChange={function(v) { setPrefs({ garden: v }); }} label="Learning garden" />
          </div>
          <div className="settings-row">
            <div><div style={{fontWeight:600}}>Dark mode</div></div>
            <Switch on={darkMode} label="Dark mode" onChange={function(v) {
              if (v) document.documentElement.setAttribute('data-theme', 'dark');
              else document.documentElement.removeAttribute('data-theme');
              try { localStorage.setItem('vocab_theme', v ? 'dark' : 'light'); } catch (e) {}
              setDarkMode(v);
            }} />
          </div>
          {course.hasImages ? <button type="button" className="btn btn-secondary" style={{marginTop:'10px'}} onClick={function() { shell.onNavigate('images'); }}>
            <Icon name="image" />Manage pictures</button> : null}
        </section>

        <h2>Sync between devices</h2>
        <section className="card" aria-label="Sync between devices">
          <p className="small muted">Use the same email on each device. Your progress for this course is stored online under it. Notes, favourites and reflections stay on this device.</p>
          {syncEmail ? <div>
            <div className="settings-row"><span>Email</span><strong style={{overflowWrap:'anywhere'}}>{syncEmail}</strong></div>
            <div className="settings-row"><span>Status</span>
              <span role="status" style={{fontWeight:600,color: syncStatus === 'error' ? 'var(--danger)' : 'var(--success)'}}>
                {syncStatus === 'syncing' ? 'Syncing\u2026' : syncStatus === 'error' ? (shell.syncMsg || 'Last sync failed') : shell.syncMsg || 'On'}</span>
            </div>
            <div className="btn-group">
              <button type="button" className="btn btn-primary" onClick={function() { sync.connectSync(syncEmail); }}>Sync now</button>
              <button type="button" className="btn btn-secondary" onClick={sync.disconnectSync}>Turn off on this device</button>
            </div>
          </div> : <div>
            <label className="field" htmlFor="sync-email">Email</label>
            <div className="row">
              <input id="sync-email" type="email" autoComplete="email" placeholder="you@example.com" value={emailInput}
                onChange={function(e) { setEmailInput(e.target.value); }} />
              <button type="button" className="btn btn-primary btn-auto" onClick={function() {
                var email = emailInput.trim();
                if (email && email.indexOf('@') > 0) sync.connectSync(email);
                else toast.error('Please enter a valid email address.');
              }}>Connect</button>
            </div>
          </div>}
        </section>

        <h2>Daily reminder</h2>
        <section className="card" aria-label="Daily reminder">
          <p className="small muted">One notification a day at the time you choose. On an iPhone, add the app to the Home Screen first.</p>
          {!('PushManager' in window) ? <p className="notice warn">This browser does not support notifications.</p>
          : pushEnabled ? <div>
            <div className="settings-row">
              <label htmlFor="reminder-hour">Remind me at</label>
              <select id="reminder-hour" value={reminderHour}
                onChange={function(e) {
                  var hour = parseInt(e.target.value, 10);
                  setReminderHour(hour);
                  localStorage.setItem(reminderHourKey || 'vocab_reminder_hour', String(hour));
                  if (pushSubscription) updateReminderHour(pushSubscription.endpoint, hour);
                }}>
                {[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21].map(function(h) {
                  return <option key={h} value={h}>{(h < 10 ? '0' : '') + h + ':00'}</option>;
                })}
              </select>
            </div>
            <button type="button" className="btn btn-secondary" style={{marginTop:'10px'}}
              onClick={function() {
                setPushLoading(true);
                if (pushSubscription) {
                  deactivatePushSubscription(pushSubscription.endpoint).then(function() {
                    pushSubscription.unsubscribe();
                    setPushSubscription(null);
                    setPushEnabled(false);
                    setPushLoading(false);
                  });
                }
              }}>Turn reminders off</button>
          </div> : <button type="button" className="btn btn-secondary" disabled={pushLoading}
            onClick={function() {
              setPushLoading(true);
              // Watchdog: if any step hangs (stalled service-worker
              // registration, permission prompt left unanswered), reset the
              // button after 30s; if the flow completes later it still enables.
              var watchdog = setTimeout(function() {
                watchdog = null;
                setPushLoading(false);
                toast.error('No response from the browser. If a permission popup is open, choose Allow and tap the button again.');
              }, 30000);
              var settle = function() {
                if (watchdog) { clearTimeout(watchdog); watchdog = null; }
                setPushLoading(false);
              };
              registerServiceWorker().then(function(reg) {
                if (!reg) { toast.error('This browser cannot show reminders.'); settle(); return; }
                return Notification.requestPermission().then(function(perm) {
                  if (perm !== 'granted') {
                    toast.error('Notifications are blocked. Allow them in the browser settings, then try again.');
                    settle();
                    return;
                  }
                  return subscribeToPush(reg).then(function(sub) {
                    return savePushSubscription(sub, syncEmail, reminderHour).then(function(ok) {
                      if (ok) { setPushSubscription(sub); setPushEnabled(true); }
                      else toast.error('The reminder could not be saved. Please try again.');
                      settle();
                    });
                  });
                });
              }).catch(function() {
                toast.error('Reminders could not be turned on. Please try again.');
                settle();
              });
            }}>{pushLoading ? 'Turning on\u2026' : 'Turn on a daily reminder'}</button>}
        </section>

        <h2>Backup</h2>
        <section className="card" aria-label="Backup">
          <p className="small muted">Your progress saves automatically on this device. A backup file also holds your exercises, notes, favourites and reflections.</p>
          <div className="btn-group">
            <button type="button" className="btn btn-primary" onClick={core.exportBackup}><Icon name="download" />Save a backup file</button>
            <button type="button" className="btn btn-secondary" onClick={function() { if (fileRef.current) fileRef.current.click(); }}>
              <Icon name="upload" />Import a backup file</button>
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden="true"
            onChange={function(e) { var f = e.target.files && e.target.files[0]; if (f) core.readImportFile(f); e.target.value = ''; }} />
          {core.importError ? <p className="notice error" role="alert">{core.importError}</p> : null}
          {core.recovery ? <div className="notice">
            <Icon name="info" />
            <div>{'A safety copy was kept ' + (core.recovery.reason || '') + ' on ' + formatDay(new Date(core.recovery.savedAt)) + '.'}
              <div><button type="button" className="linkish" onClick={function() {
                if (!window.confirm('Bring back the safety copy? It replaces what is on this device now.')) return;
                if (core.restoreRecovery()) toast.success('Safety copy restored.'); else toast.error('The safety copy could not be read.');
              }}>Restore the safety copy</button></div>
            </div>
          </div> : null}
        </section>
        <ImportDialog core={core} itemLabel={item} onDone={function(ok) { if (ok) toast.success('Backup imported.'); }} />

        <h2>Unis World</h2>
        <section className="card" aria-label="Unis World">
          <p className="small muted">Count your study towards a key result in Unis World. There is no direct connection yet, so the app prepares a file that you add in Unis World yourself. Nothing is sent from here.</p>
          <div className="settings-row">
            <div><div style={{fontWeight:600}}>Prepare progress for a key result</div></div>
            <Switch on={unis.enabled} onChange={function(v) { setUnis({ enabled: v }); }} label="Prepare progress for a key result" />
          </div>
          {unis.enabled ? <>
            <label className="field" htmlFor="kr-name">Key result name</label>
            <input id="kr-name" type="text" maxLength={120} value={unis.krName} placeholder="e.g. Learn 300 German words this quarter"
              onChange={function(e) { setUnis({ krName: e.target.value }); }} />
            <label className="field" htmlFor="kr-id">Key result ID in Unis World (if you have one)</label>
            <input id="kr-id" type="text" maxLength={80} value={unis.krId} onChange={function(e) { setUnis({ krId: e.target.value }); }} />
            <label className="field" htmlFor="kr-unit">What should count?</label>
            <select id="kr-unit" value={unis.unit} style={{width:'100%'}} onChange={function(e) { setUnis({ unit: e.target.value }); }}>
              {UNIS_UNITS.map(function(u) { return <option key={u.id} value={u.id}>{u.label}</option>; })}
            </select>
            <p className="small muted" style={{marginTop:'6px'}}>{UNIS_UNITS.filter(function(u) { return u.id === unis.unit; })[0].desc}</p>
            <p className="small muted">The file holds one total per day for this course. It does not contain your email, notes, audio or word list. Adding the same file twice does not count anything twice.</p>
            <button type="button" className="btn btn-secondary" style={{marginTop:'10px'}} onClick={exportUnis}>
              <Icon name="download" />Save the file for Unis World</button>
          </> : null}
        </section>

        <h2>Reset</h2>
        <section className="card" aria-label="Reset">
          <p className="small muted">{'Clears your progress in ' + course.title + ' on this device only. Other courses are not touched. A safety copy is kept here so you can undo it.'}</p>
          {syncEmail ? <p className="notice warn"><Icon name="alert" /><span>Sync will be turned off on this device first. The online copy is not deleted, and connecting again would bring the progress back.</span></p> : null}
          {!resetOpen ? <button type="button" className="btn btn-secondary" style={{color:'var(--danger)'}} onClick={function() { setResetOpen(true); setResetText(''); }}>
            {'Reset ' + course.title + '\u2026'}</button>
          : <div>
            <label className="field" htmlFor="reset-text">Type RESET to confirm</label>
            <input id="reset-text" type="text" autoComplete="off" value={resetText} onChange={function(e) { setResetText(e.target.value); }} />
            <div className="btn-group">
              <button type="button" className="btn btn-secondary" onClick={function() { setResetOpen(false); }}>Cancel</button>
              <button type="button" className="btn btn-danger" disabled={resetText.trim().toUpperCase() !== 'RESET'}
                onClick={function() {
                  if (syncEmail) sync.disconnectSync();
                  core.resetCourse();
                  setResetOpen(false);
                  toast.success(course.title + ' was reset on this device. A safety copy is under Backup.');
                }}>{'Reset ' + course.title}</button>
            </div>
          </div>}
        </section>

        {shell.onHome ? <button type="button" className="btn btn-secondary" style={{marginTop:'20px'}} onClick={shell.onHome}>
          <Icon name="grid" />Back to all courses</button> : null}
      </main>
    </div>
  );
})
