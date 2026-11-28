import { motion } from 'framer-motion';
import { ArrowLeft, Calendar, MapPin, ShieldCheck, Clock } from 'lucide-react';
import { EventItem, HoldItem } from '../types';
import { formatRemaining, getEventCover } from '../utils/eventMedia';

interface EventDetailsProps {
  event: EventItem;
  seatCount: number;
  ttlSeconds: number;
  busy: boolean;
  activeHoldForEvent?: HoldItem;
  now: number;
  onSeatCountChange: (n: number) => void;
  onTtlChange: (ttl: number) => void;
  onReserveHold: () => void;
  onConfirmHold: (holdId: string) => void;
  onBack: () => void;
}

export function EventDetails({
  event,
  seatCount,
  ttlSeconds,
  busy,
  activeHoldForEvent,
  now,
  onSeatCountChange,
  onTtlChange,
  onReserveHold,
  onConfirmHold,
  onBack,
}: EventDetailsProps) {
  const soldOut = event.available <= 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="section-block"
      style={{ marginTop: 22 }}
    >
      <button type="button" className="btn btn-glass btn-sm" onClick={onBack} style={{ marginBottom: 16 }}>
        <ArrowLeft size={15} /> Back to Events
      </button>

      <div className="glass-card glass-card-glow" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ position: 'relative', height: 260 }}>
          <img
            src={event.image_url || getEventCover(event.category)}
            alt={event.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <div className="hero-overlay" />
          <div style={{ position: 'absolute', bottom: 24, left: 28, right: 28, zIndex: 2 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="badge badge-violet">{event.category}</span>
              <span className="badge">{event.price > 0 ? `$${event.price} / seat` : 'Free Entry'}</span>
            </div>
            <h2 style={{ margin: '10px 0 6px', fontSize: 'clamp(26px, 4vw, 38px)' }}>{event.name}</h2>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', color: 'var(--muted)', fontSize: 14 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={15} color="#a78bfa" /> {event.event_date || 'Date TBA'}
                {event.start_time ? ` · ${event.start_time}` : ''}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={15} color="#38bdf8" /> {event.venue || 'Venue TBA'}
              </span>
            </div>
          </div>
        </div>

        <div style={{ padding: 28 }}>
          {event.description && (
            <p style={{ color: 'var(--muted)', marginTop: 0, marginBottom: 20, fontSize: 15 }}>
              {event.description}
            </p>
          )}

          <div className="stat-grid">
            <div className="stat-box">
              <div className="stat-label">Capacity</div>
              <div className="stat-value">{event.capacity}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Available Seats</div>
              <div className="stat-value" style={{ color: 'var(--success)' }}>{event.available}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Temporarily Held</div>
              <div className="stat-value" style={{ color: 'var(--warning)' }}>{event.active_holds}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Confirmed</div>
              <div className="stat-value" style={{ color: '#a78bfa' }}>{event.confirmed_bookings}</div>
            </div>
          </div>

          <div className="glass-card" style={{ marginTop: 22, background: 'rgba(7, 8, 18, 0.55)' }}>
            <h3 style={{ margin: '0 0 6px' }}>Interactive Seat Reservation</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              Visual preview of up to 60 seats. Every hold is protected by database row locking (G1).
            </p>

            <div className="seat-legend">
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'rgba(255,255,255,0.06)' }} /> Available
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'rgba(245,158,11,0.35)', borderColor: '#f59e0b' }} /> Temporarily Held
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'rgba(16,185,129,0.35)', borderColor: '#10b981' }} /> Confirmed
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--gradient)', borderColor: '#a78bfa' }} /> Selected ({seatCount})
              </span>
            </div>

            <div className="seat-map">
              {Array.from({ length: Math.min(event.capacity, 60) }, (_, idx) => {
                const seatNum = idx + 1;
                let cls = 'seat-dot';
                if (seatNum <= event.confirmed_bookings) cls += ' confirmed';
                else if (seatNum <= event.confirmed_bookings + event.active_holds) cls += ' held';
                else if (seatNum <= event.confirmed_bookings + event.active_holds + seatCount)
                  cls += ' selected';
                return (
                  <div key={seatNum} className={cls} title={`Seat ${seatNum}`}>
                    {seatNum}
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: 18 }}>
              <div className="stepper">
                <button
                  type="button"
                  disabled={seatCount <= 1}
                  onClick={() => onSeatCountChange(Math.max(1, seatCount - 1))}
                >
                  -
                </button>
                <span>{seatCount}</span>
                <button
                  type="button"
                  disabled={seatCount >= event.available}
                  onClick={() => onSeatCountChange(Math.min(event.available, seatCount + 1))}
                >
                  +
                </button>
              </div>

              <select
                value={ttlSeconds}
                disabled={soldOut}
                onChange={(e) => onTtlChange(parseInt(e.target.value, 10))}
                aria-label="Hold TTL"
              >
                <option value={120}>2-Minute Hold (120s)</option>
                <option value={60}>1-Minute Hold (60s)</option>
                <option value={30}>30-Second Hold (30s)</option>
              </select>

              <button
                type="button"
                className="btn btn-gradient"
                disabled={soldOut || busy}
                onClick={onReserveHold}
              >
                {soldOut ? 'Sold Out' : busy ? 'Locking Seats...' : `Book Tickets (${seatCount} Seat${seatCount > 1 ? 's' : ''})`}
              </button>
            </div>

            {activeHoldForEvent && (
              <div
                className="ticket-card"
                style={{ marginTop: 18, borderColor: 'rgba(245, 158, 11, 0.45)' }}
              >
                <div>
                  <strong>Active Hold Ready to Confirm</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {activeHoldForEvent.seats} seat(s) reserved &middot; Confirm before timer hits 00:00
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="countdown">
                    <Clock size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    {formatRemaining(activeHoldForEvent.expires_at, now).text}
                  </span>
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    disabled={busy}
                    onClick={() => onConfirmHold(activeHoldForEvent.id)}
                  >
                    <ShieldCheck size={15} /> Confirm Booking
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
