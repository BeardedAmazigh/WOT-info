const s = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  key: s('<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L20 3M16 7l3 3M14 9l2 2"/>'),
  search: s('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  back: s('<path d="M15 6l-6 6 6 6"/>'),
  refresh: s('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  share: s('<path d="M10 14L21 3M15 3h6v6M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>'),
  user: s('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  tank: s('<path d="M3 15h16l2-3-4-2H6l-3 2z"/><path d="M8 10l1-3h5l1 3M13 8.5h8"/><path d="M4 17.5h15"/>'),
  filter: s('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
};
export const logo = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <path d="M24 3 L42 13.5 V34.5 L24 45 L6 34.5 V13.5 Z" fill="none" stroke="#3cf0ff" stroke-width="2.5"/>
  <path d="M12 30 H36 L39 26 L33 23 H15 L9 26 Z" fill="#ffb547"/>
  <path d="M18 23 L19.5 18 H28.5 L30.5 23 Z" fill="#ffb547"/>
  <path d="M28 19.5 H41 V21.3 H28.5 Z" fill="#ffb547"/>
  <path d="M12 32 H36 L34 35.5 H14 Z" fill="#3cf0ff"/>
</svg>`;
