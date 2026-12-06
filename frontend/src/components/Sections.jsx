// The seven extra sections, one list and one icon set for every layout: the phone row, the
// wide-screen bar and the menu panel all render these, so the same item always carries the
// same glyph. The icons are inline SVG, not emoji, so they look the same on every machine.
export const SECTION_LINKS = [
  { to: '/reciters', label: 'القراء', icon: 'headset' },
  { to: '/teachers', label: 'المعلمون', icon: 'people' },
  { to: '/adhkar', label: 'الأذكار', icon: 'beads' },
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
];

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
