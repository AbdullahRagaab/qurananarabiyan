// Reading focus: on a phone, one tap on the mushaf page puts the frame away (the header, the
// app's bottom bar, the mushaf toolbar, the player, the banners and the page's own rows) and
// leaves the page alone; a second tap brings all of it back.
//
// The mode is phone-only: the class is only ever set on a phone, and the stylesheet rules that
// hide the frame live inside the phone breakpoint, so a wide window is never affected.
// The state lasts for the reading session: moving to the next surah keeps it, a reload keeps
// it, and leaving the reader clears it so every other screen gets its frame back.
const KEY = 'qa-reading-focus';
const MOBILE = '(max-width: 767px)';

const onPhone = () => typeof window !== 'undefined' && window.matchMedia(MOBILE).matches;

let on = false;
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
    if (on) window.sessionStorage.setItem(KEY, '1');
    else window.sessionStorage.removeItem(KEY);
  } catch (e) {
    // Same as above: the mode keeps working for this page.
  }
  paint();
}

export function toggleReadingFocus() {
  setReadingFocus(!on);
}

// The reading view is the only screen this mode belongs to: any other route puts the frame
// back, so a link, the back button or the app's own bars never leave a screen without it.
export function readingFocusRoute(pathname) {
  if (!/^\/mushaf\/\d+\/?$/.test(pathname || '')) setReadingFocus(false);
}

// A rotation or a resize can cross the phone breakpoint: repaint so the class never sits on a
// wide window, and comes back when the phone is narrow again.
if (typeof window !== 'undefined') {
  window.addEventListener('resize', paint);
  window.addEventListener('orientationchange', paint);
  paint();
}
