import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Calendar, MapPin, QrCode, Clock, Sparkles, Box, Grid, ZoomIn, ZoomOut } from 'lucide-react';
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

interface SeatCell {
  num: number;
  col: number;
  rowLabel: string;
  tierName: string;
  extraClass: string;
}

interface SeatRowGroup {
  rowLabel: string;
  tierName: string;
  left: SeatCell[];
  right: SeatCell[];
}

function buildRows(category: string, capacity: number): {
  rows: SeatRowGroup[];
  stageLabel: string;
} {
  const cat = String(category || '').toLowerCase();
  const isBus = cat === 'bus';
  const displayCapacity = Math.max(capacity, isBus ? 36 : 98);
  const perRow = isBus ? 4 : 14;
  const splitCol = Math.ceil(perRow / 2);
  const totalRows = Math.ceil(displayCapacity / perRow);
  const rowLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  const rows: SeatRowGroup[] = [];
  let seatNum = 1;
  let rIdx = 0;

  while (seatNum <= displayCapacity) {
    const rowLabel = isBus ? `R${rIdx + 1}` : rowLetters[rIdx] || `R${rIdx + 1}`;
    const tierName = isBus
      ? rIdx < 2
        ? 'Ladies Reserved'
        : rIdx >= totalRows - 2
        ? 'Sleeper Berths'
        : 'Gents / General'
      : cat === 'sports'
      ? rIdx < 3
        ? 'VIP Box / Balcony'
        : rIdx < 6
        ? 'First Class Bowl'
        : 'Second Class Stands'
      : rIdx < 3
      ? 'Balcony / VIP'
      : rIdx < 6
      ? 'First Class'
      : 'Second Class';

    const left: SeatCell[] = [];
    const right: SeatCell[] = [];

    for (let c = 1; c <= perRow && seatNum <= displayCapacity; c++) {
      let extraClass = '';
      if (isBus) {
        if (rIdx < 2) extraClass = 'bus-ladies';
        else if (rIdx >= totalRows - 2) extraClass = 'bus-sleeper';
      }
      const cell: SeatCell = {
        num: seatNum,
        col: c,
        rowLabel,
        tierName,
        extraClass,
      };
      if (c <= splitCol) left.push(cell);
      else right.push(cell);
      seatNum++;
    }

    rows.push({ rowLabel, tierName, left, right });
    rIdx++;
  }

  const stageLabel = isBus
    ? 'BUS DRIVER CABIN (FRONT)'
    : cat === 'movies'
    ? 'IMAX / SCREEN FRONT'
    : cat === 'sports'
    ? 'STADIUM PITCH / ARENA'
    : 'STAGE / SCREEN FRONT';

  return { rows, stageLabel };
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
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [povMode, setPovMode] = useState<'hall' | 'seat'>('hall');
  const [zoom, setZoom] = useState(100);

  const soldOut = event.available <= 0;
  const heldSet = new Set(event.held_seats || []);
  const confirmedSet = new Set(event.confirmed_seats || []);
  const selectedSet = new Set(selectedSeats);
  const totalPreview = ((event.price || 0) * selectedSeats.length).toFixed(2);

  const { rows, stageLabel } = useMemo(
    () => buildRows(event.category, event.capacity),
    [event.category, event.capacity]
  );

  // Map seat numbers to human labels like "F7"
  const seatLabelMap = useMemo(() => {
    const map = new Map<number, SeatCell>();
    rows.forEach((r) => {
      r.left.forEach((c) => map.set(c.num, c));
      r.right.forEach((c) => map.set(c.num, c));
    });
    return map;
  }, [rows]);

  // Pick Best Available Center Seat (prefer First Class, fallback to any open seat)
  function pickBestSeat() {
    const preferred: SeatCell[] = [];
    const allCells: SeatCell[] = [];
    rows.forEach((r) => {
      allCells.push(...r.left, ...r.right);
      if (r.tierName.includes('First Class') || r.tierName.includes('Gents')) {
        preferred.push(...r.left, ...r.right);
      }
    });
    const openPreferred = preferred.filter(
      (c) => c.num <= event.capacity && !heldSet.has(c.num) && !confirmedSet.has(c.num)
    );
    const open =
      openPreferred.length > 0
        ? openPreferred
        : allCells.filter(
            (c) => c.num <= event.capacity && !heldSet.has(c.num) && !confirmedSet.has(c.num)
          );
    if (open.length === 0) return;
    open.sort((a, b) => Math.abs(a.col - 7) - Math.abs(b.col - 7));
    const best = open[0];
    if (!selectedSet.has(best.num)) {
      onToggleSeat(best.num);
    }
  }

  const lastSelected = selectedSeats.length > 0 ? seatLabelMap.get(selectedSeats[selectedSeats.length - 1]) : null;
  const sightlineScore = lastSelected
    ? Math.max(72, 96 - Math.abs(lastSelected.col - 7) * 3)
    : 90;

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
        <div style={{ position: 'relative', height: 250 }}>
          <img
            src={event.image_url || getEventCover(event.category)}
            alt={event.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <div className="hero-overlay" />
          <div style={{ position: 'absolute', bottom: 22, left: 26, right: 26, zIndex: 2 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="badge badge-violet">{event.category}</span>
              {event.city && <span className="badge">{event.city}</span>}
              <span className="badge">{event.price > 0 ? `$${event.price} / seat` : 'Free Entry'}</span>
            </div>
            <h2 style={{ margin: '10px 0 6px', fontSize: 'clamp(24px, 4vw, 36px)' }}>{event.name}</h2>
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

        <div style={{ padding: 26 }}>
          {event.description && (
            <p style={{ color: 'var(--muted)', marginTop: 0, marginBottom: 18, fontSize: 15 }}>
              {event.description}
            </p>
          )}

          <div className="glass-card" style={{ background: 'rgba(7, 8, 18, 0.35)' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>
              3D Auditorium Hall &amp; First-Person Seat View
            </h3>
            <p className="muted" style={{ margin: '0 0 16px', fontSize: 13.5 }}>
              Preview your exact first-person view from any seat, inspect the full 3D Hall, or switch to 2D Theater Map to lock seats atomically for 120s.
            </p>

            <div className="seat-toolbar">
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <div className="seat-view-pills">
                  <button
                    type="button"
                    className={`seat-view-pill ${viewMode === '3d' ? 'active' : ''}`}
                    onClick={() => setViewMode('3d')}
                  >
                    <Box size={14} /> 3D Hall &amp; Seat POV
                  </button>
                  <button
                    type="button"
                    className={`seat-view-pill ${viewMode === '2d' ? 'active' : ''}`}
                    onClick={() => setViewMode('2d')}
                  >
                    <Grid size={14} /> 2D Seat Map
                  </button>
                </div>

                {viewMode === '3d' && (
                  <div className="seat-view-pills">
                    <button
                      type="button"
                      className={`seat-view-pill ${povMode === 'hall' ? 'active' : ''}`}
                      onClick={() => setPovMode('hall')}
                    >
                      Hall (Full Bowl)
                    </button>
                    <button
                      type="button"
                      className={`seat-view-pill ${povMode === 'seat' ? 'active' : ''}`}
                      onClick={() => setPovMode('seat')}
                    >
                      Seat (First-Person POV)
                    </button>
                  </div>
                )}

                <button type="button" className="btn btn-glass btn-sm" onClick={pickBestSeat}>
                  <Sparkles size={14} color="#34d399" /> Best Seats
                </button>

                {selectedSeats.length > 0 && (
                  <button type="button" className="btn btn-glass btn-sm" onClick={onClearSeats}>
                    Clear ({selectedSeats.length})
                  </button>
                )}
              </div>
            </div>

            <div className={`hall-canvas ${viewMode === '3d' ? 'hall-3d-stage' : ''}`}>
              <div className="hall-canvas-top">
                <span className="muted" style={{ fontSize: 13 }}>
                  {viewMode === '3d' && povMode === 'seat'
                    ? lastSelected
                      ? `First-person sightline from ${lastSelected.rowLabel}${lastSelected.col} (${lastSelected.tierName})`
                      : 'Select any green seat to preview first-person POV'
                    : 'Tap any green seat to reserve'}
                </span>
                <div className="zoom-pill">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoom((z) => Math.max(80, z - 10))}
                  >
                    <ZoomOut size={14} />
                  </button>
                  <span>{zoom}%</span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoom((z) => Math.min(130, z + 10))}
                  >
                    <ZoomIn size={14} />
                  </button>
                </div>
              </div>

              {viewMode === '3d' && povMode === 'seat' ? (
                <div
                  style={{
                    padding: '28px 18px',
                    borderRadius: 14,
                    background: 'radial-gradient(circle at 50% 25%, rgba(16, 185, 129, 0.16), rgba(7, 8, 18, 0.9) 70%)',
                    border: '1px solid var(--border-subtle)',
                    textAlign: 'center',
                    transform: `scale(${zoom / 100})`,
                    transformOrigin: 'top center',
                  }}
                >
                  <div
                    style={{
                      width: '74%',
                      maxWidth: 420,
                      height: 84,
                      margin: '0 auto 22px',
                      borderRadius: 12,
                      border: '2px solid rgba(16, 185, 129, 0.65)',
                      background: 'linear-gradient(180deg, rgba(16, 185, 129, 0.28), rgba(15, 23, 42, 0.85))',
                      boxShadow: '0 14px 36px rgba(16, 185, 129, 0.35)',
                      display: 'grid',
                      placeItems: 'center',
                      transform: `perspective(420px) rotateX(12deg) translateX(${lastSelected ? (7 - lastSelected.col) * 4 : 0}px)`,
                      transition: 'transform 0.25s ease',
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.18em', color: '#fff' }}>
                      {stageLabel}
                    </span>
                  </div>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {lastSelected
                      ? `Viewing from ${lastSelected.rowLabel}${lastSelected.col} · ${sightlineScore}% Sightline Score · ${lastSelected.tierName}`
                      : 'Switch to 2D Seat Map or Hall Bowl to pick a seat'}
                  </div>
                </div>
              ) : (
                <div
                  className={`hall-rows ${viewMode === '3d' ? 'hall-3d-bowl' : ''}`}
                  style={{ transform: `${viewMode === '3d' ? 'rotateX(16deg) ' : ''}scale(${zoom / 100})` }}
                >
                {rows.map((row, idx) => {
                  const showTierHeader = idx === 0 || row.tierName !== rows[idx - 1].tierName;
                  return (
                  <div key={row.rowLabel} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
                    {showTierHeader && (
                      <div className="tier-divider">{row.tierName}</div>
                    )}
                    <div className="seat-row">
                      <span className="seat-row-label">{row.rowLabel}</span>
                      {row.left.map((cell) => {
                        const isOutOfCap = cell.num > event.capacity;
                        const isConfirmed = isOutOfCap || confirmedSet.has(cell.num);
                        const isHeld = !isOutOfCap && heldSet.has(cell.num);
                        const isSelected = !isOutOfCap && selectedSet.has(cell.num);
                        let cls = `seat-node ${cell.extraClass}`;
                        if (isConfirmed) cls += ' confirmed';
                        else if (isHeld) cls += ' held';
                        else if (isSelected) cls += ' selected';
                        return (
                          <button
                            key={cell.num}
                            type="button"
                            className={cls}
                            disabled={isConfirmed || isHeld}
                            title={
                              isOutOfCap
                                ? `${row.rowLabel}${cell.col} (${cell.tierName}) — Reserved`
                                : `${row.rowLabel}${cell.col} (${cell.tierName}) — Seat #${cell.num}`
                            }
                            onClick={() => onToggleSeat(cell.num)}
                          >
                            {cell.col}
                          </button>
                        );
                      })}
                      <span className="seat-aisle" />
                      {row.right.map((cell) => {
                        const isOutOfCap = cell.num > event.capacity;
                        const isConfirmed = isOutOfCap || confirmedSet.has(cell.num);
                        const isHeld = !isOutOfCap && heldSet.has(cell.num);
                        const isSelected = !isOutOfCap && selectedSet.has(cell.num);
                        let cls = `seat-node ${cell.extraClass}`;
                        if (isConfirmed) cls += ' confirmed';
                        else if (isHeld) cls += ' held';
                        else if (isSelected) cls += ' selected';
                        return (
                          <button
                            key={cell.num}
                            type="button"
                            className={cls}
                            disabled={isConfirmed || isHeld}
                            title={
                              isOutOfCap
                                ? `${row.rowLabel}${cell.col} (${cell.tierName}) — Reserved`
                                : `${row.rowLabel}${cell.col} (${cell.tierName}) — Seat #${cell.num}`
                            }
                            onClick={() => onToggleSeat(cell.num)}
                          >
                            {cell.col}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  );
                })}

                <div className="stage-glow-bar">
                  <div className="stage-glow-line" />
                  <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.16em', color: 'var(--muted)' }}>
                    {stageLabel} &bull; {event.available}/{event.capacity} OPEN
                  </div>
                </div>
              </div>
              )}
            </div>

            <div className="seat-legend-card">
              <div className="seat-legend">
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: 'rgba(16,185,129,0.15)', borderColor: '#10b981' }} /> Open
                </span>
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: '#10b981', borderColor: '#6ee7b7' }} /> Selected ({selectedSeats.length})
                </span>
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: '#f59e0b', borderColor: '#fbbf24' }} /> Locked (Hold)
                </span>
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: 'rgba(148,163,184,0.45)', borderColor: 'rgba(148,163,184,0.65)' }} /> Booked
                </span>
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                Toggle Seat (first-person POV) vs Hall (full bowl)
              </div>
            </div>

            <div className="sightline-card">
              <div className="sightline-ring">{sightlineScore}</div>
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--muted)' }}>
                  YOUR SEAT SIGHTLINE
                </div>
                <strong style={{ fontSize: 14 }}>
                  {lastSelected
                    ? `${lastSelected.rowLabel}${lastSelected.col} • ${sightlineScore >= 85 ? 'Great Stage Sightline' : 'Clear Side View'} (${lastSelected.tierName})`
                    : 'Tap any green seat or Best Seats to preview sightline'}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: 18 }}>
              <div className="capacity-box" style={{ padding: '8px 14px' }}>
                <span className="muted" style={{ fontSize: 12.5 }}>Selected: </span>
                <strong>
                  {selectedSeats.length > 0
                    ? selectedSeats
                        .map((n) => {
                          const c = seatLabelMap.get(n);
                          return c ? `${c.rowLabel}${c.col}` : `#${n}`;
                        })
                        .join(', ')
                    : 'Tap any green seat above'}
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
