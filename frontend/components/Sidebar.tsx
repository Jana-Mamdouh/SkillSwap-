'use client';
// Left navigation (replaces the old crowded top bar). Same links as before, grouped, with icons, an "active page"
// highlight, the current identity at the bottom and a slide-in menu on small screens. No feature logic here.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import UnreadBadge from '@/components/UnreadBadge';
import { getCurrentUserId, sessionLabel, clearSession, DEV_LOGIN_ENABLED } from '@/lib/api';

type Item = { href: string; label: string; icon: string; also?: string[] };
type Group = { title: string; items: Item[] };

// Feather-style icon shapes (24x24, stroke only)
const ICONS: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2.2.6 3.5 2.5 3.5 6"/>',
  inbox: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  star: '<path d="M12 3l2.8 5.9 6.2.9-4.5 4.4 1.1 6.3L12 17.5 6.4 20.5l1.1-6.3L3 9.8l6.2-.9z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z"/>',
  book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5"/>',
  chat: '<path d="M21 12a8 8 0 01-8 8H4l2-3.2A8 8 0 1121 12z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
};

const GROUPS: Group[] = [
  { title: 'Reputation', items: [ {href:'/submit-review',label:'Submit Review',icon:'star'}, {href:'/reputation-profile',label:'Reputation Profile',icon:'user'}, {href:'/reputation-guide',label:'Badges Guide',icon:'info'}, {href:'/top-mentors',label:'Top Mentors',icon:'trend'} ] },
  { title: 'Skills', items: [
    { href: '/explore-skills', label: 'Explore', icon: 'search', also: ['/skills'] },
    { href: '/manage-my-skills', label: 'Manage My Skills', icon: 'grid' },
    { href: '/manage-categories', label: 'Categories', icon: 'folder' },
    { href: '/skill-categories-guide', label: 'Categories Guide', icon: 'info' },
  ] },
  { title: 'Exchange', items: [
    { href: '/my-matches', label: 'My Matches', icon: 'users' },
    { href: '/exchange-requests', label: 'Exchange Requests', icon: 'inbox' },
    { href: '/recommended-skills', label: 'Recommended', icon: 'star' },
    { href: '/how-matching-works', label: 'How Matching Works', icon: 'info' },
  ] },
  { title: 'Communication', items: [
    { href: '/live-chat', label: 'Live Chat', icon: 'chat' },
    { href: '/conversations', label: 'My Conversations', icon: 'inbox' },
    { href: '/community-discussions', label: 'Community', icon: 'globe' },
    { href: '/communication-guidelines', label: 'Chat Guidelines', icon: 'info' },
  ] },
  { title: 'Sessions', items: [
    { href: '/book-session', label: 'Book a Session', icon: 'calendar', also: ['/sessions'] },
    { href: '/featured-sessions', label: 'Featured Sessions', icon: 'star' },
    { href: '/booking-guide', label: 'Booking Guide', icon: 'book' },
  ] },
  { title: 'Learning', items: [
    { href: '/learning-dashboard', label: 'My Learning', icon: 'target', also: ['/learning-goals'] },
    { href: '/popular-goals', label: 'Popular Goals', icon: 'trend' },
    { href: '/learning-tips', label: 'Learning Tips', icon: 'bulb' },
  ] },
];

function Icon({ name }: { name: string }) {
  return <svg className="ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

export default function Sidebar() {
  const pathname = usePathname() || '';
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState('');
  useEffect(() => { setMe(sessionLabel()); }, [pathname]);
  useEffect(() => { setOpen(false); }, [pathname]);

  const active = (it: Item) => [it.href, ...(it.also ?? [])].some((p) => pathname === p || pathname.startsWith(p + '/'));

  return (
    <>
      <header className="topbar">
        <Link href="/explore-skills" className="brand"><span className="logo">S</span>SkillSwap</Link>
        <button className="menu-btn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
      </header>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <Link href="/explore-skills" className="brand"><span className="logo">S</span>
          <span>SkillSwap<small>Exchange skills, not money</small></span>
        </Link>
        <nav aria-label="Main navigation">
          {GROUPS.map((g) => (
            <div className="nav-group" key={g.title}>
              <div className="group">{g.title}</div>
              {g.items.map((it) => (
                <Link key={it.href} href={it.href} className={`nav-link${active(it) ? ' active' : ''}`} aria-current={active(it) ? 'page' : undefined}>
                  <Icon name={it.icon} />{it.label}
                  {/* unread messages (Person 4); key = load it again when another user signs in */}
                  {it.href === '/live-chat' && me && <UnreadBadge key={me} />}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        {me ? <div className="who"><span className="avatar"><Icon name="user" /></span><span><small>Signed in as</small><b>{me}</b><button className="signout" onClick={()=>{clearSession();location.assign('/login')}}>Sign out</button></span></div> : <Link href="/login" className="who"><span className="avatar"><Icon name="user" /></span><span><b>Log in</b><em>Create an account</em></span></Link>}
        {DEV_LOGIN_ENABLED && <Link href="/dev-login" className="nav-link">Developer identity</Link>}
      </aside>
    </>
  );
}
