import { useEffect, useRef, useState } from 'react';
import { getActiveTab, sameTab, setActiveTab, setTabLabels } from '../nav';
import { useAuth } from '../store';

export default function Tabs({ tabs }) {
  const { user } = useAuth();
  const role = user?.role || '';
  const labels = tabs.map((t) => t.label);
  const key = labels.join('|');
  // A tab can be asked for by its bare name while the real label carries a count
  // ("الطلبات" for "الطلبات (3)"), which is how the bottom bar's المزيد sheet asks.
  const indexOf = (name) => tabs.findIndex((t) => sameTab(t.label, name));
  const [active, setActive] = useState(() => Math.max(0, indexOf(getActiveTab())));
  // Every tab the person has opened stays mounted but hidden, so coming back to it shows the
  // data it already had instead of a spinner and a fresh fetch. A screen that was never opened
  // still mounts and loads normally the first time.
  const [visited, setVisited] = useState(() => [active]);
  // Bumping a hidden tab's generation remounts it, which is how it picks up a change made
  // somewhere else in the app without the person watching it reload.
  const [gen, setGen] = useState({});
  const live = useRef({ active, visited });
  live.current = { active, visited };

  // Tell the bottom bar which tabs this screen has, and pick up a tab it asked for
  // before the screen mounted (the bar lives outside the screen).
  useEffect(() => {
    setTabLabels(labels, role);
    const wanted = indexOf(getActiveTab());
    if (wanted >= 0) setActive(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, role]);

  useEffect(() => {
    setVisited((v) => (v.includes(active) ? v : [...v, active]));
  }, [active]);

  // Any successful change (create, edit, delete, confirm) tells the screens to reload: the open
  // one reloads itself, and the hidden ones are remounted so their next visit is up to date.
  useEffect(() => {
    const changed = () => setGen((g) => {
      const next = { ...g };
      const { active: open, visited: seen } = live.current;
      for (const i of seen) if (i !== open) next[i] = (next[i] || 0) + 1;
      return next;
    });
    window.addEventListener('qa:data-changed', changed);
    return () => window.removeEventListener('qa:data-changed', changed);
  }, []);

  useEffect(() => {
    setActiveTab(labels[active]);
    // The screen behind these tabs keeps its own history entry; tell it which tab that entry
    // now belongs to, so a close on the home can never pop back to another screen.
    window.dispatchEvent(new CustomEvent('qa:tab-settled', { detail: labels[active] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key]);

  // Any component can open a tab by its label: dispatch 'qa:tab' with the label.
  useEffect(() => {
    const open = (e) => {
      const i = indexOf(e.detail);
      if (i >= 0) {
        setActive(i);
        window.scrollTo({ top: 0 });
      }
    };
    window.addEventListener('qa:tab', open);
    return () => window.removeEventListener('qa:tab', open);
  }, [tabs]);

  return (
    <div>
      <div className="tabs">
        {tabs.map((t, i) => (
          <button key={t.label} className={`tab ${i === active ? 'active' : ''}`} onClick={() => setActive(i)}>
            {t.label}
          </button>
        ))}
      </div>
      {visited.map((i) => (tabs[i] ? (
        <div key={`tab-${i}-${gen[i] || 0}`} style={i === active ? undefined : { display: 'none' }}>
          {tabs[i].content}
        </div>
      ) : null))}
    </div>
  );
}
