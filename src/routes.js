import Home from './pages/Home';
import Story from './pages/Story';
import WeddingDay from './pages/WeddingDay';
import OurPeople from './pages/OurPeople';
import Gallery from './pages/Gallery';
import GuestGuide from './pages/GuestGuide';
import Rsvp from './pages/Rsvp';
import Pass from './pages/Pass';
import Admin from './pages/Admin';
import Door from './pages/Door';

/** One list drives the nav, the footer and the router. */
export const ROUTES = [
  { path: '/', nav: 'Home', title: 'Home', Component: Home },
  { path: '/story', nav: 'Our Story', title: 'Our Story', Component: Story },
  { path: '/wedding-day', nav: 'The Day', title: 'The Wedding Day', Component: WeddingDay },
  { path: '/our-people', nav: 'Our People', title: 'Our People', Component: OurPeople },
  { path: '/gallery', nav: 'Gallery', title: 'Gallery', Component: Gallery },
  { path: '/guest-guide', nav: 'Guest Guide', title: 'Guest Guide', Component: GuestGuide },
  { path: '/rsvp', nav: 'RSVP', title: 'RSVP', Component: Rsvp, cta: true },
  // Not in the menu or footer: guests arrive here from their pass link, the couple from their own bookmark.
  { path: '/pass', nav: 'My Pass', title: 'My Access Card', Component: Pass, hidden: true },
  { path: '/admin', nav: 'Guest List', title: 'Guest List', Component: Admin, hidden: true },
  // Entrance verification, for the couple's gate staff. Not in the menu or footer.
  { path: '/door', nav: 'Verify', title: 'Verify a Card', Component: Door, hidden: true },
];
export function routeFor(hash) {
  const path = (hash || '').replace(/^#/, '').split('?')[0] || '/';
  return ROUTES.find((r) => r.path === path) || ROUTES[0];
}
