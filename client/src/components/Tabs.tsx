// Accessible tabs: arrow keys move between tabs (WAI-ARIA tabs pattern).
import { KeyboardEvent, ReactNode, useRef } from 'react';

export interface TabItem {
  id: string;
  label: string;
  badge?: number;
  content: ReactNode;
}

export function Tabs({ tabs, active, onChange, label }: { tabs: TabItem[]; active: string; onChange: (id: string) => void; label: string }) {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent, index: number) {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    onChange(tabs[next].id);
    buttonRefs.current[next]?.focus();
  }

  const current = tabs.find((t) => t.id === active) ?? tabs[0];

  return (
    <div>
      <div role="tablist" aria-label={label} className="sticky top-0 z-10 flex overflow-x-auto border-b border-slate-200 bg-white">
        {tabs.map((tab, index) => {
          const selected = tab.id === current.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => onKeyDown(e, index)}
              className={`flex-1 whitespace-nowrap px-3 py-3 text-sm font-semibold ${selected ? 'border-b-2 border-emerald-700 text-emerald-800' : 'text-slate-500 hover:text-slate-800'}`}
            >
              {tab.label}
              {!!tab.badge && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-[10px] text-white">{tab.badge}</span>}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`panel-${current.id}`} aria-labelledby={`tab-${current.id}`} tabIndex={0}>
        {current.content}
      </div>
    </div>
  );
}
