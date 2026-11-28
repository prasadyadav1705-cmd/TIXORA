import { FormEvent, useState } from 'react';
import { motion } from 'framer-motion';
import { PlusCircle, CheckCircle, Edit3, Trash2, Users } from 'lucide-react';
import { BookingItem, EventItem } from '../types';

export interface EventPayload {
  name: string;
  capacity: number;
  category: string;
  venue: string;
  event_date: string;
  start_time: string;
  image_url: string;
  price: number;
  description: string;
}

interface OrganiserDashboardProps {
  section?: 'overview' | 'create' | 'my-events';
  events: EventItem[];
  reconcileResult: Record<string, string>;
  eventAttendees: Record<string, BookingItem[]>;
  onCreateEvent: (payload: EventPayload) => Promise<void>;
  onUpdateEvent: (eventId: string, payload: Partial<EventPayload>) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onLoadAttendees: (eventId: string) => void;
  onVerifyReconcile: (eventId: string) => void;
}

const CATEGORIES = ['Music', 'Concert', 'Sports', 'Technology', 'Workshops', 'Conferences', 'Bus'];

export function OrganiserDashboard({
  section = 'overview',
  events,
  reconcileResult,
  eventAttendees,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onLoadAttendees,
  onVerifyReconcile,
}: OrganiserDashboardProps) {
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('50');
  const [category, setCategory] = useState('Music');
  const [venue, setVenue] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [price, setPrice] = useState('0');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCapacity, setEditCapacity] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editCategory, setEditCategory] = useState('Music');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editPrice, setEditPrice] = useState('0');

  const totalCapacity = events.reduce((s, e) => s + e.capacity, 0);
  const totalHolds = events.reduce((s, e) => s + e.active_holds, 0);
  const totalConfirmed = events.reduce((s, e) => s + e.confirmed_bookings, 0);
  const totalAvailable = events.reduce((s, e) => s + e.available, 0);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await onCreateEvent({
        name,
        capacity: parseInt(capacity, 10),
        category,
        venue,
        event_date: eventDate,
        start_time: startTime,
        image_url: imageUrl,
        price: parseFloat(price || '0'),
        description,
      });
      setName('');
      setCapacity('50');
      setVenue('');
      setEventDate('');
      setStartTime('');
      setImageUrl('');
      setPrice('0');
      setDescription('');
    } finally {
      setCreating(false);
    }
  }

  function startEdit(ev: EventItem) {
    setEditingId(ev.id);
    setEditName(ev.name);
    setEditCapacity(String(ev.capacity));
    setEditVenue(ev.venue);
    setEditCategory(ev.category);
    setEditDate(ev.event_date);
    setEditTime(ev.start_time);
    setEditPrice(String(ev.price || 0));
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    await onUpdateEvent(editingId, {
      name: editName,
      capacity: parseInt(editCapacity, 10),
      venue: editVenue,
      category: editCategory,
      event_date: editDate,
      start_time: editTime,
      price: parseFloat(editPrice || '0'),
    });
    setEditingId(null);
  }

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
            {section === 'create'
              ? 'Create New Event'
              : section === 'my-events'
              ? 'My Events & Attendees'
              : 'Organiser Dashboard'}
          </h2>
          <p className="muted">
            Create fixed-capacity events, manage bookings, and verify database reconciliation (G1–G5).
          </p>
        </div>
      </div>

      {section === 'overview' && (
        <div className="stat-grid" style={{ marginBottom: 24 }}>
          <div className="stat-box">
            <div className="stat-label">My Events</div>
            <div className="stat-value">{events.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Capacity</div>
            <div className="stat-value">{totalCapacity}</div>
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

      {(section === 'overview' || section === 'create') && (
        <div className="glass-card glass-card-glow" style={{ maxWidth: 820, marginBottom: 28 }}>
          <h3 style={{ margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <PlusCircle size={18} color="#a78bfa" /> Create Event
          </h3>
          <form className="form" onSubmit={handleSubmit}>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="org-ev-name">Event Name *</label>
                <input
                  id="org-ev-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Neon Horizon Festival"
                />
              </div>
              <div className="field">
                <label htmlFor="org-ev-cap">Total Seat Capacity *</label>
                <input
                  id="org-ev-cap"
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-3">
              <div className="field">
                <label htmlFor="org-ev-cat">Category *</label>
                <select
                  id="org-ev-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="org-ev-venue">Venue *</label>
                <input
                  id="org-ev-venue"
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Grand Arena"
                />
              </div>
              <div className="field">
                <label htmlFor="org-ev-price">Ticket Price ($)</label>
                <input
                  id="org-ev-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-3">
              <div className="field">
                <label htmlFor="org-ev-date">Event Date</label>
                <input
                  id="org-ev-date"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="org-ev-time">Start Time</label>
                <input
                  id="org-ev-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="org-ev-img">Image URL (optional)</label>
                <input
                  id="org-ev-img"
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="org-ev-desc">Event Description</label>
              <textarea
                id="org-ev-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the experience..."
              />
            </div>

            <button type="submit" className="btn btn-gradient" disabled={creating}>
              {creating ? 'Publishing Event...' : 'Publish Event'}
            </button>
          </form>
        </div>
      )}

      {(section === 'overview' || section === 'my-events') && (
        <div>
          <h3 style={{ marginBottom: 14 }}>My Events ({events.length})</h3>
          {events.length === 0 ? (
            <div className="glass-card">
              <p className="muted" style={{ margin: 0 }}>You haven&apos;t published any events yet.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {events.map((ev) => (
                <div key={ev.id} className="glass-card">
                  {editingId === ev.id ? (
                    <form className="form" onSubmit={saveEdit}>
                      <div className="grid-3">
                        <div className="field">
                          <label>Name</label>
                          <input value={editName} onChange={(e) => setEditName(e.target.value)} required />
                        </div>
                        <div className="field">
                          <label>Category</label>
                          <select value={editCategory} onChange={(e) => setEditCategory(e.target.value)}>
                            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </div>
                        <div className="field">
                          <label>Capacity</label>
                          <input type="number" min={1} value={editCapacity} onChange={(e) => setEditCapacity(e.target.value)} required />
                        </div>
                      </div>
                      <div className="grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                        <div className="field">
                          <label>Venue</label>
                          <input value={editVenue} onChange={(e) => setEditVenue(e.target.value)} />
                        </div>
                        <div className="field">
                          <label>Date</label>
                          <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                        </div>
                        <div className="field">
                          <label>Time</label>
                          <input type="time" value={editTime} onChange={(e) => setEditTime(e.target.value)} />
                        </div>
                        <div className="field">
                          <label>Price ($)</label>
                          <input type="number" min={0} step="0.01" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 10 }}>
                        <button type="submit" className="btn btn-gradient btn-sm">Save Changes</button>
                        <button type="button" className="btn btn-glass btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
                      <div>
                        <strong style={{ fontSize: 18 }}>{ev.name}</strong>
                        <div className="muted" style={{ fontSize: 13 }}>
                          {ev.category} &middot; {ev.venue || 'TBA'} &middot; {ev.event_date || 'Date TBA'}
                          {ev.start_time ? ` ${ev.start_time}` : ''} &middot; Capacity: {ev.capacity} &middot;
                          Available: {ev.available} &middot; Held: {ev.active_holds} &middot; Confirmed:{' '}
                          {ev.confirmed_bookings}
                        </div>
                        {reconcileResult[ev.id] && (
                          <div style={{ color: 'var(--success)', fontSize: 12.5, marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <CheckCircle size={14} /> {reconcileResult[ev.id]}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-glass btn-sm" onClick={() => onLoadAttendees(ev.id)}>
                          <Users size={14} /> Attendees
                        </button>
                        <button type="button" className="btn btn-glass btn-sm" onClick={() => onVerifyReconcile(ev.id)}>
                          Verify G5
                        </button>
                        <button type="button" className="btn btn-glass btn-sm" onClick={() => startEdit(ev)}>
                          <Edit3 size={14} /> Edit
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => onDeleteEvent(ev.id)}>
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </div>
                  )}

                  {eventAttendees[ev.id] && (
                    <div style={{ marginTop: 14, borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                      <strong style={{ fontSize: 13 }}>Attendees &amp; Bookings ({eventAttendees[ev.id].length})</strong>
                      {eventAttendees[ev.id].length === 0 ? (
                        <p className="muted" style={{ fontSize: 12.5 }}>No bookings yet for this event.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                          {eventAttendees[ev.id].map((b) => (
                            <div key={b.id} className="capacity-box" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                              <span>{b.user_name} ({b.user_email}) &middot; {b.seats} seat(s)</span>
                              <span className={`badge ${b.status === 'CONFIRMED' ? 'badge-confirmed' : 'badge-muted'}`}>{b.status}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
