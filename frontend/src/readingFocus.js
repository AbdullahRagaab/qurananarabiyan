// Reading focus: on a phone, one tap on the mushaf page puts the frame away (the header, the
// app's bottom bar, the mushaf toolbar, the player, the banners and the page's own rows) and
// leaves the page alone; a second tap brings all of it back.
//
// The mode is phone-only: the class is only ever set on a phone, and the stylesheet rules that
// hide the frame live inside the phone breakpoint, so a wide window is never affected.
// The state lasts for the reading session: moving to the next surah keeps it, a reload keeps
// it, and leaving the reader clears it so every other screen gets its frame back.
import { useCallback, useEffect, useRef } from 'react';

const KEY = 'qa-reading-focus';
const KEY_FAMILY = 'qa-reading-focus-screen';
const MOBILE = '(max-width: 767px)';

const onPhone = () => typeof window !== 'undefined' && window.matchMedia(MOBILE).matches;

let on = false;
let family = null;
try {
  on = window.sessionStorage.getItem(KEY) === '1';
} catch (e) {
  // Private mode: the mode still works, it just does not survive a reload.
}

function paint() {
  if (typeof document === 'undefined' || !document.body) return;
  document.body.classList.toggle('qa-reading-focus', on && onPhone());
}

export function isReadingFocus() {
  return on;
}

export function setReadingFocus(next) {
  const value = !!next;
  if (value === on) {
    paint();
    return;
  }
  on = value;
  try {
    if (on) {
      window.sessionStorage.setItem(KEY, '1');
      window.sessionStorage.setItem(KEY_FAMILY, family || '');
    } else {
      window.sessionStorage.removeItem(KEY);
      window.sessionStorage.removeItem(KEY_FAMILY);
    }
  } catch (e) {
    // Same as above: the mode keeps working for this page.
  }
  paint();
}

export function toggleReadingFocus() {
  setReadingFocus(!on);
}

// The reading screens are the only ones this mode belongs to: any other route puts the frame
// back, so a link, the back button or the app's own bars never leave a screen without it.
// A list, an index or a category page is not a reading screen.
const READING_ROUTES = [
  [/^\/mushaf\/\d+\/?$/, 'mushaf'],     // a surah in the mushaf
  [/^\/tafsir\/\d+\/?$/, 'tafsir'],     // a surah with its tafsir
  [/^\/adhkar\/?$/, 'adhkar'],           // the adhkar themselves
  [/^\/wird\/?$/, 'wird'],               // the daily wird
  [/^\/hadith\/h\/[^/]+\/?$/, 'hadith'], // one hadith, not the index or a chapter
];

// Which reading screen the reader is on. Moving inside one screen keeps the mode (next
// surah, next hadith); arriving at another screen, or leaving, puts the frame back.
let first = true;

function storedFamily() {
  try { return window.sessionStorage.getItem(KEY_FAMILY); } catch (e) { return null; }
}

export function readingFocusRoute(pathname) {
  const path = pathname || '';
  const hit = READING_ROUTES.find(([re]) => re.test(path));
  const next = hit ? hit[1] : null;
  // The first check of a page load is a reload, not a move: a stored mode belongs to the
  // screen that stored it, so it stays only when that same screen is the one loading.
  const left = first ? (!next || next !== storedFamily()) : (!next || next !== family);
  if (left) setReadingFocus(false);
  first = false;
  family = next;
}

// What a tap may not touch: everything that does something of its own keeps its own press.
// Anywhere else on the page is the page itself, and a tap there toggles the frame.
const TAP_KEEP = [
  'a', 'button', 'input', 'select', 'textarea', 'label', 'summary',
  '[role="button"]', '[role="link"]', '[contenteditable="true"]',
  '.mushaf-tools', '.player-bar', '.bottom-nav', '.quran-nav', '.quran-listen',
  '.msheet', '.msheet-backdrop', '.bottom-sheet', '.bottom-sheet-backdrop',
  '.modal', '.modal-backdrop', '.toast', '.mushaf-toast',
].join(', ');

// One handler for every reading screen: attach it to the container that holds the reading
// surface. `enabled` is false while the screen is still an index, a list or a loading state,
// and turning it off puts the frame back.
export function useReadingFocus(enabled = true) {
  // A screen that is still loading is not a reason to drop a mode stored by a reload: only a
  // screen that was reading and stopped being reading puts the frame back.
  const wasReading = useRef(false);
  useEffect(() => {
    if (enabled) wasReading.current = true;
    else if (wasReading.current) {
      wasReading.current = false;
      setReadingFocus(false);
    }
  }, [enabled]);
  return useCallback((e) => {
    if (!enabled) return;
    if (!onPhone()) return;
    // A sheet or a dialog owns the screen; its backdrop is not the page either.
    if (document.body.classList.contains('qa-overlay-open')) return;
    const el = e.target;
    if (el && el.closest && el.closest(TAP_KEEP)) return;
    // A tap that ends a selection is the reader keeping a line, not a tap on the page.
    const picked = typeof window.getSelection === 'function' ? String(window.getSelection()) : '';
    if (picked.trim()) return;
    toggleReadingFocus();
  }, [enabled]);
}

// A rotation or a resize can cross the phone breakpoint: repaint so the class never sits on a
// wide window, and comes back when the phone is narrow again.
if (typeof window !== 'undefined') {
  window.addEventListener('resize', paint);
  window.addEventListener('orientationchange', paint);
  paint();
}
