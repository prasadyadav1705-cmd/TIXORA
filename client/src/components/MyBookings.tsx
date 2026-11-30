import { motion } from 'framer-motion';
import { Clock, QrCode, XCircle, RefreshCw } from 'lucide-react';
import { BookingItem, HoldItem } from '../types';
import { formatRemaining } from '../utils/eventMedia';

interface MyBookingsProps {
  holds: HoldItem[];
  bookings: BookingItem[];
  now: number;
  busyId: string | null;
  onRefresh: () => void;
  onOpenQrPay: (hold: HoldItem) => void;
  onCancelHold: (holdId: string) => void;
  onCancelBooking: (bookingId: string) => void;
}

export function MyBookings({
  holds,
  bookings,
  now,
  busyId,
  onRefresh,
  onOpenQrPay,
  onCancelHold,
  onCancelBooking,
}: MyBookingsProps) {
  const activeHolds = holds.filter((h) => h.status === 'ACTIVE');
  const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
  const historyItems = [
    ...holds
      .filter((h) => h.status === 'EXPIRED' || h.status === 'CANCELLED')
      .map((h) => ({
        id: h.id,
        title: h.event_name || h.event_id,
        seats: h.seats,
        seatNumbers: h.seat_numbers,
        status: `HOLD ${h.status}`,
        time: h.updated_at,
      })),
    ...bookings
      .filter((b) => b.status === 'CANCELLED')
      .map((b) => ({
        id: b.id,
        title: b.event_name || b.event_id,
        seats: b.seats,
        seatNumbers: b.seat_numbers,
        status: 'BOOKING CANCELLED',
        time: b.cancelled_at || b.created_at,
      })),
  ].sort((a, b) => b.time - a.time);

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
          <h2>My Digital Tickets &amp; Holds</h2>
          <p className="muted">
            Complete QR payment within 120 seconds to lock your selected seats permanently.
          </p>
        </div>
        <button type="button" className="btn btn-glass btn-sm" onClick={onRefresh}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div style={{ marginBottom: 28 }}>
        <h3 style={{ fontSize: 14, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Active Holds ({activeHolds.length})
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {activeHolds.length === 0 ? (
            <div className="glass-card"><p className="muted" style={{ margin: 0 }}>No active holds.</p></div>
          ) : (
            activeHolds.map((h) => {
              const { text } = formatRemaining(h.expires_at, now);
              return (
                <div key={h.id} className="ticket-card">
                  <div>
                    <strong style={{ fontSize: 17 }}>{h.event_name || h.event_id}</strong>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {h.event_venue || 'Venue TBA'} &middot; {h.event_date || 'Date TBA'} &middot;{' '}
                      <strong>
                        {h.seat_numbers?.length ? `Seats #${h.seat_numbers.join(', #')}` : `${h.seats} seat(s)`}
                      </strong>
                    </div>
                    <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="badge badge-active">ACTIVE HOLD</span>
                      <span className="muted" style={{ fontSize: 12 }}>Ref: <code>{h.id.slice(0, 8)}</code></span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="countdown">
                      <Clock size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                      {text}
                    </span>
                    <button
                      type="button"
                      className="btn btn-gradient btn-sm"
                      disabled={busyId === h.id}
                      onClick={() => onOpenQrPay(h)}
                    >
                      <QrCode size={15} /> {busyId === h.id ? 'Confirming...' : 'Pay via QR & Confirm'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyId === h.id}
                      onClick={() => onCancelHold(h.id)}
                    >
                      <XCircle size={15} /> Cancel Hold
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div style={{ marginBottom: 28 }}>
        <h3 style={{ fontSize: 14, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Confirmed Digital Tickets ({confirmedBookings.length})
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {confirmedBookings.length === 0 ? (
            <div className="glass-card"><p className="muted" style={{ margin: 0 }}>No confirmed bookings yet.</p></div>
          ) : (
            confirmedBookings.map((b) => (
              <div key={b.id} className="ticket-card">
                <div>
                  <strong style={{ fontSize: 17 }}>{b.event_name || b.event_id}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {b.event_venue || 'Venue TBA'} &middot; {b.event_date || 'Date TBA'} &middot;{' '}
                    <strong>
                      {b.seat_numbers?.length ? `Seats #${b.seat_numbers.join(', #')}` : `${b.seats} seat(s)`}
                    </strong>
                  </div>
                  <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="badge badge-confirmed">CONFIRMED &amp; LOCKED</span>
                    <span className="badge">{b.payment_method || 'QR'} &middot; ${Number(b.amount || 0).toFixed(2)} &middot; {b.payment_status || 'PAID'}</span>
                    <span className="muted" style={{ fontSize: 12 }}>
                      Ticket Ref: <code>{b.id.slice(0, 8).toUpperCase()}</code>
                      {b.payment_ref ? ` · PayRef: ${b.payment_ref}` : ''}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busyId === b.id}
                  onClick={() => onCancelBooking(b.id)}
                >
                  Cancel Booking
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div>
        <h3 style={{ fontSize: 14, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          History (Expired &amp; Cancelled)
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {historyItems.length === 0 ? (
            <div className="glass-card"><p className="muted" style={{ margin: 0 }}>No expired or cancelled records.</p></div>
          ) : (
            historyItems.map((item) => (
              <div key={item.id} className="ticket-card" style={{ opacity: 0.78 }}>
                <div>
                  <strong>{item.title}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {item.seatNumbers?.length ? `Seats #${item.seatNumbers.join(', #')}` : `${item.seats} seat(s)`} &middot; Ref: <code>{item.id.slice(0, 8)}</code>
                  </div>
                </div>
                <span className="badge badge-muted">{item.status}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </motion.div>
  );
}
