import { useEffect, useState } from 'react';

// Recitation audio. The files stream straight from the mp3quran CDN to the phone:
// nothing goes through our API and nothing is stored on our side. "تحميل" keeps a copy
// in the phone's own storage (Cache Storage) so the surah plays without internet, and
// the same list lets the student delete it again.
export const AUDIO_CACHE = 'qa-audio-v1';
const LAST_KEY = 'qa:lastReciter';
const META_URL = '/quran/surahs.json';
const DATA_URL = '/data/reciters-v1.json';

let audio = null;
const objectUrls = new Map();
const listeners = new Set();

let state = {
  open: false, playing: false, loading: false, error: '',
  reciter: null, surah: 0, t: 0, dur: 0, cached: false,
};
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach((f) => f(state)); };

export const fileUrl = (reciter, n) => reciter.s + String(n).padStart(3, '0') + '.mp3';

export const listOf = (r) => (r && r.p ? String(r.p).split(',').map(Number).filter(Boolean) : Array.from({ length: 114 }, (_, i) => i + 1));

let names = null;
export function useSurahNames() {
  const [list, setList] = useState(names);
  useEffect(() => {
    if (names) return;
    fetch(META_URL).then((r) => r.json()).then((d) => { names = d; setList(d); }).catch(() => {});
  }, []);
  return list;
}

let reciters = null;
export async function loadReciters() {
  if (reciters) return reciters;
  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error('no-data');
  const d = await res.json();
  reciters = d.reciters || [];
  return reciters;
}

export function lastReciter() {
  try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch { return null; }
}
function remember(r) { try { localStorage.setItem(LAST_KEY, JSON.stringify(r)); } catch { /* private mode */ } }

export async function defaultReciter() {
  const last = lastReciter();
  if (last && last.s) return last;
  const all = await loadReciters();
  return all.find((r) => r.id === 54) || all[0];
}

function el() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'none';
  audio.addEventListener('play', () => set({ playing: true }));
  audio.addEventListener('pause', () => set({ playing: false }));
  audio.addEventListener('timeupdate', () => set({ t: audio.currentTime }));
  audio.addEventListener('durationchange', () => set({ dur: Number.isFinite(audio.duration) ? audio.duration : 0 }));
  audio.addEventListener('waiting', () => set({ loading: true }));
  audio.addEventListener('playing', () => set({ loading: false }));
  audio.addEventListener('canplay', () => set({ loading: false }));
  audio.addEventListener('ended', () => step(1));
  audio.addEventListener('error', () => set({ loading: false, playing: false, error: 'تعذّر تشغيل التلاوة. جرّب مرة أخرى أو حمّل السورة أولًا.' }));
  return audio;
}

async function cachedUrl(u) {
  if (!('caches' in window)) return null;
  try {
    const c = await caches.open(AUDIO_CACHE);
    const hit = await c.match(u);
    if (!hit) return null;
    const old = objectUrls.get(u);
    if (old) URL.revokeObjectURL(old);
    const b = URL.createObjectURL(await hit.blob());
    objectUrls.set(u, b);
    return b;
  } catch { return null; }
}

export async function playSurah(reciter, n) {
  if (!reciter || !n) return;
  const a = el();
  remember(reciter);
  set({ open: true, error: '', loading: true, reciter, surah: n, t: 0, dur: 0, cached: false });
  const u = fileUrl(reciter, n);
  const local = await cachedUrl(u);
  set({ cached: !!local });
  a.src = local || u;
  try { await a.play(); } catch { set({ loading: false, playing: false }); }
}

export function toggle() {
  const a = el();
  if (!state.reciter) return;
  if (a.paused) a.play().catch(() => set({ playing: false })); else a.pause();
}

export function seek(t) {
  const a = el();
  if (!state.reciter) return;
  try { a.currentTime = Math.max(0, Math.min(Number(t) || 0, state.dur || Number(t) || 0)); } catch { /* not ready */ }
  set({ t: Number(t) || 0 });
}

export function step(dir) {
  const r = state.reciter;
  if (!r) return;
  const list = listOf(r);
  const i = list.indexOf(state.surah);
  const j = i + dir;
  if (j < 0 || j >= list.length) { if (dir < 0) seek(0); return; }
  playSurah(r, list[j]);
}

export function closePlayer() {
  if (audio) { audio.pause(); audio.removeAttribute('src'); }
  set({ open: false, playing: false, loading: false, reciter: null, surah: 0, t: 0, dur: 0 });
}

export function usePlayer() {
  const [s, setS] = useState(state);
  useEffect(() => { listeners.add(setS); return () => listeners.delete(setS); }, []);
  return s;
}

// ---- downloads (kept on the phone, not on our servers) ----
export async function downloadSurah(reciter, n, onProgress) {
  const u = fileUrl(reciter, n);
  const res = await fetch(u);
  if (!res.ok || !res.body) throw new Error('http');
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (onProgress) onProgress(got, total);
  }
  const blob = new Blob(parts, { type: 'audio/mpeg' });
  if (!('caches' in window)) throw new Error('no-cache');
  const c = await caches.open(AUDIO_CACHE);
  await c.put(u, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(blob.size) } }));
  return blob.size;
}

export async function savedUrls() {
  if (!('caches' in window)) return [];
  try {
    const c = await caches.open(AUDIO_CACHE);
    return (await c.keys()).map((r) => r.url);
  } catch { return []; }
}

export async function removeSaved(u) {
  const old = objectUrls.get(u);
  if (old) { URL.revokeObjectURL(old); objectUrls.delete(u); }
  if (!('caches' in window)) return;
  const c = await caches.open(AUDIO_CACHE);
  await c.delete(u);
}

export async function clearReciter(reciter) {
  if (!reciter || !('caches' in window)) return;
  const c = await caches.open(AUDIO_CACHE);
  const keys = await c.keys();
  for (const r of keys) {
    if (r.url.startsWith(reciter.s)) {
      const old = objectUrls.get(r.url);
      if (old) { URL.revokeObjectURL(old); objectUrls.delete(r.url); }
      await c.delete(r);
    }
  }
}

export const mb = (b) => (b / 1048576).toFixed(1);
export const clock = (s) => {
  const v = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(v / 60);
  return m + ':' + String(v % 60).padStart(2, '0');
};
