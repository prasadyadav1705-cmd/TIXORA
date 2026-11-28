import { motion } from 'framer-motion';
import { ShieldCheck, Trash2, Users, RefreshCw } from 'lucide-react';
import { BookingItem, EventItem, User, UserRole, UserStatus } from '../types';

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
  const totalCapacity = events.reduce((s, e) => s + e.capacity, 0);
  const totalHolds = events.reduce((s, e) => s + e.active_holds, 0);
  const totalConfirmed = events.reduce((s, e) => s + e.confirmed_bookings, 0);
  const totalAvailable = events.reduce((s, e) => s + e.available, 0);
  const organisersCount = users.filter((u) => u.role === 'ORGANISER').length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="section-block"
      style={{ marginTop: 22 }}
    >
      <div className="section-header">
        <div>
          <h2>
            {section === 'events'
              ? 'Admin — Manage All Events'
              : section === 'users'
              ? 'Admin — User & Organiser Management'
              : 'Admin Dashboard & Platform Analytics'}
          </h2>
          <p className="muted">
            Full platform oversight: users, organisers, inventory reconciliation, and all bookings.
          </p>
        </div>
        <button type="button" className="btn btn-glass btn-sm" onClick={onRefresh}>
          <RefreshCw size={14} /> Refresh Data
        </button>
      </div>

      {section === 'overview' && (
        <div className="stat-grid" style={{ marginBottom: 28 }}>
          <div className="stat-box">
            <div className="stat-label">Registered Users</div>
            <div className="stat-value">{users.length}</div>
            <div className="muted" style={{ fontSize: 12 }}>{organisersCount} Organisers</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Events</div>
            <div className="stat-value" style={{ color: '#a78bfa' }}>{events.length}</div>
            <div className="muted" style={{ fontSize: 12 }}>{totalCapacity} Total Seats</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Active Holds</div>
            <div className="stat-value" style={{ color: 'var(--warning)' }}>{totalHolds}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Confirmed / Available</div>
            <div className="stat-value" style={{ fontSize: 20 }}>
              <span style={{ color: 'var(--success)' }}>{totalConfirmed}</span> /{' '}
              <span style={{ color: '#38bdf8' }}>{totalAvailable}</span>
            </div>
          </div>
        </div>
      )}

      {(section === 'overview' || section === 'users') && (
        <div style={{ marginBottom: 32 }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="#a78bfa" /> User &amp; Organiser Management ({users.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {users.map((u) => {
              const isSelf = u.id === currentUserId;
              return (
                <div key={u.id} className="ticket-card">
                  <div>
                    <strong>{u.name}</strong> {isSelf && <span className="badge badge-violet">You</span>}
                    <div className="muted" style={{ fontSize: 13 }}>{u.email}</div>
                    <div style={{ marginTop: 6, display: 'flex', gap: 8 }}>
                      <span className="badge badge-violet">{u.role}</span>
                      <span className={`badge ${u.status === 'ACTIVE' ? 'badge-confirmed' : 'badge-muted'}`}>
                        {u.status}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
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
                      aria-label={`Role for ${u.email}`}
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
                      {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(section === 'overview' || section === 'events') && (
        <div style={{ marginBottom: 32 }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} color="#38bdf8" /> All Events ({events.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {events.map((ev) => (
              <div key={ev.id} className="ticket-card">
                <div>
                  <strong>{ev.name}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {ev.category} &middot; Organiser: {ev.organizer_name} &middot; Cap: {ev.capacity} &middot;
                    Avail: {ev.available} &middot; Held: {ev.active_holds} &middot; Booked: {ev.confirmed_bookings}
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

      {section === 'overview' && (
        <div>
          <h3>All Platform Bookings ({allBookings.length})</h3>
          {allBookings.length === 0 ? (
            <div className="glass-card"><p className="muted" style={{ margin: 0 }}>No bookings recorded yet.</p></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {allBookings.slice(0, 20).map((b) => (
                <div key={b.id} className="ticket-card">
                  <div>
                    <strong>{b.event_name || b.event_id}</strong>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {b.user_name} ({b.user_email}) &middot; {b.seats} seat(s) &middot; Ref{' '}
                      <code>{b.id.slice(0, 8).toUpperCase()}</code>
                    </div>
                  </div>
                  <span className={`badge ${b.status === 'CONFIRMED' ? 'badge-confirmed' : 'badge-muted'}`}>
                    {b.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
