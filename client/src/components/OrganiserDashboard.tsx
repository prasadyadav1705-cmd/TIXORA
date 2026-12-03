import { FormEvent, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  PlusCircle,
  Calendar,
  Layers,
  Ticket,
  Users,
  DollarSign,
  BarChart3,
  Settings,
  CheckCircle,
  Edit3,
  Trash2,
} from 'lucide-react';
import { BookingItem, EventItem, User } from '../types';

export interface EventPayload {
  name: string;
  capacity: number;
  category: string;
  city: string;
  venue: string;
  event_date: string;
  start_time: string;
  end_time: string;
  image_url: string;
  price: number;
  contact_info: string;
  description: string;
}

type OrgTab =
  | 'overview'
  | 'create'
  | 'my-events'
  | 'slots'
  | 'bookings'
  | 'attendees'
  | 'revenue'
  | 'analytics'
  | 'settings';

interface OrganiserDashboardProps {
  section?: 'overview' | 'create' | 'my-events';
  user: User;
  events: EventItem[];
  reconcileResult: Record<string, string>;
  eventAttendees: Record<string, BookingItem[]>;
  onCreateEvent: (payload: EventPayload) => Promise<void>;
  onUpdateEvent: (eventId: string, payload: Partial<EventPayload>) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onLoadAttendees: (eventId: string) => void;
  onVerifyReconcile: (eventId: string) => void;
  onLogout: () => void;
}

const CATEGORIES = ['Movies', 'Music', 'Concert', 'Sports', 'Technology', 'Workshops', 'Conferences', 'Bus'];

export function OrganiserDashboard({
  section = 'overview',
  user,
  events,
  reconcileResult,
  eventAttendees,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onLoadAttendees,
  onVerifyReconcile,
  onLogout,
}: OrganiserDashboardProps) {
  const initialTab: OrgTab =
    section === 'create' ? 'create' : section === 'my-events' ? 'my-events' : 'overview';
  const [tab, setTab] = useState<OrgTab>(initialTab);

  // Create form state
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('50');
  const [category, setCategory] = useState('Music');
  const [city, setCity] = useState('Hyderabad');
  const [venue, setVenue] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [price, setPrice] = useState('0');
  const [contactInfo, setContactInfo] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCapacity, setEditCapacity] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editCategory, setEditCategory] = useState('Music');
  const [editDate, setEditDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editPrice, setEditPrice] = useState('0');

  const totalSold = useMemo(() => events.reduce((s, e) => s + e.confirmed_bookings, 0), [events]);
  const totalAvailable = useMemo(() => events.reduce((s, e) => s + e.available, 0), [events]);
  const totalRevenue = useMemo(
    () => events.reduce((s, e) => s + e.confirmed_bookings * (e.price || 0), 0),
    [events]
  );
  const allLoadedBookings = useMemo(() => Object.values(eventAttendees).flat(), [eventAttendees]);

  async function handleImageFile(file: File | undefined, onLoaded: (dataUrl: string) => void) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1200;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          onLoaded(canvas.toDataURL('image/jpeg', 0.82));
        }
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await onCreateEvent({
        name,
        capacity: parseInt(capacity, 10),
        category,
        city,
        venue,
        event_date: eventDate,
        start_time: startTime,
        end_time: endTime,
        image_url: imageUrl,
        price: parseFloat(price || '0'),
        contact_info: contactInfo,
        description,
      });
      setName('');
      setCapacity('50');
      setVenue('');
      setEventDate('');
      setStartTime('');
      setEndTime('');
      setImageUrl('');
      setPrice('0');
      setContactInfo('');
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
    setEditStartTime(ev.start_time);
    setEditEndTime(ev.end_time || '');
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
      start_time: editStartTime,
      end_time: editEndTime,
      price: parseFloat(editPrice || '0'),
    });
    setEditingId(null);
  }

  const sidebarItems: { id: OrgTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'create', label: 'Create Event', icon: PlusCircle },
    { id: 'my-events', label: 'My Events', icon: Calendar },
    { id: 'slots', label: 'Manage Slots', icon: Layers },
    { id: 'bookings', label: 'Manage Bookings', icon: Ticket },
    { id: 'attendees', label: 'Attendees', icon: Users },
    { id: 'revenue', label: 'Revenue', icon: DollarSign },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Profile Settings', icon: Settings },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="dash-shell"
    >
      <aside className="dash-sidebar" aria-label="Organiser sidebar">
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
        <div className="section-header">
          <div>
            <h2>Organiser Workspace</h2>
            <p className="muted">
              Create events, manage seat slots, monitor attendees, and track revenue.
            </p>
          </div>
          <button type="button" className="btn btn-gradient btn-sm" onClick={() => setTab('create')}>
            <PlusCircle size={15} /> Create Event
          </button>
        </div>

        <div className="stat-grid-6">
          <div className="stat-box">
            <div className="stat-label">My Total Events</div>
            <div className="stat-value">{events.length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Upcoming Events</div>
            <div className="stat-value" style={{ color: '#38bdf8' }}>{events.filter((e) => e.available > 0).length}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Tickets Sold</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>{totalSold}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Available Tickets</div>
            <div className="stat-value" style={{ color: '#a78bfa' }}>{totalAvailable}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Revenue</div>
            <div className="stat-value" style={{ color: '#fde68a' }}>${totalRevenue.toFixed(0)}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Total Attendees</div>
            <div className="stat-value">{totalSold}</div>
          </div>
        </div>

        {tab === 'create' && (
          <div className="glass-card glass-card-glow" style={{ marginBottom: 28 }}>
            <h3 style={{ margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <PlusCircle size={18} color="#a78bfa" /> Create New Event
            </h3>
            <form className="form" onSubmit={handleSubmit}>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="org-ev-name">Event Title *</label>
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
                  <label htmlFor="org-ev-cap">Total Capacity *</label>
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
                  <label htmlFor="org-ev-cat">Event Category *</label>
                  <select
                    id="org-ev-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="org-ev-city">City *</label>
                  <select id="org-ev-city" value={city} onChange={(e) => setCity(e.target.value)}>
                    <option value="Hyderabad">Hyderabad</option>
                    <option value="Bengaluru">Bengaluru</option>
                    <option value="Chennai">Chennai</option>
                    <option value="Mumbai">Mumbai</option>
                    <option value="Delhi">Delhi</option>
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
              </div>

              <div className="grid-2">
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
                <div className="field">
                  <label htmlFor="org-ev-date">Event Date</label>
                  <input id="org-ev-date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
                </div>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="org-ev-time">Start Time</label>
                  <input id="org-ev-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="org-ev-etime">End Time</label>
                  <input id="org-ev-etime" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label htmlFor="org-ev-img">Event Banner / Image URL</label>
                  <input id="org-ev-img" type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." />
                </div>
                <div className="field">
                  <label htmlFor="org-ev-upload">Or Upload Event Photo (Device / Drive)</label>
                  <input
                    id="org-ev-upload"
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageFile(e.target.files?.[0], setImageUrl)}
                  />
                </div>
              </div>

              {imageUrl && (
                <div style={{ borderRadius: 12, overflow: 'hidden', maxHeight: 160, border: '1px solid var(--border-subtle)' }}>
                  <img src={imageUrl} alt="Event banner preview" style={{ width: '100%', height: 160, objectFit: 'cover' }} />
                </div>
              )}

              <div className="field">
                <label htmlFor="org-ev-contact">Contact Information</label>
                <input id="org-ev-contact" type="text" value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} placeholder="events@tixora.com / +1-555-0199" />
              </div>

              <div className="field">
                <label htmlFor="org-ev-desc">Event Description</label>
                <textarea id="org-ev-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the experience..." />
              </div>

              <button type="submit" className="btn btn-gradient" disabled={creating}>
                {creating ? 'Publishing Event...' : 'Publish Event'}
              </button>
            </form>
          </div>
        )}

        {(tab === 'overview' || tab === 'my-events' || tab === 'slots') && (
          <div style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>
              {tab === 'slots' ? 'Manage Event Slots & G5 Reconciliation' : `My Events (${events.length})`}
            </h3>
            {events.length === 0 ? (
              <div className="glass-card"><p className="muted" style={{ margin: 0 }}>No events published yet. Click Create Event to begin.</p></div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {events.map((ev) => (
                  <div key={ev.id} className="glass-card">
                    {editingId === ev.id ? (
                      <form className="form" onSubmit={saveEdit}>
                        <div className="grid-3">
                          <div className="field"><label>Title</label><input value={editName} onChange={(e) => setEditName(e.target.value)} required /></div>
                          <div className="field">
                            <label>Category</label>
                            <select value={editCategory} onChange={(e) => setEditCategory(e.target.value)}>
                              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </div>
                          <div className="field"><label>Capacity</label><input type="number" min={1} value={editCapacity} onChange={(e) => setEditCapacity(e.target.value)} required /></div>
                        </div>
                        <div className="grid-3">
                          <div className="field"><label>Venue</label><input value={editVenue} onChange={(e) => setEditVenue(e.target.value)} /></div>
                          <div className="field"><label>Date</label><input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} /></div>
                          <div className="field"><label>Price ($)</label><input type="number" min={0} step="0.01" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} /></div>
                        </div>
                        <div className="grid-2">
                          <div className="field"><label>Start Time</label><input type="time" value={editStartTime} onChange={(e) => setEditStartTime(e.target.value)} /></div>
                          <div className="field"><label>End Time</label><input type="time" value={editEndTime} onChange={(e) => setEditEndTime(e.target.value)} /></div>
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
                            {ev.start_time ? ` ${ev.start_time}` : ''}{ev.end_time ? `–${ev.end_time}` : ''} &middot;
                            Cap: {ev.capacity} &middot; Avail: {ev.available} &middot; Held: {ev.active_holds} &middot; Sold: {ev.confirmed_bookings}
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
                              <div key={b.id} className="capacity-box" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
                                <span>
                                  {b.user_name} ({b.user_email}) &middot;{' '}
                                  {b.seat_numbers?.length ? `Seats #${b.seat_numbers.join(', #')}` : `${b.seats} seat(s)`}
                                  {' '}&middot; <strong>${Number(b.amount || 0).toFixed(2)}</strong> ({b.payment_method || 'QR'} &middot; {b.payment_ref || 'N/A'})
                                </span>
                                <span className={`badge ${b.status === 'CONFIRMED' ? 'badge-confirmed' : 'badge-muted'}`}>{b.status} &middot; {b.payment_status || 'PAID'}</span>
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

        {(tab === 'bookings' || tab === 'attendees') && (
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>{tab === 'attendees' ? 'Event Attendees' : 'Manage Bookings'}</h3>
            <p className="muted" style={{ fontSize: 13, marginBottom: 14 }}>
              Click an event below to load its confirmed &amp; cancelled attendees from the database.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {events.map((ev) => (
                <button key={ev.id} type="button" className="btn btn-glass btn-sm" onClick={() => onLoadAttendees(ev.id)}>
                  {ev.name}
                </button>
              ))}
            </div>
            {allLoadedBookings.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {allLoadedBookings.map((b) => (
                  <div key={b.id} className="ticket-card">
                    <div>
                      <strong>{b.user_name}</strong> ({b.user_email})
                      <div className="muted" style={{ fontSize: 12.5 }}>
                        {b.seat_numbers?.length ? `Seats #${b.seat_numbers.join(', #')}` : `${b.seats} seat(s)`}
                        {' '}&middot; Ref {b.id.slice(0, 8).toUpperCase()} &middot; Pay: <strong>${Number(b.amount || 0).toFixed(2)}</strong> ({b.payment_method || 'QR'} &middot; {b.payment_ref || 'N/A'})
                      </div>
                    </div>
                    <span className={`badge ${b.status === 'CONFIRMED' ? 'badge-confirmed' : 'badge-muted'}`}>{b.status} &middot; {b.payment_status || 'PAID'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {(tab === 'revenue' || tab === 'analytics') && (
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>{tab === 'revenue' ? 'Revenue Breakdown' : 'Sell-Through Analytics'}</h3>
            {events.map((ev) => {
              const occ = ev.capacity ? Math.round((ev.confirmed_bookings / ev.capacity) * 100) : 0;
              const rev = ev.confirmed_bookings * (ev.price || 0);
              return (
                <div key={ev.id} className="bar-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <strong>{ev.name}</strong>
                    <span className="muted">{occ}% sold &middot; ${rev.toFixed(2)}</span>
                  </div>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${occ}%` }} /></div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'settings' && (
          <div className="glass-card">
            <h3 style={{ marginTop: 0 }}>Organiser Profile Settings</h3>
            <p className="muted">Name: <strong>{user.name}</strong> &middot; Email: <strong>{user.email}</strong> &middot; Role: <span className="badge badge-violet">{user.role}</span></p>
            <button type="button" className="btn btn-danger btn-sm" style={{ marginTop: 12 }} onClick={onLogout}>Log out</button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
