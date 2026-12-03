import { useMemo } from 'react';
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

interface SeatTier {
  title: string;
  subtitle: string;
  seats: { num: number; label: string; className: string }[];
}

function buildSeatTiers(category: string, capacity: number): { stageLabel: string; tiers: SeatTier[] } {
  const cat = String(category || '').toLowerCase();
  const all = Array.from({ length: capacity }, (_, i) => i + 1);

  if (cat === 'bus') {
    const ladiesEnd = Math.max(1, Math.floor(capacity * 0.25));
    const gentsEnd = Math.max(ladiesEnd + 1, Math.floor(capacity * 0.65));
    return {
      stageLabel: 'BUS DRIVER CABIN (FRONT)',
      tiers: [
        {
          title: 'Ladies Reserved Seats',
          subtitle: 'Pink Zone (Front Rows)',
          seats: all.slice(0, ladiesEnd).map((n, idx) => ({
            num: n,
            label: `L${idx + 1}`,
            className: 'bus-ladies',
          })),
        },
        {
          title: 'Gents / General Seats',
          subtitle: 'Standard Seater Deck',
          seats: all.slice(ladiesEnd, gentsEnd).map((n, idx) => ({
            num: n,
            label: `G${idx + 1}`,
            className: 'bus-gents',
          })),
        },
        {
          title: 'Sleeper Berths',
          subtitle: 'Upper / Lower Recliner Berths',
          seats: all.slice(gentsEnd).map((n, idx) => ({
            num: n,
            label: `SL${idx + 1}`,
            className: 'bus-sleeper',
          })),
        },
      ].filter((t) => t.seats.length > 0),
    };
  }

  if (cat === 'sports') {
    const vipEnd = Math.max(1, Math.floor(capacity * 0.15));
    const lowerEnd = Math.max(vipEnd + 1, Math.floor(capacity * 0.6));
    return {
      stageLabel: 'STADIUM PITCH / ARENA',
      tiers: [
        {
          title: 'VIP Pavilion Box',
          subtitle: 'Front-Row Hospitality',
          seats: all.slice(0, vipEnd).map((n, idx) => ({
            num: n,
            label: `VIP${idx + 1}`,
            className: 'tier-vip',
          })),
        },
        {
          title: 'Lower Bowl',
          subtitle: 'Close-to-Action Tier',
          seats: all.slice(vipEnd, lowerEnd).map((n, idx) => ({
            num: n,
            label: `LB${idx + 1}`,
            className: 'tier-first',
          })),
        },
        {
          title: 'Upper Stand',
          subtitle: 'Panoramic Stadium View',
          seats: all.slice(lowerEnd).map((n, idx) => ({
            num: n,
            label: `UP${idx + 1}`,
            className: 'tier-balcony',
          })),
        },
      ].filter((t) => t.seats.length > 0),
    };
  }

  if (cat === 'technology' || cat === 'conferences' || cat === 'workshops') {
    const vipEnd = Math.max(1, Math.floor(capacity * 0.2));
    const stdEnd = Math.max(vipEnd + 1, Math.floor(capacity * 0.7));
    return {
      stageLabel: 'MAIN STAGE / SPEAKER PODIUM',
      tiers: [
        {
          title: 'VIP Front Row',
          subtitle: 'Speaker Lounge Access',
          seats: all.slice(0, vipEnd).map((n, idx) => ({
            num: n,
            label: `VIP${idx + 1}`,
            className: 'tier-vip',
          })),
        },
        {
          title: 'Delegate / First Class',
          subtitle: 'Main Auditorium Floor',
          seats: all.slice(vipEnd, stdEnd).map((n, idx) => ({
            num: n,
            label: `D${idx + 1}`,
            className: 'tier-first',
          })),
        },
        {
          title: 'Gallery / Balcony',
          subtitle: 'Upper Tier Seating',
          seats: all.slice(stdEnd).map((n, idx) => ({
            num: n,
            label: `B${idx + 1}`,
            className: 'tier-balcony',
          })),
        },
      ].filter((t) => t.seats.length > 0),
    };
  }

  // Concert / Music / Movies 4-tier layout
  const isMovie = cat === 'movies' || cat === 'movie';
  const vipEnd = Math.max(1, Math.floor(capacity * 0.15));
  const firstEnd = Math.max(vipEnd + 1, Math.floor(capacity * 0.45));
  const secondEnd = Math.max(firstEnd + 1, Math.floor(capacity * 0.75));
  return {
    stageLabel: isMovie ? 'IMAX / DOLBY CINEMA SCREEN' : 'LIVE STAGE / SCREEN',
    tiers: [
      {
        title: isMovie ? 'VIP Recliner' : 'VIP Seats',
        subtitle: isMovie ? 'Luxury Lounger Row' : 'Front Row Lounge',
        seats: all.slice(0, vipEnd).map((n, idx) => ({
          num: n,
          label: `VIP${idx + 1}`,
          className: 'tier-vip',
        })),
      },
      {
        title: 'First Class',
        subtitle: 'Prime Acoustic Center',
        seats: all.slice(vipEnd, firstEnd).map((n, idx) => ({
          num: n,
          label: `FC${idx + 1}`,
          className: 'tier-first',
        })),
      },
      {
        title: 'Second Class',
        subtitle: 'Main Floor',
        seats: all.slice(firstEnd, secondEnd).map((n, idx) => ({
          num: n,
          label: `SC${idx + 1}`,
          className: '',
        })),
      },
      {
        title: 'Balcony',
        subtitle: 'Elevated Panoramic View',
        seats: all.slice(secondEnd).map((n, idx) => ({
          num: n,
          label: `B${idx + 1}`,
          className: 'tier-balcony',
        })),
      },
    ].filter((t) => t.seats.length > 0),
  };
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

  const { stageLabel, tiers } = useMemo(
    () => buildSeatTiers(event.category, event.capacity),
    [event.category, event.capacity]
  );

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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="badge badge-violet">{event.category}</span>
              {event.city && <span className="badge">{event.city}</span>}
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

          <div className="glass-card" style={{ marginTop: 22, background: 'rgba(7, 8, 18, 0.35)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: '0 0 4px' }}>Select Your Seats ({event.category} Layout)</h3>
                <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                  Click any available seat in any tier. Held &amp; confirmed seats are locked at the database level.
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
                <span className="legend-dot" style={{ background: 'var(--gradient)', borderColor: '#c4b5fd' }} /> Selected ({selectedSeats.length})
              </span>
            </div>

            <div className="stage-banner">{stageLabel}</div>

            {tiers.map((tier) => (
              <div key={tier.title} className="seat-tier">
                <div className="seat-tier-header">
                  <span>{tier.title}</span>
                  <span>{tier.subtitle}</span>
                </div>
                <div className="seat-map" style={{ margin: 0 }}>
                  {tier.seats.map(({ num, label, className }) => {
                    const isConfirmed = confirmedSet.has(num);
                    const isHeld = heldSet.has(num);
                    const isSelected = selectedSet.has(num);

                    let cls = `seat-btn ${className}`;
                    if (isConfirmed) cls += ' confirmed';
                    else if (isHeld) cls += ' held';
                    else if (isSelected) cls += ' selected';

                    return (
                      <button
                        key={num}
                        type="button"
                        className={cls}
                        disabled={isConfirmed || isHeld}
                        title={
                          isConfirmed
                            ? `${label} (Seat #${num}) — Confirmed & Locked`
                            : isHeld
                            ? `${label} (Seat #${num}) — Temporarily Held`
                            : `Click to select ${label} (Seat #${num})`
                        }
                        onClick={() => onToggleSeat(num)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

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
                  <strong>Active Hold Ready for Payment</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {activeHoldForEvent.seat_numbers?.length
                      ? `Seats #${activeHoldForEvent.seat_numbers.join(', #')}`
                      : `${activeHoldForEvent.seats} seat(s)`}{' '}
                    &middot; Complete checkout before timer hits 00:00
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
                    <QrCode size={15} /> Pay &amp; Lock Seats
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
