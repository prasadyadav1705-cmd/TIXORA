import { useState } from 'react';
import {
  Menu,
  X,
  Ticket,
  Compass,
  LayoutDashboard,
  ShieldCheck,
  PlusCircle,
  Users,
  Calendar,
  LogOut,
  Sun,
  Moon,
  Zap,
} from 'lucide-react';
import { User } from '../types';

export type PageRoute =
  | 'home'
  | 'explore'
  | 'categories'
  | 'details'
  | 'bookings'
  | 'dashboard'
  | 'organiser'
  | 'create-event'
  | 'my-events'
  | 'admin'
  | 'admin-events'
  | 'admin-users'
  | 'about'
  | 'login'
  | 'signup';

interface NavbarProps {
  user: User | null;
  route: PageRoute;
  activeHoldCount: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenTester: () => void;
  onNavigate: (route: PageRoute) => void;
  onLogout: () => void;
}

export function Navbar({
  user,
  route,
  activeHoldCount,
  theme,
  onToggleTheme,
  onOpenTester,
  onNavigate,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (r: PageRoute) => {
    setMobileOpen(false);
    onNavigate(r);
  };

  const renderRoleLinks = (isMobile = false) => {
    const cls = (r: PageRoute) => `nav-link ${route === r ? 'active' : ''}`;
    if (!user) {
      return (
        <>
          <button type="button" className={cls('home')} onClick={() => go('home')}>Home</button>
          <button type="button" className={cls('explore')} onClick={() => go('explore')}>
            <Compass size={15} /> Explore Events
          </button>
          <button type="button" className={cls('categories')} onClick={() => go('categories')}>Categories</button>
          <button type="button" className={cls('about')} onClick={() => go('about')}>About Us</button>
        </>
      );
    }

    if (user.role === 'ADMIN') {
      return (
        <>
          <button type="button" className={cls('home')} onClick={() => go('home')}>Home</button>
          <button type="button" className={cls('explore')} onClick={() => go('explore')}>Explore Events</button>
          <button type="button" className={cls('categories')} onClick={() => go('categories')}>Categories</button>
          <button type="button" className={cls('admin')} onClick={() => go('admin')}>
            <ShieldCheck size={15} /> Admin Dashboard
          </button>
          <button type="button" className={cls('admin-events')} onClick={() => go('admin-events')}>
            <Calendar size={15} /> Manage Events
          </button>
          <button type="button" className={cls('admin-users')} onClick={() => go('admin-users')}>
            <Users size={15} /> Manage Users
          </button>
          {isMobile && (
            <button type="button" className={cls('bookings')} onClick={() => go('bookings')}>
              My Bookings {activeHoldCount > 0 ? `(${activeHoldCount})` : ''}
            </button>
          )}
        </>
      );
    }

    if (user.role === 'ORGANISER') {
      return (
        <>
          <button type="button" className={cls('home')} onClick={() => go('home')}>Home</button>
          <button type="button" className={cls('explore')} onClick={() => go('explore')}>Explore Events</button>
          <button type="button" className={cls('categories')} onClick={() => go('categories')}>Categories</button>
          <button type="button" className={cls('organiser')} onClick={() => go('organiser')}>
            <LayoutDashboard size={15} /> Organiser Dashboard
          </button>
          <button type="button" className={cls('create-event')} onClick={() => go('create-event')}>
            <PlusCircle size={15} /> Create Event
          </button>
          <button type="button" className={cls('my-events')} onClick={() => go('my-events')}>
            My Events
          </button>
          <button type="button" className={cls('bookings')} onClick={() => go('bookings')}>
            <Ticket size={15} /> My Bookings
            {activeHoldCount > 0 && <span className="pill">{activeHoldCount}</span>}
          </button>
        </>
      );
    }

    // USER
    return (
      <>
        <button type="button" className={cls('home')} onClick={() => go('home')}>Home</button>
        <button type="button" className={cls('explore')} onClick={() => go('explore')}>
          <Compass size={15} /> Explore Events
        </button>
        <button type="button" className={cls('categories')} onClick={() => go('categories')}>Categories</button>
        <button type="button" className={cls('bookings')} onClick={() => go('bookings')}>
          <Ticket size={15} /> My Bookings
          {activeHoldCount > 0 && <span className="pill">{activeHoldCount}</span>}
        </button>
        <button type="button" className={cls('dashboard')} onClick={() => go('dashboard')}>
          <LayoutDashboard size={15} /> Dashboard
        </button>
      </>
    );
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <button className="brand" onClick={() => go('home')} type="button">
          <span className="brand-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 64 64" fill="none">
              <path d="M16 18h32v8H36v24h-8V26H16v-8z" fill="#ffffff" />
              <circle cx="46" cy="44" r="5" fill="#38bdf8" />
            </svg>
          </span>
          <div>
            <h1 className="brand-title">TIXORA</h1>
            <p className="brand-tag">Every Seat. Every Moment.</p>
          </div>
        </button>

        <nav className="nav-links" aria-label="Main navigation">
          {renderRoleLinks(false)}
        </nav>

        <div className="nav-actions nav-actions-desktop">
          <button
            type="button"
            className="btn btn-glass btn-sm"
            onClick={onOpenTester}
            title="Live G1-G5 Concurrency & Gate Tester"
          >
            <Zap size={14} color="#10b981" /> Tester
          </button>
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to bright mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to Bright Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun size={17} color="#fbbf24" /> : <Moon size={17} color="#6366f1" />}
          </button>
          {user ? (
            <>
              <span className="badge badge-violet">{user.role}</span>
              <button className="btn btn-glass btn-sm" onClick={onLogout} type="button">
                <LogOut size={14} /> Log out
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-glass btn-sm" onClick={() => go('login')} type="button">
                Sign In
              </button>
              <button className="btn btn-gradient btn-sm" onClick={() => go('signup')} type="button">
                Get Started
              </button>
            </>
          )}
        </div>

        <button
          className="mobile-menu-btn"
          type="button"
          aria-label="Toggle menu"
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="mobile-drawer">
          <button className="nav-link" onClick={() => { setMobileOpen(false); onOpenTester(); }} type="button">
            <Zap size={15} color="#10b981" /> Live G1–G5 Tester
          </button>
          <button className="nav-link" onClick={onToggleTheme} type="button">
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            {theme === 'dark' ? 'Switch to Bright Mode' : 'Switch to Dark Mode'}
          </button>
          {renderRoleLinks(true)}
          {user ? (
            <button className="btn btn-danger btn-sm" onClick={onLogout} type="button">Log out</button>
          ) : (
            <div className="grid-2">
              <button className="btn btn-glass btn-sm" onClick={() => go('login')} type="button">Login</button>
              <button className="btn btn-gradient btn-sm" onClick={() => go('signup')} type="button">Sign Up</button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
