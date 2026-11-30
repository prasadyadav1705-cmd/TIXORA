import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Calendar,
  Tag,
  Ticket,
  DollarSign,
  FileBarChart,
  Settings,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { BookingItem, EventItem, User, UserRole, UserStatus } from '../types';

type AdminTab =
  | 'overview'
  | 'users'
  | 'organisers'
  | 'events'
  | 'categories'
  | 'bookings'
  | 'revenue'
  | 'reports'
  | 'settings';

interface AdminDashboardProps {
  section?: 'overview' | 'events' | 'users';
  currentUserId: string;
  users: User[];
  events: EventItem[];
  allBookings: BookingItem[];
  reconcileResult: Record<string, string>;
  onRefresh: () => void;
  onChangeUserRole: (userId: string, role: UserRole) => void;
  onChangeUserStatus: (userId: string, status: UserStatus) => void;
  onDeleteEvent: (eventId: string) => void;
  onVerifyReconcile: (eventId: string) => void;
}

export function AdminDashboard({
  section = 'overview',
  currentUserId,
  users,
  events,
  allBookings,
  reconcileResult,
  onRefresh,
  onChangeUserRole,
  onChangeUserStatus,
  onDeleteEvent,
  onVerifyReconcile,
}: AdminDashboardProps) {
  const initialTab: AdminTab =
    section === 'events' ? 'events' : section === 'users' ? 'users' : 'overview';
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');

  const organisers = useMemo(() => users.filter((u) => u.role === 'ORGANISER'), [users]);
  const confirmedBookings = useMemo(
    () => allBookings.filter((b) => b.status === 'CONFIRMED'),
    [allBookings]
  );

  const eventMap = useMemo(() => {
    const m = new Map<string, EventItem>();
    events.forEach((e) => m.set(e.id, e));
    return m;
  }, [events]);

  const totalRevenue = useMemo(
    () =>
      events.reduce((sum, ev) => sum + ev.confirmed_bookings * (ev.price || 0), 0),
    [events]
  );

  const activeEventsCount = useMemo(
    () => events.filter((e) => e.available > 0).length,
    [events]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const roleOk = roleFilter === 'ALL' || u.role === roleFilter;
      const qOk = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      return roleOk && qOk;
    });
  }, [users, userSearch, roleFilter]);

  const categoryStats = useMemo(() => {
    const map: Record<string, { count: number; capacity: number; booked: number }> = {};
    events.forEach((e) => {
      const k = e.category || 'Other';
      if (!map[k]) map[k] = { count: 0, capacity: 0, booked: 0 };
      map[k].count += 1;
      map[k].capacity += e.capacity;
      map[k].booked += e.confirmed_bookings;
    });
    return Object.entries(map);
  }, [events]);

  const sidebarItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'users', label: 'Users Management', icon: Users },
    { id: 'organisers', label: 'Organisers', icon: UserCheck },
    { id: 'events', label: 'Events Management', icon: Calendar },
    { id: 'categories', label: 'Categories', icon: Tag },
    { id: 'bookings', label: 'All Bookings', icon: Ticket },
    { id: 'revenue', label: 'Revenue Analytics', icon: DollarSign },
    { id: 'reports', label: 'Reports', icon: FileBarChart },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="dash-shell"
    >
      <aside className="dash-sidebar" aria-label="Admin sidebar">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`dash-side-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={16} /> {item.label}
            </button>
          );
        })}
      </aside>

      <div>
        <div className="section-header">
          <div>
            <h2>Admin Control Center</h2>
            <p className="muted">Platform-wide user permissions, inventory, and revenue analytics.</p>
          </div>
          <button type="button" className="btn btn-glass btn-sm" onClick={onRefresh}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        <div className="stat-grid-6">
          <div className="stat-box">
            <div className="stat-label">Total Users</div>
            <div className="stat-value">{users.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Organisers</div>
            <div className="stat-value" style={{ color: '#a78bfa' }}>{organisers.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Events</div>
            <div className="stat-value" style={{ color: '#38bdf8' }}>{events.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Bookings</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>{confirmedBookings.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Revenue</div>
            <div className="stat-value" style={{ color: '#fde68a' }}>${totalRevenue.toFixed(0)}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Active Events</div>
            <div className="stat-value">{activeEventsCount}</div>
          </div>
        </div>

        {(tab === 'overview' || tab === 'users') && (
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
              <h3 style={{ margin: 0 }}>Users Management ({filteredUsers.length})</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="search"
                  placeholder="Search name or email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
                <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}>
                  <option value="ALL">All Roles</option>
                  <option value="USER">USER</option>
                  <option value="ORGANISER">ORGANISER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUserId;
                    return (
                      <tr key={u.id}>
                        <td><strong>{u.name}</strong> {isSelf && <span className="badge badge-violet">You</span>}</td>
                        <td className="muted">{u.email}</td>
                        <td><span className="badge badge-violet">{u.role}</span></td>
                        <td>
                          <span className={`badge ${u.status === 'ACTIVE' ? 'badge-confirmed' : 'badge-muted'}`}>
                            {u.status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {u.role === 'USER' && !isSelf && (
                              <button
                                type="button"
                                className="btn btn-gradient btn-sm"
                                onClick={() => onChangeUserRole(u.id, 'ORGANISER')}
                              >
                                Promote to Organiser
                              </button>
                            )}
                            <select
                              value={u.role}
                              disabled={isSelf}
                              onChange={(e) => onChangeUserRole(u.id, e.target.value as UserRole)}
                            >
                              <option value="USER">USER</option>
                              <option value="ORGANISER">ORGANISER</option>
                              <option value="ADMIN">ADMIN</option>
                            </select>
                            <button
                              type="button"
                              disabled={isSelf}
                              className={`btn btn-sm ${u.status === 'ACTIVE' ? 'btn-danger' : 'btn-success'}`}
                              onClick={() =>
                                onChangeUserStatus(u.id, u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')
                              }
                            >
                              {u.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'organisers' && (
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>Registered Organisers ({organisers.length})</h3>
            {organisers.length === 0 ? (
              <p className="muted">No organisers yet. Promote a USER in Users Management.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {organisers.map((o) => {
                  const orgEvents = events.filter((e) => e.organizer_id === o.id);
                  return (
                    <div key={o.id} className="ticket-card">
                      <div>
                        <strong>{o.name}</strong>
                        <div className="muted" style={{ fontSize: 13 }}>
                          {o.email} &middot; {orgEvents.length} event(s) published
                        </div>
                      </div>
                      <span className={`badge ${o.status === 'ACTIVE' ? 'badge-confirmed' : 'badge-muted'}`}>
                        {o.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {(tab === 'overview' || tab === 'events') && (
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>Events Management ({events.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {events.map((ev) => (
                <div key={ev.id} className="ticket-card">
                  <div>
                    <strong>{ev.name}</strong>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {ev.category} &middot; Organiser: {ev.organizer_name} &middot; Cap: {ev.capacity} &middot;
                      Avail: {ev.available} &middot; Held: {ev.active_holds} &middot; Booked: {ev.confirmed_bookings} &middot;
                      Rev: ${(ev.confirmed_bookings * (ev.price || 0)).toFixed(2)}
                    </div>
                    {reconcileResult[ev.id] && (
                      <div style={{ color: 'var(--success)', fontSize: 12.5, marginTop: 4 }}>
                        {reconcileResult[ev.id]}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn btn-glass btn-sm" onClick={() => onVerifyReconcile(ev.id)}>
                      Verify G5
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => onDeleteEvent(ev.id)}>
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'categories' && (
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>Category Breakdown</h3>
            {categoryStats.length === 0 ? (
              <p className="muted">No events created yet.</p>
            ) : (
              categoryStats.map(([cat, st]) => (
                <div key={cat} className="bar-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <strong>{cat}</strong>
                    <span className="muted">{st.count} event(s) &middot; {st.booked}/{st.capacity} booked</span>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${st.capacity ? Math.round((st.booked / st.capacity) * 100) : 0}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'bookings' && (
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>All Platform Bookings ({allBookings.length})</h3>
            {allBookings.length === 0 ? (
              <p className="muted">No bookings recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {allBookings.map((b) => (
                  <div key={b.id} className="ticket-card">
                    <div>
                      <strong>{b.event_name || b.event_id}</strong>
                      <div className="muted" style={{ fontSize: 13 }}>
                        {b.user_name} ({b.user_email}) &middot;{' '}
                        {b.seat_numbers?.length ? `Seats #${b.seat_numbers.join(', #')}` : `${b.seats} seat(s)`}
                        {' '}&middot; Ref <code>{b.id.slice(0, 8).toUpperCase()}</code>
                        {' '}&middot; Pay: <strong>${Number(b.amount || 0).toFixed(2)}</strong> ({b.payment_method || 'QR'} &middot; {b.payment_ref || 'N/A'})
                      </div>
                    </div>
                    <span className={`badge ${b.status === 'CONFIRMED' ? 'badge-confirmed' : 'badge-muted'}`}>
                      {b.status} &middot; {b.payment_status || 'PAID'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {(tab === 'revenue' || tab === 'reports') && (
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>
              {tab === 'revenue' ? 'Revenue Analytics by Event' : 'Event Performance Reports'}
            </h3>
            {events.length === 0 ? (
              <p className="muted">No event data available.</p>
            ) : (
              events.map((ev) => {
                const occ = ev.capacity ? Math.round((ev.confirmed_bookings / ev.capacity) * 100) : 0;
                const rev = ev.confirmed_bookings * (ev.price || 0);
                return (
                  <div key={ev.id} className="bar-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <strong>{ev.name} ({ev.category})</strong>
                      <span className="muted">{occ}% sold &middot; ${rev.toFixed(2)} revenue</span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${occ}%` }} />
                    </div>
                  </div>
                );
              })
            )}
            <div className="muted" style={{ fontSize: 13, marginTop: 14 }}>
              Total confirmed seats: {confirmedBookings.reduce((s, b) => s + b.seats, 0)} &middot;
              Total platform revenue: ${totalRevenue.toFixed(2)} (across {eventMap.size} events)
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div className="glass-card">
            <h3 style={{ marginTop: 0 }}>Platform Settings</h3>
            <p className="muted">
              Hold TTL is configured to <strong>120 seconds</strong> with automatic background sweeper
              and lazy expiry-on-read (G2). Database guarantees G1–G5 are enforced at the SQL layer.
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
