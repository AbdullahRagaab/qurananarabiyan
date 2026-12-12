import { useEffect, useRef } from 'react';

// Two things live here, both about overlays (sheets and dialogs):
// 1. a flag on <body> so the page chrome steps aside while one is open, and
// 2. the history entry each overlay owns, so the hardware back button closes it instead of
//    leaving the page, and closing from the UI does not leave an entry behind.

// ---------- the page chrome steps aside ----------
const open = new Set();

export function setOverlay(name, on) {
  if (on) open.add(name); else open.delete(name);
  document.body.classList.toggle('qa-overlay-open', open.size > 0);
}

// ---------- back button and Escape ----------
// One history entry per overlay, in the order they were opened: back closes the topmost one
// first and stays on the same page. Closing from the UI drops that same entry, so a later
// back press never reopens anything and never skips a page.
const closers = [];
const consumed = new Set();
const ids = new Map();
let pendingSkip = 0;

function registerOverlay(close) {
  const id = 'ov' + Math.random().toString(36).slice(2, 9);
  ids.set(close, id);
  closers.push(close);
  try {
    window.history.pushState({ ...(window.history.state || {}), qaOverlay: id }, '');
  } catch { /* a sandboxed history is no reason to break the overlay */ }
}

function unregisterOverlay(close) {
  const i = closers.lastIndexOf(close);
  if (i !== -1) closers.splice(i, 1);
  // Closed by the back button itself: that press already consumed the entry, so there is
  // nothing to drop and a second history.back() here would skip a page.
  if (consumed.has(close)) { consumed.delete(close); ids.delete(close); return; }
  const id = ids.get(close);
  ids.delete(close);
  if (i === -1 || !id) return;
  // Only drop the entry if it is still the current one: when the overlay closed because the
  // user navigated (a link inside it), the router already pushed its own entry and a back()
  // here would undo that navigation.
  const state = window.history.state;
  if (!state || state.qaOverlay !== id) return;
  pendingSkip += 1;
  try { window.history.back(); } catch { pendingSkip -= 1; }
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    // Closing an overlay from the UI drops the entry it pushed, and that back() fires a
    // popstate the page would otherwise read as a real navigation. Mark it so every other
    // listener (the admin dashboard's history store, for one) knows to ignore it.
    if (pendingSkip > 0) {
      pendingSkip -= 1;
      if (e) e.qaOverlayPop = true;
      return;
    }
    const close = closers.pop();
    if (close) { consumed.add(close); close(); }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || closers.length === 0) return;
    closers[closers.length - 1]();
  });
}

export function useBackClose(isOpen, onClose) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!isOpen) return undefined;
    const close = () => ref.current();
    registerOverlay(close);
    return () => unregisterOverlay(close);
  }, [isOpen]);
}
