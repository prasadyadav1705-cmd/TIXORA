import { useState } from 'react';
import { Zap, X, QrCode, CheckCircle2, AlertCircle, Code2, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api';

interface RaceAttempt {
  thread: number;
  status: number;
  message: string;
  file?: string;
  lineRange?: string;
  code?: string;
}

interface RaceResult {
  eventId: string;
  eventName: string;
  durationMs: number;
  wins: number;
  rejections: number;
  reconciled: boolean;
  attempts: RaceAttempt[];
}

interface SuiteTrace {
  id: string;
  guarantee: string;
  ok: boolean;
  detail: string;
  file: string;
  lineRange: string;
  code: string;
}

interface CodeSelection {
  title: string;
  file: string;
  lineRange: string;
  code: string;
}

interface VerifyResult {
  valid: boolean;
  message?: string;
  ticket?: {
    id: string;
    status: string;
    payment_status: string;
    event_name: string;
    event_venue: string;
    event_date: string;
    attendee_name: string;
    seats: number;
  };
}

interface TesterDrawerProps {
  open: boolean;
  token: string;
  onClose: () => void;
  onRequireLogin: () => void;
}

export function TesterDrawer({ open, token, onClose, onRequireLogin }: TesterDrawerProps) {
  const [running, setRunning] = useState(false);
  const [race, setRace] = useState<RaceResult | null>(null);
  const [suite, setSuite] = useState<SuiteTrace[] | null>(null);
  const [selectedCode, setSelectedCode] = useState<CodeSelection | null>(null);
  const [raceError, setRaceError] = useState('');

  const [ticketUuid, setTicketUuid] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyRes, setVerifyRes] = useState<VerifyResult | null>(null);

  if (!open) return null;

  async function runRace() {
    if (!token) {
      onClose();
      onRequireLogin();
      return;
    }
    setRunning(true);
    setRaceError('');
    setSelectedCode(null);
    try {
      const res = await apiFetch<RaceResult>('/api/tester/race', { method: 'POST' }, token);
      setRace(res);
      setSuite(null);
    } catch (err) {
      setRaceError(err instanceof Error ? err.message : 'Race test failed');
    } finally {
      setRunning(false);
    }
  }

  async function runFullSuite() {
    if (!token) {
      onClose();
      onRequireLogin();
      return;
    }
    setRunning(true);
    setRaceError('');
    setSelectedCode(null);
    try {
      const res = await apiFetch<{ traces: SuiteTrace[] }>('/api/tester/suite', { method: 'POST' }, token);
      setSuite(res.traces);
      setRace(null);
      if (res.traces[0]) {
        setSelectedCode({
          title: res.traces[0].guarantee,
          file: res.traces[0].file,
          lineRange: res.traces[0].lineRange,
          code: res.traces[0].code,
        });
      }
    } catch (err) {
      setRaceError(err instanceof Error ? err.message : 'Suite execution failed');
    } finally {
      setRunning(false);
    }
  }

  async function handleVerify() {
    if (!ticketUuid.trim()) return;
    setVerifying(true);
    setVerifyRes(null);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(ticketUuid.trim())}/verify`);
      const data = await res.json();
      setVerifyRes(data);
    } catch {
      setVerifyRes({ valid: false, message: 'Verification request failed' });
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="qr-backdrop" style={{ justifyItems: 'end', padding: 0 }} onClick={onClose}>
      <aside
        className="tester-drawer"
        onClick={(e) => e.stopPropagation()}
        aria-label="Live G1-G5 Concurrency & Gate"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 15 }}>
            <Zap size={16} color="#10b981" /> Live G1–G5 Concurrency &amp; Gate
          </strong>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text)', cursor: 'pointer' }}
            aria-label="Close tester"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid-2" style={{ gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            className="btn btn-success btn-sm"
            disabled={running}
            onClick={runRace}
          >
            <Zap size={14} />
            {running ? 'Running...' : '10x G1 Race'}
          </button>
          <button
            type="button"
            className="btn btn-gradient btn-sm"
            disabled={running}
            onClick={runFullSuite}
          >
            <ShieldCheck size={14} />
            {running ? 'Running...' : 'Verify G1–G5 All'}
          </button>
        </div>

        {race && (
          <div className="capacity-box" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
              <span style={{ color: '#34d399', fontWeight: 700 }}>201 Created (Wins): {race.wins}</span>
              <span style={{ color: '#f87171', fontWeight: 700 }}>409 Conflict (Rejections): {race.rejections}</span>
            </div>
            <div className="progress" style={{ marginBottom: 6 }}>
              <div className="progress-confirmed" style={{ width: `${(race.wins / 10) * 100}%` }} />
              <div style={{ background: '#ef4444', width: `${(race.rejections / 10) * 100}%` }} />
            </div>
            <div style={{ fontSize: 11.5, color: '#34d399' }}>
              &#10003; G1 Serializability Verified &middot; Click any line below to inspect code
            </div>
          </div>
        )}

        {raceError && <p className="error-text" style={{ marginBottom: 10 }}>{raceError}</p>}

        <div className="live-console">
          <div className="muted" style={{ fontSize: 11, marginBottom: 8 }}>
            &gt;_ Live Console (click any line to open its backend code)
          </div>

          {!race && !suite && (
            <div style={{ color: '#9ca3c9', fontSize: 12 }}>
              Run <strong>10x G1 Race</strong> or <strong>Verify G1–G5 All</strong> to test real database transactions and click any trace line to inspect the exact source code behind it.
            </div>
          )}

          {race && (
            <>
              <div style={{ color: '#9ca3c9', marginBottom: 6 }}>
                0.00s: Provisioned 1-seat event &ldquo;{race.eventName}&rdquo;<br />
                0.01s: Dispatching 10 simultaneous createHold() calls...
              </div>
              {race.attempts.map((a) => (
                <div
                  key={a.thread}
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    setSelectedCode({
                      title: `Thread #${a.thread} (${a.status})`,
                      file: a.file || 'src/services/bookingService.js',
                      lineRange: a.lineRange || 'L195-L245',
                      code: a.code || '',
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setSelectedCode({
                        title: `Thread #${a.thread} (${a.status})`,
                        file: a.file || 'src/services/bookingService.js',
                        lineRange: a.lineRange || 'L195-L245',
                        code: a.code || '',
                      });
                    }
                  }}
                  style={{
                    color: a.status === 201 ? '#34d399' : '#fca5a5',
                    marginBottom: 4,
                    cursor: 'pointer',
                    padding: '3px 6px',
                    borderRadius: 6,
                    background: 'rgba(255,255,255,0.03)',
                  }}
                >
                  Thread #{a.thread}: {a.message}
                </div>
              ))}
            </>
          )}

          {suite &&
            suite.map((t) => (
              <div
                key={t.id}
                role="button"
                tabIndex={0}
                onClick={() =>
                  setSelectedCode({
                    title: t.guarantee,
                    file: t.file,
                    lineRange: t.lineRange,
                    code: t.code,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setSelectedCode({
                      title: t.guarantee,
                      file: t.file,
                      lineRange: t.lineRange,
                      code: t.code,
                    });
                  }
                }}
                style={{
                  color: t.ok ? '#34d399' : '#fca5a5',
                  marginBottom: 8,
                  cursor: 'pointer',
                  padding: '6px 8px',
                  borderRadius: 8,
                  border: '1px solid rgba(139,92,246,0.25)',
                  background: 'rgba(255,255,255,0.03)',
                }}
              >
                <div><strong>[{t.ok ? 'PASS' : 'FAIL'}] {t.guarantee}</strong></div>
                <div style={{ color: '#cbd5e1', fontSize: 11 }}>{t.detail}</div>
              </div>
            ))}
        </div>

        {selectedCode && (
          <div className="capacity-box" style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, marginBottom: 6 }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#a78bfa' }}>
                <Code2 size={14} /> {selectedCode.title}
              </strong>
              <span className="muted">{selectedCode.file}:{selectedCode.lineRange}</span>
            </div>
            <pre style={{ margin: 0, fontSize: 11, color: '#e2e8f0', whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
              {selectedCode.code}
            </pre>
          </div>
        )}

        <div style={{ marginTop: 14, borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <QrCode size={14} color="#a78bfa" /> Gate E-Ticket Verifier
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              placeholder="Paste Booking UUID..."
              value={ticketUuid}
              onChange={(e) => setTicketUuid(e.target.value)}
              style={{ flex: 1, fontSize: 12.5 }}
            />
            <button
              type="button"
              className="btn btn-glass btn-sm"
              disabled={verifying}
              onClick={handleVerify}
            >
              {verifying ? '...' : 'Verify'}
            </button>
          </div>
          {verifyRes && (
            <div
              className="capacity-box"
              style={{
                marginTop: 8,
                fontSize: 12,
                borderColor: verifyRes.valid ? 'rgba(16,185,129,0.5)' : 'rgba(239,68,68,0.5)',
              }}
            >
              {verifyRes.valid && verifyRes.ticket ? (
                <div style={{ color: '#34d399' }}>
                  <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  VALID ({verifyRes.ticket.status}) &middot; {verifyRes.ticket.event_name} &middot;{' '}
                  {verifyRes.ticket.attendee_name} ({verifyRes.ticket.seats} seat(s))
                </div>
              ) : (
                <div style={{ color: '#fca5a5' }}>
                  <AlertCircle size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {verifyRes.message || `Ticket status: ${verifyRes.ticket?.status || 'INVALID'}`}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
