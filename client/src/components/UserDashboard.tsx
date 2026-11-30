import { useState } from 'react';
import { motion } from 'framer-motion';
import { LayoutDashboard, Ticket, Clock, Calendar, Settings, LogOut, ArrowRight } from 'lucide-react';
import { BookingItem, EventItem, HoldItem, User } from '../types';

type UserTab = 'overview' | 'tickets' | 'holds' | 'upcoming' | 'profile';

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
  const [tab, setTab] = useState<UserTab>('overview');
  const activeHolds = holds.filter((h) => h.status === 'ACTIVE');
  const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
  const upcomingEvents = events.slice(0, 6);

  const sidebarItems: { id: UserTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'tickets', label: 'My Tickets', icon: Ticket },
    { id: 'holds', label: 'Active Holds', icon: Clock },
    { id: 'upcoming', label: 'Upcoming Events', icon: Calendar },
    { id: 'profile', label: 'Profile Settings', icon: Settings },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="dash-shell"
    >
      <aside className="dash-sidebar" aria-label="User sidebar">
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
        <div className="glass-card glass-card-glow" style={{ marginBottom: 22 }}>
          <span className="badge badge-violet">{user.role} DASHBOARD</span>
          <h2 style={{ margin: '10px 0 4px', fontSize: 28 }}>Welcome back, {user.name}</h2>
          <p className="muted" style={{ margin: 0 }}>
            Every Seat. Every Moment. Manage your tickets, active holds, and upcoming experiences.
          </p>
        </div>

        <div className="stat-grid" style={{ marginBottom: 24 }}>
          <div className="stat-box">
            <div className="stat-label">Total Bookings</div>
            <div className="stat-value" style={{ color: '#a78bfa' }}>{confirmedBookings.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Active Holds</div>
            <div className="stat-value" style={{ color: 'var(--warning)' }}>{activeHolds.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Upcoming Events</div>
            <div className="stat-value" style={{ color: '#38bdf8' }}>{events.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Reserved Seats</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>
              {activeHolds.reduce((s, h) => s + h.seats, 0) + confirmedBookings.reduce((s, b) => s + b.seats, 0)}
            </div>
          </div>
        </div>

        {(tab === 'overview' || tab === 'tickets') && (
          <div className="glass-card" style={{ marginBottom: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>My Confirmed Tickets ({confirmedBookings.length})</h3>
              <button type="button" className="btn btn-glass btn-sm" onClick={onGoBookings}>
                Full Ticket View <ArrowRight size={14} />
              </button>
            </div>
            {confirmedBookings.length === 0 ? (
              <p className="muted">No confirmed tickets yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {confirmedBookings.map((b) => (
                  <div key={b.id} className="ticket-card">
                    <div>
                      <strong>{b.event_name || b.event_id}</strong>
                      <div className="muted" style={{ fontSize: 12.5 }}>
                        {b.seats} seat(s) &middot; Ref {b.id.slice(0, 8).toUpperCase()}
                      </div>
                    </div>
                    <span className="badge badge-confirmed">{b.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'holds' && (
          <div className="glass-card" style={{ marginBottom: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Active Holds ({activeHolds.length})</h3>
              <button type="button" className="btn btn-gradient btn-sm" onClick={onGoBookings}>
                Confirm Holds
              </button>
            </div>
            {activeHolds.length === 0 ? (
              <p className="muted">No active holds.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {activeHolds.map((h) => (
                  <div key={h.id} className="ticket-card">
                    <div>
                      <strong>{h.event_name || h.event_id}</strong>
                      <div className="muted" style={{ fontSize: 12.5 }}>{h.seats} seat(s) held</div>
                    </div>
                    <span className="badge badge-active">ACTIVE</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {(tab === 'overview' || tab === 'upcoming') && upcomingEvents.length > 0 && (
          <div className="glass-card" style={{ marginBottom: 22 }}>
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

        {tab === 'profile' && (
          <div className="glass-card">
            <h3 style={{ margin: '0 0 12px' }}>Profile Settings</h3>
            <p className="muted">Name: <strong>{user.name}</strong> &middot; Email: <strong>{user.email}</strong> &middot; Role: <span className="badge badge-violet">{user.role}</span></p>
            <button type="button" className="btn btn-danger btn-sm" style={{ marginTop: 12 }} onClick={onLogout}>
              <LogOut size={14} /> Log out
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
