import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Sparkles, Compass, ArrowRight, RefreshCw, ShieldCheck, Clock, Repeat, Star, Music, Trophy, Cpu, Wrench, Mic, Bus, Film } from 'lucide-react';
import { apiFetch, ApiError } from './api';
import { BookingItem, EventItem, HoldItem, User, UserRole, UserStatus } from './types';
import { Navbar, PageRoute } from './components/Navbar';
import { EventCard } from './components/EventCard';
import { EventDetails } from './components/EventDetails';
import { MyBookings } from './components/MyBookings';
import { UserDashboard } from './components/UserDashboard';
import { OrganiserDashboard, EventPayload } from './components/OrganiserDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthView } from './components/AuthView';
import { AboutSection } from './components/AboutSection';
import { QrPaymentModal } from './components/QrPaymentModal';
import { TesterDrawer } from './components/TesterDrawer';
import { EVENT_CATEGORIES, EVENT_CITIES, HERO_BG_IMAGE } from './utils/eventMedia';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function App() {
  const [token, setToken] = useState<string>(
    () => localStorage.getItem('tixora_token') || localStorage.getItem('seatlock_token') || ''
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('tixora_theme') === 'light' ? 'light' : 'dark'
  );
  const [user, setUser] = useState<User | null>(null);
  const [route, setRoute] = useState<PageRoute>('home');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('All Cities');
  const [searchQuery, setSearchQuery] = useState('');
  const [testerOpen, setTesterOpen] = useState(false);

  const [holds, setHolds] = useState<HoldItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);

  const [selectedSeatsMap, setSelectedSeatsMap] = useState<Record<string, number[]>>({});
  const [detailedEvent, setDetailedEvent] = useState<EventItem | null>(null);
  const [qrHold, setQrHold] = useState<HoldItem | null>(null);
  const [googleDemoOpen, setGoogleDemoOpen] = useState(false);
  const [googleDemoEmail, setGoogleDemoEmail] = useState('google.user@gmail.com');
  const [googleDemoName, setGoogleDemoName] = useState('Google User');
  const [ttlInputs, setTtlInputs] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reconcileResult, setReconcileResult] = useState<Record<string, string>>({});
  const [eventAttendees, setEventAttendees] = useState<Record<string, BookingItem[]>>({});

  // Admin state
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [adminBookings, setAdminBookings] = useState<BookingItem[]>([]);

  const confirmKeysRef = useRef<Record<string, string>>({});

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('tixora_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleLogout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore
    }
    localStorage.removeItem('tixora_token');
    localStorage.removeItem('seatlock_token');
    setToken('');
    setUser(null);
    setEvents([]);
    setHolds([]);
    setBookings([]);
    setAdminUsers([]);
    setAdminBookings([]);
    setSelectedEventId(null);
    setRoute('home');
  }, []);

  const loadEvents = useCallback(
    async (showLoader = false, cat = categoryFilter, city = cityFilter, q = searchQuery) => {
      if (!token) return;
      if (showLoader) setEventsLoading(true);
      try {
        const params = new URLSearchParams();
        if (cat && cat !== 'All') params.set('category', cat);
        if (city && city !== 'All Cities') params.set('city', city);
        if (q.trim()) params.set('q', q.trim());
        const qs = params.toString() ? `?${params.toString()}` : '';
        const data = await apiFetch<{ events: EventItem[] }>(`/api/events${qs}`, {}, token);
        setEvents(data.events || []);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
        } else if (err instanceof Error) {
          showToast(err.message, 'error');
        }
      } finally {
        if (showLoader) setEventsLoading(false);
      }
    },
    [token, categoryFilter, cityFilter, searchQuery, handleLogout, showToast]
  );

  const loadMyBookings = useCallback(
    async (silent = false) => {
      if (!token) return;
      try {
        const data = await apiFetch<{ holds: HoldItem[]; bookings: BookingItem[] }>(
          '/api/my-bookings',
          {},
          token
        );
        setHolds(data.holds || []);
        setBookings(data.bookings || []);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
        } else if (!silent && err instanceof Error) {
          showToast(err.message, 'error');
        }
      }
    },
    [token, handleLogout, showToast]
  );

  const loadAdminData = useCallback(async () => {
    if (!token || user?.role !== 'ADMIN') return;
    try {
      const [uRes, bRes] = await Promise.all([
        apiFetch<{ users: User[] }>('/api/admin/users', {}, token),
        apiFetch<{ bookings: BookingItem[] }>('/api/admin/bookings', {}, token),
      ]);
      setAdminUsers(uRes.users || []);
      setAdminBookings(bRes.bookings || []);
    } catch (err) {
      if (err instanceof Error) showToast(err.message, 'error');
    }
  }, [token, user?.role, showToast]);

  // Handle Google OAuth redirect (#google_token=... or ?auth_error=...)
  useEffect(() => {
    const hash = window.location.hash || '';
    if (hash.startsWith('#google_token=')) {
      const gToken = decodeURIComponent(hash.slice('#google_token='.length));
      if (gToken) {
        localStorage.setItem('tixora_token', gToken);
        setToken(gToken);
        window.history.replaceState({}, document.title, window.location.pathname);
        setRoute('explore');
        showToast('Signed in with Google!', 'success');
      }
    }
    const params = new URLSearchParams(window.location.search);
    const errParam = params.get('auth_error');
    if (errParam) {
      setAuthError(errParam);
      setRoute('login');
      showToast(errParam, 'error');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [showToast]);

  // Boot session check
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiFetch<{ user: User }>('/api/auth/me', {}, token || undefined);
        if (active) setUser(data.user);
      } catch {
        if (active && token) {
          localStorage.removeItem('tixora_token');
          localStorage.removeItem('seatlock_token');
          setToken('');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  // Load real DB events & bookings when signed in + when category/city/search changes
  useEffect(() => {
    if (!user) return;
    loadEvents(true, categoryFilter, cityFilter, searchQuery);
  }, [user, categoryFilter, cityFilter, searchQuery, loadEvents]);

  useEffect(() => {
    if (!user) return;
    loadMyBookings(true);
    if (user.role === 'ADMIN') loadAdminData();
    const poll = setInterval(() => {
      loadEvents(false, categoryFilter, cityFilter, searchQuery);
      loadMyBookings(true);
    }, 5000);
    return () => clearInterval(poll);
  }, [user, categoryFilter, cityFilter, searchQuery, loadEvents, loadMyBookings, loadAdminData]);

  // 1s countdown ticker
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const activeHolds = useMemo(() => holds.filter((h) => h.status === 'ACTIVE'), [holds]);
  const featuredEvents = useMemo(() => events.slice(0, 3), [events]);
  const upcomingEvents = useMemo(() => events.slice(0, 3), [events]);
  const popularEvents = useMemo(
    () =>
      [...events]
        .sort((a, b) => b.confirmed_bookings + b.active_holds - (a.confirmed_bookings + a.active_holds))
        .slice(0, 3),
    [events]
  );
  const myOrganisedEvents = useMemo(
    () => (user ? events.filter((e) => e.organizer_id === user.id) : []),
    [events, user]
  );
  const selectedEvent = useMemo(
    () =>
      detailedEvent && detailedEvent.id === selectedEventId
        ? detailedEvent
        : events.find((e) => e.id === selectedEventId) || null,
    [detailedEvent, events, selectedEventId]
  );

  const loadEventDetails = useCallback(
    async (eventId: string) => {
      if (!token) return;
      try {
        const res = await apiFetch<{ event: EventItem }>(`/api/events/${eventId}`, {}, token);
        setDetailedEvent(res.event);
      } catch (_) {
        // ignore
      }
    },
    [token]
  );

  useEffect(() => {
    if (route === 'details' && selectedEventId && user) {
      loadEventDetails(selectedEventId);
    }
  }, [route, selectedEventId, user, loadEventDetails]);
  const activeHoldForSelected = useMemo(
    () => (selectedEvent ? activeHolds.find((h) => h.event_id === selectedEvent.id) : undefined),
    [activeHolds, selectedEvent]
  );

  function navigateTo(next: PageRoute) {
    setAuthError('');
    if (!user && next !== 'home' && next !== 'about' && next !== 'login' && next !== 'signup') {
      showToast('Please sign in to access live events and reservations.', 'info');
      setRoute('login');
      return;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleGoogleLogin() {
    setAuthError('');
    try {
      const status = await apiFetch<{ configured: boolean; demoEnabled?: boolean }>('/api/auth/google/status');
      if (status.configured) {
        window.location.href = '/api/auth/google';
        return;
      }
      if (status.demoEnabled) {
        setGoogleDemoOpen(true);
        return;
      }
      const msg = 'Google Sign-In requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment variables.';
      setAuthError(msg);
      showToast(msg, 'error');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start Google Sign-In';
      setAuthError(msg);
      showToast(msg, 'error');
    }
  }

  async function submitGoogleDemo(e: FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const data = await apiFetch<{ user: User; token: string }>('/api/auth/google/demo', {
        method: 'POST',
        body: JSON.stringify({ email: googleDemoEmail, name: googleDemoName }),
      });
      localStorage.setItem('tixora_token', data.token);
      setToken(data.token);
      setUser(data.user);
      setGoogleDemoOpen(false);
      setRoute('explore');
      showToast(`Signed in with Google as ${data.user.name}!`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed';
      setAuthError(msg);
      showToast(msg, 'error');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogin(emailRaw: string, password: string, remember: boolean) {
    setAuthError('');
    const email = emailRaw.trim();
    if (!email || !password) {
      return setAuthError('Please enter both your email address and password.');
    }
    if (!EMAIL_REGEX.test(email)) {
      return setAuthError('Please enter a valid email address.');
    }
    setAuthLoading(true);
    try {
      const data = await apiFetch<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (remember) {
        localStorage.setItem('tixora_token', data.token);
      }
      setToken(data.token);
      setUser(data.user);
      if (data.user.role === 'ADMIN') setRoute('admin');
      else if (data.user.role === 'ORGANISER') setRoute('organiser');
      else setRoute('explore');
      showToast(`Welcome back, ${data.user.name}!`, 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignup(payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    role: 'USER' | 'ORGANISER';
  }) {
    setAuthError('');
    const name = payload.name.trim();
    const email = payload.email.trim();
    if (!name || !email || !payload.password || !payload.confirmPassword) {
      return setAuthError('All registration fields are required.');
    }
    if (!EMAIL_REGEX.test(email)) {
      return setAuthError('Please enter a valid email address.');
    }
    if (payload.password.length < 6) {
      return setAuthError('Password must be at least 6 characters.');
    }
    if (payload.password !== payload.confirmPassword) {
      return setAuthError('Passwords do not match.');
    }
    setAuthLoading(true);
    try {
      const data = await apiFetch<{ user: User; token: string }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password: payload.password,
          confirmPassword: payload.confirmPassword,
          role: payload.role,
        }),
      });
      localStorage.setItem('tixora_token', data.token);
      setToken(data.token);
      setUser(data.user);
      setRoute(data.user.role === 'ORGANISER' ? 'organiser' : 'explore');
      showToast(`Account created! Welcome to TIXORA, ${data.user.name}.`, 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleCreateEvent(payload: EventPayload) {
    try {
      const res = await apiFetch<{ event: EventItem }>(
        '/api/events',
        { method: 'POST', body: JSON.stringify(payload) },
        token
      );
      showToast('Event published to TIXORA!', 'success');
      setCategoryFilter('All');
      setSearchQuery('');
      await loadEvents(false, 'All', '');
      setSelectedEventId(res.event.id);
      setRoute('details');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create event', 'error');
    }
  }

  async function handleUpdateEvent(eventId: string, payload: Partial<EventPayload>) {
    try {
      await apiFetch(`/api/events/${eventId}`, { method: 'PUT', body: JSON.stringify(payload) }, token);
      showToast('Event updated!', 'success');
      await loadEvents(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update event', 'error');
    }
  }

  async function handleDeleteEvent(eventId: string) {
    try {
      await apiFetch(`/api/events/${eventId}`, { method: 'DELETE' }, token);
      showToast('Event deleted.', 'info');
      await loadEvents(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete event', 'error');
    }
  }

  async function handleLoadAttendees(eventId: string) {
    try {
      const res = await apiFetch<{ bookings: BookingItem[] }>(`/api/events/${eventId}/bookings`, {}, token);
      setEventAttendees((p) => ({ ...p, [eventId]: res.bookings || [] }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load attendees', 'error');
    }
  }

  async function handleChangeUserRole(userId: string, role: UserRole) {
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }, token);
      showToast(`User role updated to ${role}.`, 'success');
      await loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update role', 'error');
    }
  }

  async function handleChangeUserStatus(userId: string, status: UserStatus) {
    try {
      await apiFetch(`/api/admin/users/${userId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, token);
      showToast(`User status updated to ${status}.`, 'info');
      await loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  }

  async function placeHold(eventId: string) {
    const seatNumbers = selectedSeatsMap[eventId] || [];
    if (seatNumbers.length === 0) {
      showToast('Please select at least one available seat first.', 'error');
      return;
    }
    const ttlSeconds = ttlInputs[eventId] || 120;
    setBusyId(eventId);
    try {
      const res = await apiFetch<{ hold: HoldItem; event: EventItem }>(
        '/api/holds',
        { method: 'POST', body: JSON.stringify({ eventId, seatNumbers, ttlSeconds }) },
        token
      );
      setSelectedSeatsMap((p) => ({ ...p, [eventId]: [] }));
      showToast(
        `Held Seat(s) #${seatNumbers.join(', #')} for ${ttlSeconds}s! Complete QR payment to lock permanently.`,
        'success'
      );
      setQrHold(res.hold);
      await Promise.all([loadEvents(false), loadEventDetails(eventId), loadMyBookings(true)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not place hold', 'error');
      await Promise.all([loadEvents(false), loadEventDetails(eventId)]);
    } finally {
      setBusyId(null);
    }
  }

  async function confirmHold(holdId: string, paymentMethod = 'QR', paymentRef?: string) {
    setBusyId(holdId);
    try {
      if (!confirmKeysRef.current[holdId]) {
        confirmKeysRef.current[holdId] = crypto.randomUUID();
      }
      await apiFetch(
        `/api/holds/${holdId}/confirm`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': confirmKeysRef.current[holdId] },
          body: JSON.stringify({ paymentMethod, paymentRef }),
        },
        token
      );
      setQrHold(null);
      showToast('Payment verified! Seats are now confirmed and locked.', 'success');
      await Promise.all([
        loadMyBookings(),
        loadEvents(false),
        selectedEventId ? loadEventDetails(selectedEventId) : Promise.resolve(),
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Confirmation failed', 'error');
      await loadMyBookings();
    } finally {
      setBusyId(null);
    }
  }

  async function cancelHold(holdId: string) {
    setBusyId(holdId);
    try {
      await apiFetch(`/api/holds/${holdId}/cancel`, { method: 'POST' }, token);
      showToast('Hold cancelled and seats released.', 'info');
      await Promise.all([loadMyBookings(), loadEvents(false)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancel failed', 'error');
      await loadMyBookings();
    } finally {
      setBusyId(null);
    }
  }

  async function cancelBooking(bookingId: string) {
    setBusyId(bookingId);
    try {
      await apiFetch(`/api/bookings/${bookingId}/cancel`, { method: 'POST' }, token);
      showToast('Booking cancelled and seats returned to inventory.', 'info');
      await Promise.all([loadMyBookings(), loadEvents(false)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancel failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function verifyReconcile(eventId: string) {
    try {
      const report = await apiFetch<{
        reconciled: boolean;
        available: number;
        active_holds: number;
        confirmed_bookings: number;
      }>(`/api/events/${eventId}/reconcile`, {}, token);
      setReconcileResult((p) => ({
        ...p,
        [eventId]: report.reconciled
          ? `Reconciled (Avail ${report.available} / Held ${report.active_holds} / Booked ${report.confirmed_bookings})`
          : 'Mismatch detected',
      }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reconciliation failed', 'error');
    }
  }

  function openEventDetails(eventId: string) {
    setSelectedEventId(eventId);
    setRoute('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      <Navbar
        user={user}
        route={route}
        activeHoldCount={activeHolds.length}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenTester={() => setTesterOpen(true)}
        onNavigate={navigateTo}
        onLogout={handleLogout}
      />

      <main className="container">
        <AnimatePresence mode="wait">
          {route === 'home' && (
            <motion.div
              key="home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <section className="hero-banner">
                <img src={HERO_BG_IMAGE} alt="Live Concert Crowd" className="hero-bg-img" />
                <div className="hero-overlay" />
                <div className="hero-content">
                  <span className="hero-badge">
                    <Sparkles size={14} /> TIXORA &middot; Every Seat. Every Moment.
                  </span>
                  <h2 className="hero-headline">
                    Discover Events. <span className="text-gradient">Reserve Your Moments.</span>
                  </h2>
                  <p className="hero-subtitle">
                    Smart Event Ticket Booking &amp; Reservation Platform. Powered by database-locked
                    concurrency, 120-second atomic holds, and idempotent ticket confirmation.
                  </p>

                  <div className="hero-search-row">
                    <input
                      type="search"
                      className="hero-search-input"
                      placeholder="Search events, artists, or venues (Hyderabad, Bengaluru, Chennai)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-gradient"
                      onClick={() => navigateTo('explore')}
                    >
                      <Search size={16} /> Find Seats
                    </button>
                  </div>

                  <div className="chip-row" style={{ marginBottom: 20 }}>
                    {EVENT_CITIES.map((city) => (
                      <button
                        key={city}
                        type="button"
                        className={`chip ${cityFilter === city ? 'active' : ''}`}
                        onClick={() => {
                          setCityFilter(city);
                          if (user) setRoute('explore');
                        }}
                      >
                        {city}
                      </button>
                    ))}
                  </div>

                  <div className="hero-cta-row">
                    <button
                      type="button"
                      className="btn btn-glass"
                      onClick={() => navigateTo(user ? 'categories' : 'signup')}
                    >
                      <Compass size={16} /> {user ? 'Browse Categories' : 'Get Started Free'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-glass"
                      onClick={() => navigateTo('about')}
                    >
                      Discover More <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              </section>

              {/* Explore Categories */}
              <section className="section-block">
                <div className="section-header">
                  <div>
                    <h2>Explore Categories</h2>
                    <p className="muted">Jump straight into live events across every experience.</p>
                  </div>
                </div>
                <div className="grid-3">
                  {[
                    { name: 'Movies', icon: Film },
                    { name: 'Music', icon: Music },
                    { name: 'Concert', icon: Sparkles },
                    { name: 'Sports', icon: Trophy },
                    { name: 'Technology', icon: Cpu },
                    { name: 'Workshops', icon: Wrench },
                    { name: 'Conferences', icon: Mic },
                    { name: 'Bus', icon: Bus },
                  ].map((c) => {
                    const Icon = c.icon;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        className="category-tile"
                        onClick={() => {
                          setCategoryFilter(c.name);
                          navigateTo('categories');
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 16 }}>
                          <Icon size={18} color="#a78bfa" /> {c.name}
                        </span>
                        <ArrowRight size={16} color="#9ca3c9" />
                      </button>
                    );
                  })}
                </div>
              </section>

              {user ? (
                <>
                  {featuredEvents.length > 0 && (
                    <section className="section-block">
                      <div className="section-header">
                        <div>
                          <h2>Featured Events</h2>
                          <p className="muted">Live capacity from the TIXORA database.</p>
                        </div>
                        <button
                          type="button"
                          className="btn btn-glass btn-sm"
                          onClick={() => navigateTo('explore')}
                        >
                          View All <ArrowRight size={14} />
                        </button>
                      </div>
                      <div className="events-grid">
                        {featuredEvents.map((ev) => (
                          <EventCard
                            key={ev.id}
                            event={ev}
                            tag="Featured"
                            onViewDetails={openEventDetails}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {upcomingEvents.length > 0 && (
                    <section className="section-block">
                      <div className="section-header">
                        <div>
                          <h2>Upcoming Events</h2>
                          <p className="muted">Reserve your seat before capacity fills.</p>
                        </div>
                      </div>
                      <div className="events-grid">
                        {upcomingEvents.map((ev) => (
                          <EventCard
                            key={`up-${ev.id}`}
                            event={ev}
                            tag="Upcoming"
                            onViewDetails={openEventDetails}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {popularEvents.length > 0 && (
                    <section className="section-block">
                      <div className="section-header">
                        <div>
                          <h2>Popular Events</h2>
                          <p className="muted">Most reserved seats across live venues.</p>
                        </div>
                      </div>
                      <div className="events-grid">
                        {popularEvents.map((ev) => (
                          <EventCard
                            key={`pop-${ev.id}`}
                            event={ev}
                            tag="Popular"
                            onViewDetails={openEventDetails}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </>
              ) : null}

              {/* How TIXORA Works */}
              <section className="section-block">
                <div className="section-header">
                  <div>
                    <h2>How TIXORA Works</h2>
                    <p className="muted">Three atomic steps from discovery to your digital ticket.</p>
                  </div>
                </div>
                <div className="grid-3">
                  <div className="glass-card">
                    <ShieldCheck size={22} color="#a78bfa" />
                    <h3 style={{ margin: '10px 0 6px' }}>1. Select &amp; Lock Seats</h3>
                    <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                      Choose your seats. Database row locks guarantee zero overselling under rush traffic.
                    </p>
                  </div>
                  <div className="glass-card">
                    <Clock size={22} color="#38bdf8" />
                    <h3 style={{ margin: '10px 0 6px' }}>2. 120-Second Hold</h3>
                    <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                      Your seats are held exclusively for 2 minutes; lapsed holds auto-release back to inventory.
                    </p>
                  </div>
                  <div className="glass-card">
                    <Repeat size={22} color="#34d399" />
                    <h3 style={{ margin: '10px 0 6px' }}>3. Idempotent Ticket</h3>
                    <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                      Confirm with a unique Idempotency-Key so network retries never double-book or double-charge.
                    </p>
                  </div>
                </div>
              </section>

              {/* Platform Statistics */}
              <section className="section-block">
                <div className="stat-grid">
                  <div className="stat-box">
                    <div className="stat-label">Oversell Rate</div>
                    <div className="stat-value" style={{ color: 'var(--success)' }}>0.00%</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Hold TTL</div>
                    <div className="stat-value" style={{ color: '#a78bfa' }}>120s</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Guarantees Verified</div>
                    <div className="stat-value" style={{ color: '#38bdf8' }}>G1–G5</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Live Events</div>
                    <div className="stat-value">{events.length}</div>
                  </div>
                </div>
              </section>

              {/* Customer Testimonials */}
              <section className="section-block">
                <div className="section-header">
                  <div>
                    <h2>Trusted by Event-Goers &amp; Organisers</h2>
                  </div>
                </div>
                <div className="grid-3">
                  {[
                    { quote: 'Zero double-bookings even when 500 fans rushed our concert drop at noon.', author: 'Maya K., Festival Organiser' },
                    { quote: 'The 2-minute hold countdown gave me peace of mind while checking out.', author: 'Rohan S., Concert Attendee' },
                    { quote: 'Clean inventory reconciliation and instant organiser analytics.', author: 'Elena P., Tech Summit Lead' },
                  ].map((t) => (
                    <div key={t.author} className="glass-card">
                      <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                        {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={14} fill="#fbbf24" color="#fbbf24" />)}
                      </div>
                      <p style={{ margin: '0 0 10px', fontSize: 14 }}>&ldquo;{t.quote}&rdquo;</p>
                      <div className="muted" style={{ fontSize: 12.5 }}>{t.author}</div>
                    </div>
                  ))}
                </div>
              </section>
            </motion.div>
          )}

          {(route === 'explore' || route === 'categories') && (
            <motion.div
              key="explore"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="section-block"
              style={{ marginTop: 26 }}
            >
              <div className="section-header">
                <div>
                  <h2>{route === 'categories' ? 'Browse by Category' : 'Explore Live Events'}</h2>
                  <p className="muted">
                    Real-time database filtering across {EVENT_CATEGORIES.length - 1} categories.
                  </p>
                </div>
                <button type="button" className="btn btn-glass btn-sm" onClick={() => loadEvents(true)}>
                  <RefreshCw size={14} /> Refresh
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                  <div className="chip-row">
                    {EVENT_CITIES.map((city) => (
                      <button
                        key={city}
                        type="button"
                        className={`chip ${cityFilter === city ? 'active' : ''}`}
                        onClick={() => setCityFilter(city)}
                      >
                        {city}
                      </button>
                    ))}
                  </div>
                  <input
                    type="search"
                    placeholder="Search events, cities, or venues..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ minWidth: 240 }}
                  />
                </div>
                <div className="chip-row">
                  {EVENT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`chip ${categoryFilter === cat ? 'active' : ''}`}
                      onClick={() => setCategoryFilter(cat)}
                    >
                      {cat === 'All' ? 'All Events' : cat}
                    </button>
                  ))}
                </div>
              </div>

              {eventsLoading ? (
                <div className="events-grid">
                  <div className="skeleton" />
                  <div className="skeleton" />
                  <div className="skeleton" />
                </div>
              ) : events.length === 0 ? (
                <div className="glass-card">
                  <p className="muted" style={{ margin: 0 }}>
                    No events found in <strong>{categoryFilter}</strong>.{' '}
                    {(user?.role === 'ORGANISER' || user?.role === 'ADMIN') &&
                      'Create a new event to publish it here.'}
                  </p>
                </div>
              ) : (
                <div className="events-grid">
                  {events.map((ev) => (
                    <EventCard key={ev.id} event={ev} onViewDetails={openEventDetails} />
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {route === 'details' && selectedEvent && (
            <EventDetails
              key="details"
              event={selectedEvent}
              selectedSeats={selectedSeatsMap[selectedEvent.id] || []}
              ttlSeconds={ttlInputs[selectedEvent.id] ?? 120}
              busy={busyId === selectedEvent.id}
              activeHoldForEvent={activeHoldForSelected}
              now={now}
              onToggleSeat={(seatNum) =>
                setSelectedSeatsMap((p) => {
                  const cur = p[selectedEvent.id] || [];
                  const next = cur.includes(seatNum)
                    ? cur.filter((s) => s !== seatNum)
                    : [...cur, seatNum].sort((a, b) => a - b);
                  return { ...p, [selectedEvent.id]: next };
                })
              }
              onClearSeats={() =>
                setSelectedSeatsMap((p) => ({ ...p, [selectedEvent.id]: [] }))
              }
              onTtlChange={(ttl) =>
                setTtlInputs((p) => ({ ...p, [selectedEvent.id]: ttl }))
              }
              onReserveHold={() => placeHold(selectedEvent.id)}
              onOpenQrPay={(h) => setQrHold(h)}
              onBack={() => setRoute('explore')}
            />
          )}

          {route === 'bookings' && user && (
            <MyBookings
              key="bookings"
              holds={holds}
              bookings={bookings}
              now={now}
              busyId={busyId}
              onRefresh={() => loadMyBookings()}
              onOpenQrPay={(h) => setQrHold(h)}
              onCancelHold={cancelHold}
              onCancelBooking={cancelBooking}
            />
          )}

          {route === 'dashboard' && user && (
            <UserDashboard
              key="dashboard"
              user={user}
              events={events}
              holds={holds}
              bookings={bookings}
              onGoBookings={() => setRoute('bookings')}
              onViewEvent={openEventDetails}
              onLogout={handleLogout}
            />
          )}

          {(route === 'organiser' || route === 'create-event' || route === 'my-events') &&
            (user?.role === 'ORGANISER' || user?.role === 'ADMIN') && (
              <OrganiserDashboard
                key={route}
                section={
                  route === 'create-event'
                    ? 'create'
                    : route === 'my-events'
                    ? 'my-events'
                    : 'overview'
                }
                user={user}
                events={user.role === 'ADMIN' ? events : myOrganisedEvents}
                reconcileResult={reconcileResult}
                eventAttendees={eventAttendees}
                onCreateEvent={handleCreateEvent}
                onUpdateEvent={handleUpdateEvent}
                onDeleteEvent={handleDeleteEvent}
                onLoadAttendees={handleLoadAttendees}
                onVerifyReconcile={verifyReconcile}
                onLogout={handleLogout}
              />
            )}

          {(route === 'admin' || route === 'admin-events' || route === 'admin-users') &&
            user?.role === 'ADMIN' && (
              <AdminDashboard
                key={route}
                section={
                  route === 'admin-events'
                    ? 'events'
                    : route === 'admin-users'
                    ? 'users'
                    : 'overview'
                }
                currentUserId={user.id}
                users={adminUsers}
                events={events}
                allBookings={adminBookings}
                reconcileResult={reconcileResult}
                onRefresh={() => {
                  loadEvents(false);
                  loadAdminData();
                }}
                onChangeUserRole={handleChangeUserRole}
                onChangeUserStatus={handleChangeUserStatus}
                onDeleteEvent={handleDeleteEvent}
                onVerifyReconcile={verifyReconcile}
              />
            )}

          {route === 'about' && <AboutSection key="about" />}

          {(route === 'login' || route === 'signup') && (
            <AuthView
              key="auth"
              mode={route}
              loading={authLoading}
              error={authError}
              onModeChange={(m) => {
                setAuthError('');
                setRoute(m);
              }}
              onLogin={handleLogin}
              onGoogleLogin={handleGoogleLogin}
              onSignup={handleSignup}
            />
          )}
        </AnimatePresence>
      </main>

      <footer className="container footer">
        <span>
          <strong>TIXORA</strong> &mdash; Every Seat. Every Moment.
        </span>
        <span>Discover Events. Reserve Seats. Create Memories.</span>
      </footer>

      {qrHold && (
        <QrPaymentModal
          hold={qrHold}
          now={now}
          busy={busyId === qrHold.id}
          onConfirmPaid={(holdId, method, payRef) => confirmHold(holdId, method, payRef)}
          onReleaseHold={(holdId) => {
            setQrHold(null);
            cancelHold(holdId);
          }}
          onClose={() => setQrHold(null)}
        />
      )}

      {googleDemoOpen && (
        <div className="qr-backdrop" role="dialog" aria-modal="true" aria-label="Sign in with Google">
          <div className="qr-modal" style={{ maxWidth: 420 }}>
            <h3 style={{ margin: '0 0 6px' }}>Continue with Google</h3>
            <p className="muted" style={{ fontSize: 12.5, margin: '0 0 16px' }}>
              Local Google Sign-In mode (set <code>GOOGLE_CLIENT_ID</code> &amp; <code>GOOGLE_CLIENT_SECRET</code> in <code>.env</code> for live Google OAuth).
            </p>
            <form className="form" onSubmit={submitGoogleDemo}>
              <div className="field">
                <label htmlFor="g-demo-email">Google Email</label>
                <input
                  id="g-demo-email"
                  type="email"
                  required
                  value={googleDemoEmail}
                  onChange={(e) => setGoogleDemoEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="g-demo-name">Full Name</label>
                <input
                  id="g-demo-name"
                  type="text"
                  required
                  value={googleDemoName}
                  onChange={(e) => setGoogleDemoName(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="submit" className="btn btn-gradient" style={{ flex: 1 }} disabled={authLoading}>
                  {authLoading ? 'Signing in...' : 'Continue'}
                </button>
                <button type="button" className="btn btn-glass" onClick={() => setGoogleDemoOpen(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <TesterDrawer
        open={testerOpen}
        token={token}
        onClose={() => setTesterOpen(false)}
        onRequireLogin={() => {
          showToast('Please sign in to run the live concurrency race test.', 'info');
          setRoute('login');
        }}
      />

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </>
  );
}
