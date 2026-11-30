import { motion } from 'framer-motion';
import { ArrowLeft, Calendar, MapPin, QrCode, Clock } from 'lucide-react';
import { EventItem, HoldItem } from '../types';
import { formatRemaining, getEventCover } from '../utils/eventMedia';

interface EventDetailsProps {
  event: EventItem;
  selectedSeats: number[];
  ttlSeconds: number;
  busy: boolean;
  activeHoldForEvent?: HoldItem;
  now: number;
  onToggleSeat: (seatNum: number) => void;
  onClearSeats: () => void;
  onTtlChange: (ttl: number) => void;
  onReserveHold: () => void;
  onOpenQrPay: (hold: HoldItem) => void;
  onBack: () => void;
}

export function EventDetails({
  event,
  selectedSeats,
  ttlSeconds,
  busy,
  activeHoldForEvent,
  now,
  onToggleSeat,
  onClearSeats,
  onTtlChange,
  onReserveHold,
  onOpenQrPay,
  onBack,
}: EventDetailsProps) {
  const soldOut = event.available <= 0;
  const heldSet = new Set(event.held_seats || []);
  const confirmedSet = new Set(event.confirmed_seats || []);
  const selectedSet = new Set(selectedSeats);
  const totalPreview = ((event.price || 0) * selectedSeats.length).toFixed(2);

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
                {event.end_time ? `–${event.end_time}` : ''}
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
              <div className="stat-label">Confirmed Locked</div>
              <div className="stat-value" style={{ color: '#a78bfa' }}>{event.confirmed_bookings}</div>
            </div>
          </div>

          <div className="glass-card" style={{ marginTop: 22, background: 'rgba(7, 8, 18, 0.55)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: '0 0 4px' }}>Select Your Seats</h3>
                <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                  Click any available seat below. Held and confirmed seats are locked by the database and cannot be selected by other users.
                </p>
              </div>
              {selectedSeats.length > 0 && (
                <button type="button" className="btn btn-glass btn-sm" onClick={onClearSeats}>
                  Clear Selection
                </button>
              )}
            </div>

            <div className="seat-legend">
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'rgba(255,255,255,0.06)' }} /> Available
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'rgba(245,158,11,0.35)', borderColor: '#f59e0b' }} /> Held (Locked 2m)
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'rgba(16,185,129,0.35)', borderColor: '#10b981' }} /> Confirmed (Sold)
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--gradient)', borderColor: '#c4b5fd' }} /> Your Selection ({selectedSeats.length})
              </span>
            </div>

            <div className="seat-map">
              {Array.from({ length: event.capacity }, (_, idx) => {
                const seatNum = idx + 1;
                const isConfirmed = confirmedSet.has(seatNum);
                const isHeld = heldSet.has(seatNum);
                const isSelected = selectedSet.has(seatNum);

                let cls = 'seat-btn';
                if (isConfirmed) cls += ' confirmed';
                else if (isHeld) cls += ' held';
                else if (isSelected) cls += ' selected';

                return (
                  <button
                    key={seatNum}
                    type="button"
                    className={cls}
                    disabled={isConfirmed || isHeld}
                    title={
                      isConfirmed
                        ? `Seat #${seatNum} — Confirmed & Locked`
                        : isHeld
                        ? `Seat #${seatNum} — Temporarily Held`
                        : `Click to select Seat #${seatNum}`
                    }
                    onClick={() => onToggleSeat(seatNum)}
                  >
                    S{seatNum}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: 18 }}>
              <div className="capacity-box" style={{ padding: '8px 14px' }}>
                <span className="muted" style={{ fontSize: 12.5 }}>Selected: </span>
                <strong>
                  {selectedSeats.length > 0
                    ? `Seat${selectedSeats.length > 1 ? 's' : ''} #${selectedSeats.join(', #')}`
                    : 'None (click seats above)'}
                </strong>
                {selectedSeats.length > 0 && event.price > 0 && (
                  <span style={{ marginLeft: 10, color: '#34d399', fontWeight: 700 }}>
                    Total: ${totalPreview}
                  </span>
                )}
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
                disabled={soldOut || busy || selectedSeats.length === 0}
                onClick={onReserveHold}
              >
                {soldOut
                  ? 'Sold Out'
                  : busy
                  ? 'Locking Seats...'
                  : `Hold ${selectedSeats.length} Selected Seat(s)`}
              </button>
            </div>

            {activeHoldForEvent && (
              <div
                className="ticket-card"
                style={{ marginTop: 18, borderColor: 'rgba(245, 158, 11, 0.45)' }}
              >
                <div>
                  <strong>Active Hold Ready for QR Payment</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {activeHoldForEvent.seat_numbers?.length
                      ? `Seats #${activeHoldForEvent.seat_numbers.join(', #')}`
                      : `${activeHoldForEvent.seats} seat(s)`}{' '}
                    &middot; Complete QR payment before timer hits 00:00
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="countdown">
                    <Clock size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    {formatRemaining(activeHoldForEvent.expires_at, now).text}
                  </span>
                  <button
                    type="button"
                    className="btn btn-gradient btn-sm"
                    disabled={busy}
                    onClick={() => onOpenQrPay(activeHoldForEvent)}
                  >
                    <QrCode size={15} /> Pay via QR &amp; Lock Seats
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
