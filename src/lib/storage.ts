import { STORAGE_KEY } from './constants';

export function loadState(key?: string) {
  try {
    const raw = localStorage.getItem(key || STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

export function saveState(state, key?: string) {
  // Returns false when the browser refused the write (storage full, private
  // mode). The previous saved copy is left untouched in that case.
  try {
    localStorage.setItem(key || STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch(e) { return false; }
}
