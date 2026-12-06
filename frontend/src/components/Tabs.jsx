import { useEffect, useState } from 'react';
import { getActiveTab, setActiveTab, setTabLabels } from '../nav';

export default function Tabs({ tabs }) {
  const labels = tabs.map((t) => t.label);
  const key = labels.join('|');
  const [active, setActive] = useState(() => Math.max(0, labels.indexOf(getActiveTab())));

  // Tell the bottom bar which tabs this screen has, and pick up a tab it asked for
  // before the screen mounted (the bar lives outside the screen).
  useEffect(() => {
    setTabLabels(labels);
    const wanted = labels.indexOf(getActiveTab());
    if (wanted >= 0) setActive(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    setActiveTab(labels[active]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key]);

  // Any component can open a tab by its label: dispatch 'qa:tab' with the label.
  useEffect(() => {
    const open = (e) => {
      const i = tabs.findIndex((t) => t.label === e.detail);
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
