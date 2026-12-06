import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SECTION_LINKS, SectionIcon } from './components/Sections';

// The extra sections: a bar of its own under the header on a wide screen, and on a phone one
// horizontal row at the bottom (like the app's own bar) that closes on the X, an item, a swipe
// down or the phone back button.
const phoneQuery = () => window.matchMedia('(max-width: 767px)').matches;

// The seven sections live in one bar pinned at the top of every screen (SectionsRow), so a
// page that used to carry a wide-screen bar or a menu button renders nothing here now.
export default function NavMenu() {
  return null;
}
