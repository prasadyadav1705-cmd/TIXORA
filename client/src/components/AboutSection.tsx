import { motion } from 'framer-motion';
import { ShieldCheck, Clock, Repeat, Lock, Scale } from 'lucide-react';

const GUARANTEES = [
  {
    icon: ShieldCheck,
    title: 'G1 — Zero Oversell',
    desc: 'Database row-level locks (FOR UPDATE) and CHECK constraints ensure active holds + confirmed bookings never exceed capacity.',
  },
  {
    icon: Clock,
    title: 'G2 — Auto-Expiring Holds',
    desc: '120-second temporary holds release seats automatically via lazy expiry-on-read and a background sweeper.',
  },
  {
    icon: Repeat,
    title: 'G3 — Idempotent Confirmation',
    desc: 'Every confirmation uses a unique Idempotency-Key stored transactionally so retries never create duplicate bookings.',
  },
  {
    icon: Lock,
    title: 'G4 — Server-Side Ownership',
    desc: 'Every hold and booking mutation verifies JWT user ownership server-side before modifying any record.',
  },
  {
    icon: Scale,
    title: 'G5 — Exact Reconciliation',
    desc: 'Available = Capacity - Active Holds - Confirmed Bookings, verified atomically in every transaction.',
  },
];

export function AboutSection() {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="section-block"
    >
      <div className="section-header">
        <div>
          <h2>Built on Ironclad Engineering Guarantees</h2>
          <p className="muted">
            TIXORA combines a cinematic event-booking experience with ACID-strict inventory control.
          </p>
        </div>
      </div>

      <div className="events-grid">
        {GUARANTEES.map((g) => {
          const Icon = g.icon;
          return (
            <div key={g.title} className="glass-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <span className="brand-mark" style={{ width: 34, height: 34, borderRadius: 10 }}>
                  <Icon size={18} color="#fff" />
                </span>
                <h3 style={{ margin: 0, fontSize: 17 }}>{g.title}</h3>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{g.desc}</p>
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
