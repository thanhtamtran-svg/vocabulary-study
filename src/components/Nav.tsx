import React, { useEffect, useState } from 'react';
import Icon from './Icon';

var ITEMS = [
  {id: 'dashboard', icon: 'home', label: 'Today'},
  {id: 'progress', icon: 'chart', label: 'Progress'},
  {id: 'browse', icon: 'book', label: 'Browse'},
  {id: 'settings', icon: 'gear', label: 'Settings'},
];

function useOnline() {
  var [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
  useEffect(function() {
    function on() { setOnline(true); } function off() { setOnline(false); }
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return function() { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

export default React.memo(function Nav({ active, onNavigate, onHome, syncEmail, syncStatus, syncMsg }: any) {
  var online = useOnline();
  return <>
    <nav className="nav" aria-label="Main">
      <div className="nav-inner">
        {onHome ? <button type="button" onClick={onHome} aria-label="Back to all courses" style={{flex:'0 0 64px'}}>
          <Icon name="grid" /><span>Courses</span>
        </button> : null}
        {ITEMS.map(function(item) {
          return <button type="button" key={item.id}
            className={active === item.id ? 'active' : ''}
            aria-current={active === item.id ? 'page' : undefined}
            onClick={function() { onNavigate(item.id); }}
          ><Icon name={item.icon} /><span>{item.label}</span></button>;
        })}
      </div>
    </nav>
    {!online ? <div className="offline-bar" role="status">
      You are offline. Studying still works and is saved on this device.
    </div> : null}
    {syncEmail ? <button type="button" className="sync-bar" title="Sync now"
      onClick={function() {
        // B-006: tapping the sync bar forces a full pull-merge-push. Nav emits
        // an event that App.tsx / EnglishApp.tsx listen for.
        window.dispatchEvent(new CustomEvent('vocab-sync-now'));
      }}>
      <span className={'sync-dot ' +
        (syncStatus === 'syncing' ? 'syncing' : syncStatus === 'error' ? 'offline' : 'online')} />
      <span>{syncMsg || ('Sync is on · ' + syncEmail + ' · tap to sync now')}</span>
    </button> : null}
  </>;
})
