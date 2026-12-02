// Light / dark mode. The choice is 'system' (follow the device), 'light' or 'dark'; it is kept in
// localStorage and applied as <html data-theme="…"> (index.css has the colours for each).
// index.html applies the saved choice before the first paint, so there is no flash of the wrong theme.

import { useSyncExternalStore } from 'react';

const KEY = 'jhunter-theme';
export const THEMES = ['system', 'light', 'dark'];
// Browser chrome colour (the iPhone status bar area), matching --bg in index.css.
const CHROME = { light: '#eef0f3', dark: '#21252d' };

const listeners = new Set();
const darkQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function read() {
  try {
    const saved = localStorage.getItem(KEY);
    return THEMES.includes(saved) ? saved : 'system';
  } catch {
    return 'system'; // storage blocked (private mode): follow the device
  }
}

let choice = read();
const resolve = (c) => (c === 'system' ? (darkQuery?.matches ? 'dark' : 'light') : c);
let snapshot = { choice, resolved: resolve(choice) };

function apply() {
  const root = document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
  const resolved = resolve(choice);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', CHROME[resolved]));
  snapshot = { choice, resolved };
  listeners.forEach((fn) => fn());
}

export function setTheme(next) {
  choice = THEMES.includes(next) ? next : 'system';
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // not saved: the choice still applies until the page is closed
  }
  apply();
}

if (darkQuery) {
  darkQuery.addEventListener('change', apply); // the device switched while on 'system'
  apply();
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** → { choice: 'system' | 'light' | 'dark', resolved: 'light' | 'dark', setTheme, toggle } */
export function useTheme() {
  const state = useSyncExternalStore(subscribe, () => snapshot);
  return { ...state, setTheme, toggle: () => setTheme(state.resolved === 'dark' ? 'light' : 'dark') };
}

export default useTheme;
