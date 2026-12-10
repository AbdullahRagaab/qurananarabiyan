import { useEffect, useState } from 'react';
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

  // Tell the bottom bar which tabs this screen has, and pick up a tab it asked for
  // before the screen mounted (the bar lives outside the screen).
  useEffect(() => {
    setTabLabels(labels, role);
    const wanted = indexOf(getActiveTab());
    if (wanted >= 0) setActive(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, role]);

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
      <div>{tabs[active].content}</div>
    </div>
  );
}
