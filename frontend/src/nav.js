import { useEffect, useState } from 'react';

// Shared state for the mobile bottom bar: which role tab is open, and the tab labels
// the current screen registered. The bar lives outside the screen, so this is how the
// two stay in step (including across the standalone pages such as /mushaf).
let state = { tab: '', labels: [], role: '' };
const listeners = new Set();
const emit = () => listeners.forEach((f) => f(state));

export function setActiveTab(label) {
  if (state.tab === label) return;
  state = { ...state, tab: label };
  emit();
}

// The labels carry the role that registered them. The bar only trusts a label list that
// belongs to the signed-in role, so a list left over from a previous session (or another
// role) can never put its items in front of the person looking at the screen.
export function setTabLabels(labels, role = '') {
  if (state.labels.join('|') === labels.join('|') && state.role === role) return;
  state = { ...state, labels, role };
  emit();
}

// The tab set each role's home screen offers, in the order that screen shows them. The
// bottom bar builds "المزيد" from this list, not from whatever was registered last, so a
// guest sees none of them and each role sees only its own.
export const ROLE_TABS = {
  admin: ['الرئيسية', 'الإحصائيات', 'الطلبات', 'كلمات السر', 'المدفوعات', 'المستخدمون', 'المعلمون', 'الحصص', 'تذكيرات', 'التقارير', 'الإشعارات', 'حسابي'],
  teacher: ['حصصي', 'الطلاب', 'الاشتراكات', 'تذكراتي', 'التقارير', 'الإشعارات', 'حسابي'],
  student: ['حصصي', 'الاشتراك', 'تقدمي', 'تقريري الشهري', 'الإشعارات', 'حسابي'],
};

// A registered label can carry a count ("الطلبات (3)"), so compare on the bare name too.
export function sameTab(label, name) {
  return label === name || label.startsWith(name + ' ');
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
    // A child screen registers its tabs in its own effect, which runs before this one: the
    // first emit would land before the listener exists. Catch up on whatever the state is
    // now, so a header that draws the tab row shows the open tab from the first paint.
    setS(state);
    return () => listeners.delete(setS);
  }, []);
  return s;
}
