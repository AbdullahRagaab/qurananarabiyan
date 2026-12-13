// The seven extra sections, one list and one icon set for every layout: the phone row, the
// wide-screen bar and the menu panel all render these, so the same item always carries the
// same glyph. The icons are inline SVG, not emoji, so they look the same on every machine.
export const SECTION_LINKS = [
  { to: '/reciters', label: 'القراء', icon: 'headset' },
  { to: '/teachers', label: 'المعلمون', icon: 'people' },
  { to: '/adhkar', label: 'الأذكار', icon: 'beads' },
  { to: '/tasbih', label: 'السبحة', icon: 'tasbih' },
  { to: '/hadith', label: 'الأحاديث', icon: 'book' },
  { to: '/wird', label: 'ورد اليوم', icon: 'leaf' },
  { to: '/prayer', label: 'المواقيت', icon: 'clock' },
  { to: '/qibla', label: 'القبلة', icon: 'compass' },
];

// Desktop header only: the two Quran pages join the group (the phone has them on its bottom bar).
export const DESKTOP_LINKS = [
  { to: '/mushaf', label: 'المصحف', icon: 'mushaf' },
  { to: '/tafsir', label: 'التفسير', icon: 'tafsir' },
  ...SECTION_LINKS,
  { to: '/calendar', label: 'التقويم', icon: 'calendar' },
];

// What a student's screen does not carry: the Quran pages and the daily wird. His screen is
// the academy, so every list of links is filtered through this before it is drawn.
export const QURAN_PATHS = ['/mushaf', '/tafsir'];
export const STUDENT_HIDDEN_PATHS = [...QURAN_PATHS, '/wird'];

export function visibleLinks(links, role) {
  if (role !== 'student') return links;
  return links.filter((l) => !STUDENT_HIDDEN_PATHS.some((p) => l.to === p || l.to.startsWith(p + '/')));
}

const PATHS = {
  mushaf: (
    <>
      <rect x="5" y="3.6" width="14" height="16.8" rx="2" />
      <path d="M9 3.6v16.8" />
      <path d="M12.4 8.6h3.4M12.4 12h3.4" />
    </>
  ),
  tafsir: (
    <>
      <rect x="5" y="3.6" width="14" height="16.8" rx="2" />
      <path d="M8.6 8.4h6.8M8.6 11.8h6.8M8.6 15.2h4" />
    </>
  ),
  headset: (
    <>
      <path d="M4 13.5v-1.5a8 8 0 0116 0v1.5" />
      <rect x="2.6" y="13" width="4.2" height="6.2" rx="1.7" />
      <rect x="17.2" y="13" width="4.2" height="6.2" rx="1.7" />
      <path d="M19.3 19.2v.6a2.3 2.3 0 01-2.3 2.3h-2.4" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3.1" />
      <path d="M3.4 19.4a5.7 5.7 0 0111.2 0" />
      <circle cx="17.2" cy="9.2" r="2.4" />
      <path d="M14.8 19.4a4.6 4.6 0 017.4-2.6" />
    </>
  ),
  beads: (
    <>
      <circle cx="12" cy="4.6" r="1.7" />
      <circle cx="6.6" cy="7.4" r="1.7" />
      <circle cx="17.4" cy="7.4" r="1.7" />
      <circle cx="4.2" cy="12.8" r="1.7" />
      <circle cx="19.8" cy="12.8" r="1.7" />
      <circle cx="6.8" cy="18.2" r="1.7" />
      <circle cx="17.2" cy="18.2" r="1.7" />
      <path d="M12 18.4v2.8" />
    </>
  ),
  tasbih: (
    <>
      <rect x="6.6" y="3.4" width="10.8" height="17.2" rx="3.2" />
      <circle cx="12" cy="9.4" r="2.7" />
      <path d="M9.6 15.8h4.8" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.6C10 5.1 7.5 4.6 4 4.8v13c3.5-.2 6 .3 8 1.8 2-1.5 4.5-2 8-1.8v-13c-3.5-.2-6 .3-8 1.8z" />
      <path d="M12 6.6v13" />
    </>
  ),
  leaf: (
    <>
      <path d="M20 4.2c-8.2 0-13 3.5-13 9a5 5 0 005 5c5.5 0 8-5 8-14z" />
      <path d="M7 20.2c1.5-4.2 4-7.2 8-9.2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.4V12l3.3 2" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M15.4 8.6l-2 4.8-4.8 2 2-4.8 4.8-2z" />
    </>
  ),
  /* the bottom bar and its sheet draw from the same set, so every item on the bar
     carries the same stroke and the same size as the section icons */
  home: (
    <>
      <path d="M3.8 10.6L12 4l8.2 6.6" />
      <path d="M6.4 9.6v9.2a1.2 1.2 0 001.2 1.2h8.8a1.2 1.2 0 001.2-1.2V9.6" />
      <path d="M9.8 20v-5h4.4v5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.6" y="5.6" width="16.8" height="14.8" rx="2.2" />
      <path d="M3.6 10h16.8M8.4 3.6v3.6M15.6 3.6v3.6" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19.6h16" />
      <path d="M7.2 16.2v-4.4M12 16.2V7.4M16.8 16.2v-6.6" />
    </>
  ),
  card: (
    <>
      <rect x="3.2" y="5.8" width="17.6" height="12.4" rx="2.4" />
      <path d="M3.2 9.8h17.6M6.8 14.2h3.2" />
    </>
  ),
  bell: (
    <>
      <path d="M6.4 16.6V11a5.6 5.6 0 0111.2 0v5.6l1.6 2.2H4.8z" />
      <path d="M10.2 20.4a1.9 1.9 0 003.6 0" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.4" r="3.6" />
      <path d="M5.2 19.8a6.8 6.8 0 0113.6 0" />
    </>
  ),
  money: (
    <>
      <rect x="2.8" y="6.6" width="18.4" height="10.8" rx="2.2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.2 12h.01M17.8 12h.01" />
    </>
  ),
  doc: (
    <>
      <path d="M6.6 3.6h6.8l4.2 4.2v12.2a1.4 1.4 0 01-1.4 1.4H6.6a1.4 1.4 0 01-1.4-1.4V5a1.4 1.4 0 011.4-1.4z" />
      <path d="M13.2 3.8v4.4h4.4" />
      <path d="M8.8 12.6h6.4M8.8 16h4.4" />
    </>
  ),
  pencil: (
    <>
      <path d="M16.4 4.6l3 3-9.4 9.4-3.8 1 1-3.8z" />
      <path d="M14.2 6.8l3 3" />
    </>
  ),
  more: (
    <>
      <circle cx="5.8" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="18.2" cy="12" r="1.5" />
    </>
  ),
};

export function SectionIcon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name] || null}
    </svg>
  );
}
