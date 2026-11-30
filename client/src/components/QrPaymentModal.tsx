import { useMemo, useState } from 'react';
import { QrCode, CreditCard, Landmark, ShieldCheck, Clock, X } from 'lucide-react';
import { HoldItem } from '../types';
import { formatRemaining } from '../utils/eventMedia';

type PayMethod = 'QR' | 'CARD' | 'NETBANKING';

interface QrPaymentModalProps {
  hold: HoldItem;
  now: number;
  busy: boolean;
  onConfirmPaid: (holdId: string, paymentMethod: string, paymentRef: string) => void;
  onReleaseHold: (holdId: string) => void;
  onClose: () => void;
}

export function QrPaymentModal({
  hold,
  now,
  busy,
  onConfirmPaid,
  onReleaseHold,
  onClose,
}: QrPaymentModalProps) {
  const [method, setMethod] = useState<PayMethod>('QR');
  const [upiId, setUpiId] = useState('guest@upi');
  const [cardNum, setCardNum] = useState('4242 •••• •••• 4242');
  const [cardExp, setCardExp] = useState('12/28');
  const [bank, setBank] = useState('HDFC Bank');

  const paymentRef = useMemo(
    () => `TIX-${hold.id.slice(0, 8).toUpperCase()}`,
    [hold.id]
  );
  const unitPrice = Number(hold.event_price || 0);
  const totalAmount = (unitPrice * hold.seats).toFixed(2);
  const { text, diffSec } = formatRemaining(hold.expires_at, now);

  // High-density 17x17 QR matrix seeded from hold.id
  const cells = useMemo(() => {
    const size = 17;
    const out: boolean[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const tl = r < 5 && c < 5;
        const tr = r < 5 && c >= size - 5;
        const bl = r >= size - 5 && c < 5;
        if (tl || tr || bl) {
          const lr = tl ? r : tr ? r : r - (size - 5);
          const lc = tl ? c : tr ? c - (size - 5) : c;
          const border = lr === 0 || lr === 4 || lc === 0 || lc === 4;
          const center = lr === 2 && lc === 2;
          out.push(border || center);
        } else {
          const idx = r * size + c;
          const ch = hold.id.charCodeAt(idx % hold.id.length) || 11;
          out.push(((ch * (idx + 7)) % 7) < 3);
        }
      }
    }
    return out;
  }, [hold.id]);

  return (
    <div className="qr-backdrop" role="dialog" aria-modal="true" aria-label="TIXORA Temporary Checkout">
      <div className="qr-modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <span className="badge badge-violet">TIXORA TEMPORARY CHECKOUT</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        <div className="checkout-grid">
          {/* Left Column: Hold Summary */}
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: 'rgba(15, 17, 36, 0.8)' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.08em', color: '#a78bfa' }}>
                  HOLD SUMMARY
                </span>
                <span className="countdown" style={{ fontSize: 12.5, padding: '3px 10px' }}>
                  <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {text} remaining
                </span>
              </div>

              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>{hold.event_name || 'Event Reservation'}</h3>
              <p className="muted" style={{ margin: '0 0 18px', fontSize: 13 }}>
                {hold.event_date || 'Date TBA'} &middot; {hold.event_venue || 'Venue TBA'}
              </p>

              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Held Seats</span>
                  <strong>
                    {hold.seats}{' '}
                    {hold.seat_numbers?.length ? `(S${hold.seat_numbers.join(', S')})` : ''}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Price per Seat</span>
                  <strong>{unitPrice > 0 ? `$${unitPrice.toFixed(2)}` : 'FREE'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: 10, fontSize: 16 }}>
                  <strong>Total Payable</strong>
                  <strong style={{ color: '#38bdf8' }}>
                    {Number(totalAmount) > 0 ? `$${totalAmount}` : 'FREE'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="capacity-box" style={{ marginTop: 18, fontSize: 12.5, color: 'var(--muted)', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <ShieldCheck size={16} color="#34d399" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Protected by deterministic client-persisted idempotency keys. Retrying on network drop never books twice.
              </span>
            </div>
          </div>

          {/* Right Column: Choose Payment Method */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: 21 }}>Choose Payment Method</h3>
              <p className="muted" style={{ margin: '0 0 16px', fontSize: 13 }}>
                Payments record atomically with your booking &amp; lock your selected seats.
              </p>

              <div className="pay-tabs">
                <button
                  type="button"
                  className={`pay-tab ${method === 'QR' ? 'active' : ''}`}
                  onClick={() => setMethod('QR')}
                >
                  <QrCode size={18} />
                  <span>UPI / QR Code</span>
                </button>
                <button
                  type="button"
                  className={`pay-tab ${method === 'CARD' ? 'active' : ''}`}
                  onClick={() => setMethod('CARD')}
                >
                  <CreditCard size={18} />
                  <span>Card</span>
                </button>
                <button
                  type="button"
                  className={`pay-tab ${method === 'NETBANKING' ? 'active' : ''}`}
                  onClick={() => setMethod('NETBANKING')}
                >
                  <Landmark size={18} />
                  <span>NetBanking</span>
                </button>
              </div>

              {method === 'QR' && (
                <div className="capacity-box" style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div className="qr-box">
                    <svg width="144" height="144" viewBox="0 0 17 17" shapeRendering="crispEdges">
                      {cells.map((on, idx) =>
                        on ? (
                          <rect
                            key={idx}
                            x={idx % 17}
                            y={Math.floor(idx / 17)}
                            width="1"
                            height="1"
                            fill="#0b0d1f"
                          />
                        ) : null
                      )}
                    </svg>
                  </div>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <strong style={{ fontSize: 14 }}>
                      Instant QR &middot; {Number(totalAmount) > 0 ? `$${totalAmount}` : 'FREE'}
                    </strong>
                    <p className="muted" style={{ fontSize: 12, margin: '6px 0 10px' }}>
                      Scan the generated QR code or enter your UPI ID below, then click Pay &amp; Confirm.
                    </p>
                    <div className="field">
                      <label htmlFor="upi-id" style={{ fontSize: 11.5 }}>UPI ID (optional)</label>
                      <input
                        id="upi-id"
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {method === 'CARD' && (
                <div className="capacity-box form" style={{ gap: 10 }}>
                  <div className="field">
                    <label>Card Number</label>
                    <input value={cardNum} onChange={(e) => setCardNum(e.target.value)} />
                  </div>
                  <div className="grid-2">
                    <div className="field">
                      <label>Expiry</label>
                      <input value={cardExp} onChange={(e) => setCardExp(e.target.value)} />
                    </div>
                    <div className="field">
                      <label>Ref</label>
                      <input value={paymentRef} readOnly />
                    </div>
                  </div>
                </div>
              )}

              {method === 'NETBANKING' && (
                <div className="capacity-box form" style={{ gap: 10 }}>
                  <div className="field">
                    <label>Select Bank</label>
                    <select value={bank} onChange={(e) => setBank(e.target.value)}>
                      <option value="HDFC Bank">HDFC Bank</option>
                      <option value="ICICI Bank">ICICI Bank</option>
                      <option value="State Bank of India">State Bank of India</option>
                      <option value="Axis Bank">Axis Bank</option>
                    </select>
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Payment Reference: <code>{paymentRef}</code>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-gradient"
                style={{ flex: 1 }}
                disabled={busy || diffSec === 0}
                onClick={() => onConfirmPaid(hold.id, method, paymentRef)}
              >
                <ShieldCheck size={16} />
                {diffSec === 0
                  ? 'Hold Expired'
                  : busy
                  ? 'Confirming...'
                  : Number(totalAmount) > 0
                  ? `Pay $${totalAmount} & Confirm`
                  : 'Confirm & Lock Seats'}
              </button>
              <button
                type="button"
                className="btn btn-glass"
                disabled={busy}
                onClick={() => onReleaseHold(hold.id)}
              >
                Release Hold
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
