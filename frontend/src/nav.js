import { useEffect, useState } from 'react';

// Shared state for the mobile bottom bar: which role tab is open, and the tab labels
// the current screen registered. The bar lives outside the screen, so this is how the
// two stay in step (including across the standalone pages such as /mushaf).
let state = { tab: '', labels: [] };
const listeners = new Set();
const emit = () => listeners.forEach((f) => f(state));

export function setActiveTab(label) {
  if (state.tab === label) return;
  state = { ...state, tab: label };
  emit();
}

export function setTabLabels(labels) {
  if (state.labels.join('|') === labels.join('|')) return;
  state = { ...state, labels };
  emit();
}

export function getActiveTab() {
  return state.tab;
}

// Open a role tab from anywhere: the event reaches Tabs when it is mounted, and the
// stored tab is what Tabs picks up when it mounts right after a navigation.
export function openTab(label) {
  setActiveTab(label);
  window.dispatchEvent(new CustomEvent('qa:tab', { detail: label }));
}

export function useNavState() {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    return () => listeners.delete(setS);
  }, []);
  return s;
}
