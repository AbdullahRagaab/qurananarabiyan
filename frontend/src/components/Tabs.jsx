import { useEffect, useState } from 'react';
import BottomNav from './BottomNav';

export default function Tabs({ tabs, bottom = [] }) {
  const [active, setActive] = useState(0);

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
  const pick = (i) => {
    setActive(i);
    window.scrollTo({ top: 0 });
  };
  return (
    <div>
      <div className={bottom.length ? 'tabs with-bottom' : 'tabs'}>
        {tabs.map((t, i) => (
          <button key={t.label} className={`tab ${i === active ? 'active' : ''}`} onClick={() => setActive(i)}>
            {t.label}
          </button>
        ))}
      </div>
      <div>{tabs[active].content}</div>
      {bottom.length > 0 && (
        <BottomNav tabs={tabs} active={active} onSelect={pick} pinned={bottom} />
      )}
    </div>
  );
}
