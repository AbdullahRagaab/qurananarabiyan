import { useEffect, useState } from 'react';

export default function Tabs({ tabs }) {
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
