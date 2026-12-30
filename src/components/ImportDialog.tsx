import React, { useEffect, useRef } from 'react';
import { plural } from '../lib/text';

// A simple modal: focus moves in, Escape closes, focus returns on close.
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: any }) {
  var ref = useRef<HTMLDivElement>(null);
  useEffect(function() {
    var prev = document.activeElement as HTMLElement | null;
    if (ref.current) ref.current.focus();
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && ref.current) {
        var f = ref.current.querySelectorAll('button,input,select,textarea,a[href]');
        if (!f.length) return;
        var first = f[0] as HTMLElement, last = f[f.length - 1] as HTMLElement;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener('keydown', onKey, true);
    return function() { window.removeEventListener('keydown', onKey, true); if (prev && prev.focus) prev.focus(); };
  }, []);
  return <div className="dialog-backdrop" onClick={function(e) { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dialog" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <h2 style={{marginTop:0}}>{title}</h2>
      {children}
    </div>
  </div>;
}

// Second step of importing a backup: say what is in the file, then let the
// learner choose. Nothing has been changed yet when this is on screen.
export default function ImportDialog({ core, itemLabel, onDone }: { core: any; itemLabel: string; onDone?: (ok: boolean) => void }) {
  var p = core.pendingImport;
  if (!p) return null;
  var b = p.backup;
  var notes = b.extras ? Object.keys(b.extras.notes || {}).length : 0;
  function go(mode) { var ok = core.confirmImport(mode); if (onDone) onDone(ok); }
  return <Dialog title="Import this backup?" onClose={core.cancelImport}>
    <p>This file contains:</p>
    <ul style={{margin:'8px 0 12px 20px'}}>
      <li>{plural(b.wordCount, itemLabel) + ' practised'}</li>
      <li>{plural(Object.keys(b.exerciseProgress || {}).length, 'exercise record')}</li>
      {b.startDate ? <li>{'Plan start date: ' + b.startDate}</li> : null}
      {notes ? <li>{plural(notes, 'note')}</li> : null}
      <li>{b.version === 1 ? 'Made by an earlier version of the app (still supported)' : 'Backup format ' + b.version}</li>
    </ul>
    <p className="small muted">Before anything changes, a safety copy of what is on this device now is kept. You can bring it back from Settings.</p>
    <div className="stack" style={{marginTop:'14px'}}>
      <button type="button" className="btn btn-primary" onClick={function() { go('merge'); }}>
        Add it to what is here
      </button>
      <p className="small muted" style={{marginTop:'-4px'}}>Keeps everything from both. Importing the same file twice changes nothing.</p>
      <button type="button" className="btn btn-secondary" onClick={function() { go('replace'); }}>
        Replace what is here with the file
      </button>
      <button type="button" className="btn btn-ghost" onClick={core.cancelImport}>Cancel</button>
    </div>
  </Dialog>;
}
