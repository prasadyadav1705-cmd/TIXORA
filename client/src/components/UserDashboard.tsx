import { motion } from 'framer-motion';
import { Ticket, Clock, Calendar, User as UserIcon, LogOut, ArrowRight } from 'lucide-react';
import { BookingItem, EventItem, HoldItem, User } from '../types';

interface UserDashboardProps {
  user: User;
  events: EventItem[];
  holds: HoldItem[];
  bookings: BookingItem[];
  onGoBookings: () => void;
  onViewEvent: (eventId: string) => void;
  onLogout: () => void;
}

export function UserDashboard({
  user,
  events,
  holds,
  bookings,
  onGoBookings,
  onViewEvent,
  onLogout,
}: UserDashboardProps) {
  const activeHolds = holds.filter((h) => h.status === 'ACTIVE');
  const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
  const upcomingEvents = events.slice(0, 3);
  const recentBookings = bookings.slice(0, 4);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="section-block"
      style={{ marginTop: 22 }}
    >
      <div className="glass-card glass-card-glow" style={{ marginBottom: 24 }}>
        <span className="badge badge-violet">{user.role} DASHBOARD</span>
        <h2 style={{ margin: '10px 0 4px', fontSize: 30 }}>Welcome back, {user.name}</h2>
        <p className="muted" style={{ margin: 0 }}>
          Manage your active holds, digital tickets, and upcoming live experiences.
        </p>
      </div>

      <div className="stat-grid" style={{ marginBottom: 28 }}>
        <div className="stat-box">
          <div className="stat-label"><Ticket size={14} style={{ verticalAlign: 'middle' }} /> Total Bookings</div>
          <div className="stat-value" style={{ color: '#a78bfa' }}>{confirmedBookings.length}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label"><Clock size={14} style={{ verticalAlign: 'middle' }} /> Active Holds</div>
          <div className="stat-value" style={{ color: 'var(--warning)' }}>{activeHolds.length}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label"><Calendar size={14} style={{ verticalAlign: 'middle' }} /> Upcoming Events</div>
          <div className="stat-value" style={{ color: '#38bdf8' }}>{events.length}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Total Seats Held/Booked</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>
            {activeHolds.reduce((s, h) => s + h.seats, 0) +
              confirmedBookings.reduce((s, b) => s + b.seats, 0)}
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ gap: 22 }}>
        <div className="glass-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0 }}>Recent Booking Activity</h3>
            <button type="button" className="btn btn-glass btn-sm" onClick={onGoBookings}>
              My Tickets <ArrowRight size={14} />
            </button>
          </div>
          {recentBookings.length === 0 ? (
            <p className="muted">No booking activity yet. Explore events to reserve seats.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentBookings.map((b) => (
                <div key={b.id} className="capacity-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong>{b.event_name || b.event_id}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {b.seats} seat(s) &middot; Ref {b.id.slice(0, 8).toUpperCase()}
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

        <div className="glass-card">
          <h3 style={{ margin: '0 0 14px' }}>Profile Settings</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14 }}>
            <div className="capacity-box" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <UserIcon size={18} color="#a78bfa" />
              <div>
                <div><strong>{user.name}</strong></div>
                <div className="muted" style={{ fontSize: 12.5 }}>{user.email}</div>
              </div>
            </div>
            <div className="muted" style={{ fontSize: 13 }}>
              Account Role: <span className="badge badge-violet">{user.role}</span>
            </div>
          </div>
          <button type="button" className="btn btn-danger btn-sm" style={{ marginTop: 18 }} onClick={onLogout}>
            <LogOut size={14} /> Log out of TIXORA
          </button>
        </div>
      </div>

      {upcomingEvents.length > 0 && (
        <div className="glass-card" style={{ marginTop: 22 }}>
          <h3 style={{ margin: '0 0 14px' }}>Upcoming Live Events</h3>
          <div className="grid-3">
            {upcomingEvents.map((ev) => (
              <div key={ev.id} className="capacity-box" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <strong>{ev.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>{ev.venue || 'TBA'} &middot; {ev.available} seats left</div>
                </div>
                <button type="button" className="btn btn-glass btn-sm" onClick={() => onViewEvent(ev.id)}>
                  Open Event
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
