import { motion } from 'framer-motion';
import { Calendar, MapPin, Users, ArrowRight } from 'lucide-react';
import { EventItem } from '../types';
import { getEventCover } from '../utils/eventMedia';

interface EventCardProps {
  event: EventItem;
  tag?: string;
  onViewDetails: (eventId: string) => void;
}

export function EventCard({ event, tag, onViewDetails }: EventCardProps) {
  const confirmedPct = Math.round((event.confirmed_bookings / event.capacity) * 100);
  const heldPct = Math.round((event.active_holds / event.capacity) * 100);
  const soldOut = event.available <= 0;

  return (
    <motion.article
      className="event-card"
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.25 }}
    >
      <div className="event-cover-wrap">
        <img
          src={event.image_url || getEventCover(event.category)}
          alt={event.name}
          className="event-cover"
          loading="lazy"
        />
        <div className="event-cover-overlay" />
        <div className="event-cover-badges">
          <span className="badge badge-violet">{event.category}</span>
          {event.price > 0 ? (
            <span className="badge">${event.price}</span>
          ) : tag ? (
            <span className="badge">{tag}</span>
          ) : null}
        </div>
      </div>

      <div className="event-body">
        <div>
          <h3 className="event-title">{event.name}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 10, fontSize: 13, color: 'var(--muted)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Calendar size={14} color="#a78bfa" /> {event.event_date || 'Date TBA'}
              {event.start_time ? ` · ${event.start_time}` : ''}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <MapPin size={14} color="#38bdf8" /> {event.venue || 'Venue TBA'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Users size={14} color="#34d399" /> {event.available} of {event.capacity} seats available
            </span>
          </div>
        </div>

        <div>
          <div className="capacity-box">
            <div className="capacity-row">
              <strong>{soldOut ? 'Sold Out' : `${event.available} seats left`}</strong>
              <span className="muted">Held: {event.active_holds} &middot; Booked: {event.confirmed_bookings}</span>
            </div>
            <div className="progress">
              <div className="progress-confirmed" style={{ width: `${confirmedPct}%` }} />
              <div className="progress-held" style={{ width: `${heldPct}%` }} />
            </div>
          </div>

          <button
            type="button"
            className="btn btn-gradient"
            style={{ width: '100%', marginTop: 12 }}
            onClick={() => onViewDetails(event.id)}
          >
            View Details <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </motion.article>
  );
}
