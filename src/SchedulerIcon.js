import React from 'react';

const shapes = {
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M16 3v4M8 3v4M3 10h18M8 15h2m4 0h2m-8 3h2" /></>,
  panel: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M15 4v16" /></>,
  filters: <><path d="M4 7h16M4 17h16M9 4v6m6 4v6" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-15a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v2" /></>,
  user: <><circle cx="12" cy="8" r="3" /><path d="M5 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" /></>,
  moon: <path d="M20.8 15a9 9 0 0 1-11.7-11.7A9 9 0 1 0 20.8 15Z" />,
  logout: <><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m5-4 4-4-4-4m-5 4h9" /></>,
  left: <path d="m15 6-6 6 6 6" />,
  right: <path d="m9 6 6 6-6 6" />,
  doubleLeft: <path d="m11 7-5 5 5 5m7-10-5 5 5 5" />,
  doubleRight: <path d="m6 7 5 5-5 5m7-10 5 5-5 5" />,
  star: <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
};

export function SchedulerIcon({ name }) {
  return (
    <svg className="scheduler-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {shapes[name]}
    </svg>
  );
}

export function SchedulerBrand() {
  return (
    <div className="app-brand">
      <span className="brand-mark"><SchedulerIcon name="calendar" /></span>
      <span>Smart Scheduler</span>
    </div>
  );
}
