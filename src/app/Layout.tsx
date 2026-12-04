import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import NotificationBell from '../modules/notifications/ui/NotificationBell';
import StudentBell from '../modules/notifications/ui/StudentBell';
import { Archive, Bell, MessageCircle, UserRound, Box, CalendarClock, CalendarDays, ClipboardList, LayoutGrid, LogOut, Menu, PanelLeftClose, PanelLeftOpen, QrCode, Users, X } from 'lucide-react';
import { Crest, useExclusive } from '../shared/ui/ui';
import IntroSplash from './IntroSplash';
import WelcomeExperience from './WelcomeExperience';
import TopBar from './TopBar';
import { useAuth } from '../modules/auth/hooks/auth';
import { authRepo } from '../modules/auth/data/repository';
import type { Role } from '../shared/data/types';

const COLLAPSED_KEY = 'comlab-sidebar-collapsed';

const NAV: { to: string; label: string; icon: typeof Box; roles: Role[] }[] = [
  { to: '/', label: 'Overview', icon: LayoutGrid, roles: ['admin', 'staff', 'teacher', 'student'] },
  { to: '/labs', label: 'Labs', icon: Box, roles: ['admin', 'staff', 'teacher', 'student'] },
  { to: '/reservations', label: 'Reservations', icon: ClipboardList, roles: ['admin', 'staff', 'teacher', 'student'] },
  { to: '/schedule', label: 'Class schedule', icon: CalendarClock, roles: ['admin', 'staff', 'teacher', 'student'] },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, roles: ['admin', 'staff', 'teacher', 'student'] },
  { to: '/people/teachers', label: 'People', icon: Users, roles: ['admin'] },
  { to: '/inbox', label: 'Notifications', icon: Bell, roles: ['admin', 'staff', 'student'] },
  { to: '/qr', label: 'PC QR codes', icon: QrCode, roles: ['admin', 'staff'] },
  { to: '/archive', label: 'Archive', icon: Archive, roles: ['admin'] },
];

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-1">
      <span data-intro-target className="inline-flex shrink-0 rounded-full"><Crest size={40} /></span>
      <div className={compact ? 'sr-only' : 'min-w-0 leading-tight'}>
        <p className="text-[17px] font-bold tracking-tight text-white">ComLab Monitor</p>
        <p className="text-[11px] text-blue-200">St. Mary's College of Bansalan</p>
      </div>
    </div>
  );
}

export default function Layout() {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  // Desktop sidebar can collapse to an icon rail (remembered per device).
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch { return false; } });
  const toggleCollapsed = () => {
    setCollapsed(!collapsed);
    try { localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1'); } catch { /* private mode */ }
  };
  const { pathname } = useLocation();
  const isLabs = pathname.startsWith('/labs');

  useEffect(() => setOpen(false), [pathname]);
  useExclusive(open, () => setOpen(false));

  if (!profile) return null;

  // Left sidebar menu (all pages, Labs included); `compact` = the collapsed icon rail
  const nav = (compact: boolean) => (
    <nav className="menu-enter mt-8 grid gap-1">
      <p className={compact ? 'sr-only' : 'mb-1 px-3 text-[11px] font-medium text-blue-200/80'}>Menu</p>
      {NAV.filter((n) => n.roles.includes(profile.role)).map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === '/'} title={compact ? label : undefined} aria-label={compact ? label : undefined}
          className={({ isActive }) => `flex items-center gap-3 rounded-xl py-2.5 text-sm font-medium transition-colors ${compact ? 'justify-center px-0' : 'px-3'} ${
            isActive || (to.startsWith('/people') && pathname.startsWith('/people'))
              ? 'bg-white text-rail shadow-sm' : 'text-blue-100 hover:bg-white/10 hover:text-white'}`}>
          <Icon size={18} strokeWidth={1.75} className="shrink-0" />{!compact && label}
        </NavLink>
      ))}
    </nav>
  );

  const sidebarBody = (
    <>
      <Brand compact={collapsed} />
      <button onClick={toggleCollapsed} aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} title={collapsed ? 'Expand menu' : 'Collapse menu'}
        className={`mt-4 flex items-center gap-2 rounded-lg py-1.5 text-xs font-medium text-blue-200 hover:bg-white/10 hover:text-white ${collapsed ? 'justify-center' : 'px-3'}`}>
        {collapsed ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={16} />Collapse menu</>}
      </button>
      {nav(collapsed)}
      <UserBox compact={collapsed} />
    </>
  );
  const sidebarSize = collapsed ? 'w-[4.5rem] px-2.5 py-4' : 'w-64 p-4';
  const mobileMenu = open && (
    <div className="fixed inset-0 z-40 md:hidden">
      <div className="fade-in absolute inset-0 bg-rail/60" onClick={() => setOpen(false)} />
      <aside className="drawer-in absolute inset-y-0 left-0 flex w-64 flex-col navy-weave p-4">
        <div className="flex items-center justify-between"><Brand />
          <button onClick={() => setOpen(false)} aria-label="Close menu" className="text-slate-300"><X /></button></div>
        {nav(false)}
        {/* phones: the top-bar tabs are hidden, so they live in the menu */}
        <div className="mt-1 grid gap-1">
          {([['/messages', 'Messages', MessageCircle], ['/profile', 'Profile', UserRound]] as const).map(([to, label, Icon]) => (
            <NavLink key={to} to={to} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-white text-rail' : 'text-blue-100 hover:bg-white/10'}`}>
              <Icon size={18} strokeWidth={1.75} />{label}
            </NavLink>
          ))}
        </div>
        <UserBox />
      </aside>
    </div>
  );
  const bells = <>
    {(profile.role === 'admin' || profile.role === 'staff') && <NotificationBell />}
    {profile.role === 'student' && <StudentBell />}
  </>;

  // Labs: the 3D view / floor plan fills the whole window and the sidebar floats inside it.
  if (isLabs) {
    return (
      <div className="relative h-dvh w-full overflow-hidden labs-bg"
        style={{ '--labs-left': collapsed ? '6rem' : '17.5rem' } as React.CSSProperties}>
        <IntroSplash />
        <main className="absolute inset-0"><Outlet /></main>
        <aside data-desktop-sidebar={collapsed ? 'collapsed' : 'expanded'} className={`absolute bottom-3 left-3 top-3 z-30 hidden flex-col rounded-2xl navy-weave shadow-2xl transition-[width] duration-400 md:flex ${sidebarSize}`}>
          {sidebarBody}
        </aside>
        <button className="absolute left-3 top-4 z-30 grid h-10 w-10 place-items-center rounded-xl navy-weave text-white shadow-lg md:hidden"
          onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
        <div className="pointer-events-none absolute right-4 top-4 z-30 flex items-center gap-2">
          {authRepo.demo && <span className="pointer-events-auto hidden rounded-xl border border-amber-200 bg-amber-100/90 px-2.5 py-1 text-xs font-medium text-amber-900 shadow-sm sm:inline">Demo mode</span>}
          {bells}
        </div>
        {mobileMenu}
      </div>
    );
  }

  return (
    <div className="flex min-h-full gap-3 p-0 md:p-3">
      {pathname === '/' ? <WelcomeExperience key={profile.id} profileId={profile.id} role={profile.role} /> : <IntroSplash />}
      <aside data-desktop-sidebar={collapsed ? 'collapsed' : 'expanded'} className={`sticky top-3 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col rounded-2xl navy-weave shadow-lg transition-[width] duration-400 md:flex print:hidden! ${sidebarSize}`}>
        {sidebarBody}
      </aside>

      {mobileMenu}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 flex min-h-16 items-center gap-3 bg-chalk/90 px-4 py-2 backdrop-blur md:static md:bg-transparent md:px-6 md:backdrop-blur-none xl:px-8 print:hidden">
          <TopBar role={profile.role} bells={bells} pages={NAV.filter((n) => n.roles.includes(profile.role))}
            start={<>
              <button className="md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></button>
              {authRepo.demo && <span className="hidden rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 2xl:inline">Demo mode</span>}
            </>} />
        </div>
        {/* full width; each page replays its entrance (key = path) */}
        <main key={pathname} className="page-enter w-full flex-1 px-4 py-5 md:px-6 xl:px-8"><Outlet /></main>
      </div>
    </div>
  );
}

function UserBox({ compact = false }: { compact?: boolean }) {
  const { profile } = useAuth();
  if (!profile) return null;
  if (compact) {
    return (
      <div className="mt-auto grid justify-items-center gap-2" title={`${profile.full_name} · ${profile.role}`}>
        <NavLink to="/profile" className="grid h-9 w-9 place-items-center rounded-full bg-white text-sm font-semibold text-rail hover:ring-2 hover:ring-white/40" title="Your profile">
          {profile.full_name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
        </NavLink>
        <button onClick={() => authRepo.signOut()} aria-label="Sign out" title="Sign out" className="rounded-lg p-1.5 text-blue-200 hover:bg-white/15 hover:text-white"><LogOut size={18} /></button>
      </div>
    );
  }
  return (
    <div className="mt-auto flex items-center gap-3 rounded-xl bg-white/10 p-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-sm font-semibold text-rail">
        {profile.full_name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
      </span>
      <NavLink to="/profile" className="min-w-0 flex-1 rounded-lg hover:underline" title="Your profile">
        <p className="truncate text-sm font-medium text-white">{profile.full_name}</p>
        <p className="text-xs capitalize text-blue-200">{profile.role}</p>
      </NavLink>
      <button onClick={() => authRepo.signOut()} aria-label="Sign out" className="rounded-lg p-1.5 text-blue-200 hover:bg-white/15 hover:text-white"><LogOut size={18} /></button>
    </div>
  );
}
