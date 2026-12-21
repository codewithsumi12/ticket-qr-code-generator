import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { auth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from './firebase.js';

// Remove characters that could break markup before storing user text.
function sanitize(text) {
  return text.replace(/[<>"'`]/g, '').trim();
}

function track(action, detail) {
  console.log('[analytics]', action, detail);
}

const TICKET_TYPES = ['General', 'VIP', 'Staff', 'Guest'];

function ticketLink(ticket) {
  const data = btoa(unescape(encodeURIComponent(JSON.stringify({
    id: ticket.id,
    eventName: ticket.eventName,
    attendeeName: ticket.attendeeName,
    email: ticket.email,
    ticketType: ticket.ticketType,
    seat: ticket.seat,
    eventDate: ticket.eventDate || '',
    eventTime: ticket.eventTime || '',
    venue: ticket.venue || '',
    createdAt: ticket.createdAt,
  }))));
  return window.location.origin + window.location.pathname + '#ticket=' + data;
}

async function makeQr(ticket) {
  return QRCode.toDataURL(ticketLink(ticket), { width: 320, margin: 2 });
}

function readScannedTicket() {
  const match = window.location.hash.match(/#ticket=(.+)/);
  if (!match) return null;
  try {
    return JSON.parse(decodeURIComponent(escape(atob(match[1]))));
  } catch {
    return null;
  }
}

// Draw a full printable ticket (not just the QR) and download it as PNG.
async function downloadTicket(ticket) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1000, 420);
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, 1000, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial';
  ctx.fillText(ticket.eventName, 40, 52);
  ctx.font = '16px Arial';
  ctx.fillStyle = '#bdbdbd';
  ctx.fillText('EVENT TICKET', 40, 74);

  ctx.fillStyle = '#141414';
  ctx.font = 'bold 34px Arial';
  ctx.fillText(ticket.attendeeName, 40, 150);

  ctx.font = '17px Arial';
  ctx.fillStyle = '#333333';
  const when = [ticket.eventDate, ticket.eventTime, ticket.venue].filter(Boolean).join('  ·  ');
  if (when) ctx.fillText(when, 40, 205);
  const rows = [
    ['TICKET TYPE', ticket.ticketType],
    ['SEAT', ticket.seat],
    ['TICKET ID', ticket.id],
    ['ISSUED', new Date(ticket.createdAt).toLocaleDateString()],
  ];
  let x = 40;
  rows.forEach(([label, value]) => {
    ctx.font = 'bold 13px Arial';
    ctx.fillStyle = '#888888';
    ctx.fillText(label, x, 250);
    ctx.font = 'bold 22px Arial';
    ctx.fillStyle = '#141414';
    ctx.fillText(value, x, 282);
    x += 165;
  });

  ctx.font = '15px Arial';
  ctx.fillStyle = '#777777';
  ctx.fillText('Please show this ticket at the entry gate. Scan the QR code to verify.', 40, 370);

  // Perforation line
  ctx.strokeStyle = '#c9c9c9';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(720, 84);
  ctx.lineTo(720, 420);
  ctx.stroke();
  ctx.setLineDash([]);

  const qrImage = new Image();
  qrImage.src = ticket.qr;
  await new Promise((resolve) => { qrImage.onload = resolve; });
  ctx.drawImage(qrImage, 748, 110, 220, 220);
  ctx.font = 'bold 15px Arial';
  ctx.fillStyle = '#141414';
  ctx.textAlign = 'center';
  ctx.fillText(ticket.id, 858, 362);
  ctx.textAlign = 'left';

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = ticket.id + '-ticket.png';
  link.click();
  track('ticket_downloaded', { ticketId: ticket.id });
}

export default function App() {
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState({ name: '', date: '', time: '', venue: '' });
  const [form, setForm] = useState({
    eventName: '',
    attendeeName: '',
    email: '',
    ticketType: 'General',
    seat: '',
  });
  const [errors, setErrors] = useState({});
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [scanned] = useState(readScannedTicket);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [scanStatus, setScanStatus] = useState(null);
  const [checkinMsg, setCheckinMsg] = useState('');
  const [isCheckinPage] = useState(window.location.hash === '#checkin');
  const [scanResult, setScanResult] = useState(null);
  const [manualId, setManualId] = useState('');
  const videoRef = useRef(null);

  useEffect(() => {
    if (scanned) {
      fetch('/api/tickets/' + scanned.id)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => setScanStatus(data))
        .catch(() => {});
    }
  }, []);

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    setAuthReady(true);
  }), []);

  async function authHeaders() {
    if (!auth.currentUser) return {};
    return { Authorization: 'Bearer ' + (await auth.currentUser.getIdToken()) };
  }

  // Load tickets from the database API; fall back to localStorage
  // when the API is not available (e.g. static hosting).
  useEffect(() => {
    const saved = localStorage.getItem('tickets');
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/tickets', { headers: await authHeaders() });
        if (!res.ok) throw new Error('API unavailable');
        const rows = await res.json();
        for (const row of rows) row.qr = await makeQr(row);
        const evRes = await fetch('/api/events', { headers: await authHeaders() });
        if (evRes.ok) {
          const evs = await evRes.json();
          setEvents(evs);
          if (evs.length) selectEvent(evs[0], evs);
        }
        setTickets(rows);
        setLoading(false);
        return;
      } catch {
        // fall through to local storage below
      }
      if (saved) {
        setTickets(JSON.parse(saved));
      } else {
        const samples = [
          {
            id: 'TKT-SAMPLE1',
            eventName: 'Annual Tech Conference 2026',
            attendeeName: 'Priya Sharma',
            email: 'priya.sharma@example.com',
            ticketType: 'VIP',
            seat: 'A-12',
            createdAt: new Date().toISOString(),
          },
          {
            id: 'TKT-SAMPLE2',
            eventName: 'Annual Tech Conference 2026',
            attendeeName: 'Rahul Verma',
            email: 'rahul.verma@example.com',
            ticketType: 'General',
            seat: 'C-04',
            createdAt: new Date().toISOString(),
          },
        ];
        for (const sample of samples) {
          sample.qr = await makeQr(sample);
        }
        setTickets(samples);
      }
      setLoading(false);
    }, 900);
    return () => clearTimeout(timer);
  }, [user]);

  useEffect(() => {
    if (!loading) localStorage.setItem('tickets', JSON.stringify(tickets));
  }, [tickets, loading]);

  function selectEvent(event, list) {
    const ev = typeof event === 'string' ? (list || events).find((e) => e.id === event) : event;
    if (!ev) return;
    setSelectedEventId(ev.id);
    setForm((f) => ({ ...f, eventName: ev.name }));
    setErrors((e) => ({ ...e, eventName: '' }));
  }

  const selectedEvent = events.find((e) => e.id === selectedEventId);

  async function saveEvent() {
    if (!eventForm.name.trim()) return;
    const event = {
      id: 'EVT-' + Date.now().toString(36).toUpperCase(),
      name: sanitize(eventForm.name),
      date: eventForm.date,
      time: eventForm.time,
      venue: sanitize(eventForm.venue),
    };
    const headers = await authHeaders();
    await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(event),
    }).catch(() => {});
    const list = [event, ...events];
    setEvents(list);
    selectEvent(event, list);
    setEventForm({ name: '', date: '', time: '', venue: '' });
    setShowEventForm(false);
    setToast('Event saved: ' + event.name);
    setTimeout(() => setToast(''), 3500);
    track('event_saved', { eventId: event.id });
  }

  function update(field, value) {
    setForm({ ...form, [field]: value });
    setErrors({ ...errors, [field]: '' });
  }

  function validate() {
    const next = {};
    if (!form.eventName.trim()) next.eventName = 'Event name is required.';
    if (!form.attendeeName.trim()) next.attendeeName = 'Attendee name is required.';
    if (!form.email.trim()) next.email = 'Email is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      next.email = 'Enter a valid email address.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) {
      track('ticket_validation_failed', { fields: Object.keys(errors) });
      return;
    }
    setGenerating(true);
    const ticketId = 'TKT-' + Date.now().toString(36).toUpperCase();
    const ticket = {
      id: ticketId,
      eventName: sanitize(form.eventName),
      attendeeName: sanitize(form.attendeeName),
      email: sanitize(form.email),
      ticketType: form.ticketType,
      seat: sanitize(form.seat) || 'Open',
      eventDate: selectedEvent ? selectedEvent.date : '',
      eventTime: selectedEvent ? selectedEvent.time : '',
      venue: selectedEvent ? selectedEvent.venue : '',
      createdAt: new Date().toISOString(),
    };
    ticket.qr = await makeQr(ticket);
    // Short pause so staff on slow networks see progress, not a frozen page.
    authHeaders().then((headers) =>
      fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(ticket),
      })
    ).catch(() => {});
    setTimeout(() => {
      setTickets([ticket, ...tickets]);
      setGenerating(false);
      setForm((f) => ({ ...f, attendeeName: '', email: '', seat: '' }));
      track('ticket_qr_generated', { ticketId: ticket.id, type: ticket.ticketType });
      setToast('Ticket ' + ticket.id + ' generated successfully.');
      setTimeout(() => setToast(''), 3500);
    }, 600);
  }

  function removeTicket(id) {
    authHeaders().then((headers) =>
      fetch('/api/tickets/' + id, { method: 'DELETE', headers })
    ).catch(() => {});
    setTickets(tickets.filter((t) => t.id !== id));
    track('ticket_deleted', { ticketId: id });
  }

  const visible = tickets.filter((t) => {
    const q = search.toLowerCase();
    return (
      t.attendeeName.toLowerCase().includes(q) ||
      t.eventName.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q)
    );
  });

  const vipCount = tickets.filter((t) => t.ticketType === 'VIP').length;

  async function checkIn() {
    const headers = await authHeaders();
    const res = await fetch('/api/tickets/' + scanned.id + '/checkin', {
      method: 'POST', headers,
    }).catch(() => null);
    if (res && res.ok) {
      setCheckinMsg('Entry marked. Welcome!');
      setScanStatus({ ...scanStatus, status: 'used', checkedInAt: new Date().toISOString() });
      track('ticket_checked_in', { ticketId: scanned.id });
    } else if (res && res.status === 409) {
      const data = await res.json().catch(() => ({}));
      setCheckinMsg('Already used' + (data.checkedInAt ? ' at ' + new Date(data.checkedInAt).toLocaleString() : '') + '. Entry denied.');
      setScanStatus({ ...scanStatus, status: data.status || 'used', checkedInAt: data.checkedInAt });
    } else {
      setCheckinMsg('Check-in failed. Please try again.');
    }
  }

  async function cancelTicket(id) {
    const headers = await authHeaders();
    await fetch('/api/tickets/' + id + '/cancel', { method: 'POST', headers }).catch(() => {});
    setTickets(tickets.map((t) => (t.id === id ? { ...t, status: 'cancelled' } : t)));
    track('ticket_cancelled', { ticketId: id });
  }

  async function checkInById(id) {
    const headers = await authHeaders();
    const infoRes = await fetch('/api/tickets/' + id).catch(() => null);
    const info = infoRes && infoRes.ok ? await infoRes.json() : null;
    if (!info) {
      setScanResult({ ok: false, text: 'Ticket not found: ' + id });
      return;
    }
    if (info.status === 'used') {
      setScanResult({ ok: false, text: 'Already used — ' + info.attendeeName + ' (' + info.eventName + ')' });
      return;
    }
    if (info.status === 'cancelled') {
      setScanResult({ ok: false, text: 'Ticket cancelled — ' + info.attendeeName });
      return;
    }
    const res = await fetch('/api/tickets/' + id + '/checkin', { method: 'POST', headers }).catch(() => null);
    if (res && res.ok) {
      setScanResult({ ok: true, text: 'Entry marked — ' + info.attendeeName + ' · ' + info.eventName + ' · Seat ' + info.seat });
      setTickets((list) => list.map((t) => (t.id === id ? { ...t, status: 'used' } : t)));
      track('gate_checkin', { ticketId: id });
    } else {
      setScanResult({ ok: false, text: 'Check-in failed. Login karke dobara try kijiye.' });
    }
  }

  useEffect(() => {
    if (!isCheckinPage || !user) return;
    let stream;
    let timer;
    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) videoRef.current.srcObject = stream;
        if ('BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          timer = setInterval(async () => {
            if (!videoRef.current) return;
            const codes = await detector.detect(videoRef.current).catch(() => []);
            if (codes.length) {
              const value = codes[0].rawValue || '';
              const match = value.match(/#ticket=(.+)/);
              if (match) {
                try {
                  const data = JSON.parse(decodeURIComponent(escape(atob(match[1]))));
                  clearInterval(timer);
                  checkInById(data.id);
                } catch { /* ignore */ }
              }
            }
          }, 700);
        }
      } catch {
        setScanResult({ ok: false, text: 'Camera nahi khula. Neeche Ticket ID daal kar check-in kijiye.' });
      }
    }
    startCamera();
    return () => {
      if (timer) clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [isCheckinPage, user]);

  async function googleLogin() {
    setLoginError('');
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      track('staff_google_login', {});
    } catch {
      setLoginError('Google sign-in was cancelled or failed. Please try again.');
    }
  }

  if (isCheckinPage) {
    return (
      <div className="page">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">QR</div>
            <div>
              <h1>Gate Check-In</h1>
              <p>Scan ticket QR to mark entry</p>
            </div>
          </div>
        </header>
        <main className="content">
          <section className="panel verify" aria-labelledby="checkin-heading">
            <h2 id="checkin-heading">Check-In Desk</h2>
            {!authReady ? (
              <p className="muted">Loading…</p>
            ) : !user ? (
              <>
                <p className="muted">Staff login ke baad camera scanner khulega.</p>
                {loginError && <p className="error" role="alert">{loginError}</p>}
                <button type="button" className="primary" onClick={googleLogin}>
                  Sign in with Google
                </button>
              </>
            ) : (
              <>
                <video ref={videoRef} className="scanner" autoPlay playsInline muted aria-label="QR scanner camera" />
                <p className="muted">Ticket ka QR camera ke saamne rakhiye — entry apne aap mark ho jayegi.</p>
                {scanResult && (
                  <p className={scanResult.ok ? 'scan-ok' : 'scan-bad'} role="status">{scanResult.text}</p>
                )}
                <label htmlFor="manualId">Ya Ticket ID daaliye</label>
                <input id="manualId" type="text" value={manualId}
                  onChange={(e) => setManualId(e.target.value)} placeholder="e.g. TKT-ABC123" />
                <button type="button" className="primary"
                  onClick={() => manualId.trim() && checkInById(manualId.trim())}>
                  Check In
                </button>
                <h3 className="desk-list-heading">All Tickets ({tickets.length})</h3>
                {tickets.length === 0 ? (
                  <p className="muted">No tickets yet.</p>
                ) : (
                  <ul className="desk-list">
                    {tickets.map((t) => (
                      <li key={t.id}>
                        <div>
                          <strong>{t.attendeeName}</strong>
                          <span>{t.eventName} · Seat {t.seat} · {t.id}</span>
                        </div>
                        {(!t.status || t.status === 'active') ? (
                          <button type="button" onClick={() => checkInById(t.id)}>Check In</button>
                        ) : (
                          <span className="badge badge-status">{t.status}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        </main>
      </div>
    );
  }

  if (!scanned && !authReady) {
    return (
      <div className="page">
        <main className="content">
          <div className="state" role="status" aria-live="polite">
            <div className="spinner" aria-hidden="true" />
            <p>Loading…</p>
          </div>
        </main>
      </div>
    );
  }

  if (!scanned && !user) {
    return (
      <div className="page">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">QR</div>
            <div>
              <h1>Ticket QR Code Generator</h1>
              <p>Event Ticketing Operations</p>
            </div>
          </div>
        </header>
        <main className="content">
          <section className="panel verify" aria-labelledby="login-heading">
            <h2 id="login-heading">Staff Login</h2>
            <p className="muted">Sign in with your Google account to open the ticket generator.</p>
            {loginError && <p className="error" role="alert">{loginError}</p>}
            <button type="button" className="primary" onClick={googleLogin}>
              Sign in with Google
            </button>
          </section>
        </main>
      </div>
    );
  }

  if (scanned) {
    return (
      <div className="page">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">QR</div>
            <div>
              <h1>Ticket Details</h1>
              <p>Scanned ticket verification</p>
            </div>
          </div>
        </header>
        <main className="content">
          <section className="panel verify" aria-labelledby="verify-heading">
            {scanStatus && scanStatus.status === 'used' ? (
              <p className="verified used">✕ Already Used{scanStatus.checkedInAt ? ' · ' + new Date(scanStatus.checkedInAt).toLocaleString() : ''}</p>
            ) : scanStatus && scanStatus.status === 'cancelled' ? (
              <p className="verified used">✕ Ticket Cancelled</p>
            ) : (
              <p className="verified">✓ Valid Ticket</p>
            )}
            <h2 id="verify-heading">{scanned.eventName}</h2>
            <p className="verify-name">{scanned.attendeeName}</p>
            {(scanned.eventDate || scanned.venue) && (
              <p className="muted">
                {[scanned.eventDate, scanned.eventTime, scanned.venue].filter(Boolean).join(' · ')}
              </p>
            )}
            <div className="ticket-meta">
              <div><span>Ticket Type</span><strong>{scanned.ticketType}</strong></div>
              <div><span>Seat</span><strong>{scanned.seat}</strong></div>
              <div><span>Ticket ID</span><strong>{scanned.id}</strong></div>
              <div><span>Issued</span><strong>{new Date(scanned.createdAt).toLocaleDateString()}</strong></div>
            </div>
            {checkinMsg && <p className="checkin-msg" role="status">{checkinMsg}</p>}
            {user && scanStatus && scanStatus.status === 'active' ? (
              <button type="button" className="primary" onClick={checkIn}>
                Mark Entry (Check In)
              </button>
            ) : !user ? (
              <button type="button" className="primary" onClick={googleLogin}>
                Staff Login for Check-In
              </button>
            ) : (
              <p className="muted">This page is for verification only.</p>
            )}
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">QR</div>
          <div>
            <h1>Ticket QR Code Generator</h1>
            <p>Event Ticketing Operations</p>
          </div>
        </div>
        <div className="topbar-meta">
          <strong>{user ? user.email : 'Ticketing Desk'}</strong>
          Internal tool · Staff only
          {user && (
            <>
              <a className="logout" href="#checkin">Gate Check-In</a>
              <button type="button" className="logout" onClick={() => signOut(auth)}>
                Logout
              </button>
            </>
          )}
        </div>
      </header>

      <main className="content">
        <section className="stats" aria-label="Ticket summary">
          <div className="stat">
            <span>Total Tickets</span>
            <strong>{tickets.length}</strong>
          </div>
          <div className="stat">
            <span>VIP Tickets</span>
            <strong>{vipCount}</strong>
          </div>
          <div className="stat">
            <span>Events</span>
            <strong>{new Set(tickets.map((t) => t.eventName)).size}</strong>
          </div>
        </section>

        <div className="layout">
        <section className="panel" aria-labelledby="form-heading">
          <div className="panel-head">
            <h2 id="form-heading">New Ticket</h2>
            <p>Fields marked * are required</p>
          </div>
          <form onSubmit={handleSubmit} noValidate>
            <label htmlFor="eventSelect">Event *</label>
            <select
              id="eventSelect"
              value={selectedEventId}
              onChange={(e) => selectEvent(e.target.value)}
              aria-invalid={Boolean(errors.eventName)}
              className={errors.eventName ? 'invalid' : ''}
            >
              <option value="">Select an event…</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.name}</option>
              ))}
            </select>
            {errors.eventName && (
              <p className="error" role="alert">{errors.eventName}</p>
            )}
            {selectedEvent && (selectedEvent.date || selectedEvent.venue) && (
              <p className="event-info">
                {[selectedEvent.date, selectedEvent.time, selectedEvent.venue].filter(Boolean).join(' · ')}
              </p>
            )}
            <button
              type="button"
              className="link-btn"
              onClick={() => setShowEventForm(!showEventForm)}
            >
              {showEventForm ? 'Cancel' : '+ Add new event'}
            </button>
            {showEventForm && (
              <div className="event-form">
                <label htmlFor="evName">Event name *</label>
                <input id="evName" type="text" value={eventForm.name}
                  onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                  placeholder="e.g. Annual Tech Conference 2026" />
                <div className="row">
                  <div>
                    <label htmlFor="evDate">Date</label>
                    <input id="evDate" type="date" value={eventForm.date}
                      onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor="evTime">Time</label>
                    <input id="evTime" type="time" value={eventForm.time}
                      onChange={(e) => setEventForm({ ...eventForm, time: e.target.value })} />
                  </div>
                </div>
                <label htmlFor="evVenue">Venue</label>
                <input id="evVenue" type="text" value={eventForm.venue}
                  onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                  placeholder="e.g. City Convention Hall, Patna" />
                <button type="button" className="primary" onClick={saveEvent}>
                  Save Event
                </button>
              </div>
            )}

            <label htmlFor="attendeeName">Attendee name *</label>
            <input
              id="attendeeName"
              type="text"
              value={form.attendeeName}
              onChange={(e) => update('attendeeName', e.target.value)}
              aria-invalid={Boolean(errors.attendeeName)}
              aria-describedby={errors.attendeeName ? 'attendeeName-error' : undefined}
              className={errors.attendeeName ? 'invalid' : ''}
              placeholder="e.g. Priya Sharma"
            />
            {errors.attendeeName && (
              <p className="error" id="attendeeName-error" role="alert">{errors.attendeeName}</p>
            )}

            <label htmlFor="email">Email *</label>
            <input
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
              className={errors.email ? 'invalid' : ''}
              placeholder="e.g. priya@example.com"
            />
            {errors.email && (
              <p className="error" id="email-error" role="alert">{errors.email}</p>
            )}

            <div className="row">
              <div>
            <label htmlFor="ticketType">Ticket type</label>
            <select
              id="ticketType"
              value={form.ticketType}
              onChange={(e) => update('ticketType', e.target.value)}
            >
              {TICKET_TYPES.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>

              </div>
              <div>
            <label htmlFor="seat">Seat (optional)</label>
            <input
              id="seat"
              type="text"
              value={form.seat}
              onChange={(e) => update('seat', e.target.value)}
              placeholder="e.g. A-12"
            />
              </div>
            </div>

            <button type="submit" className="primary" disabled={generating}>
              {generating ? 'Generating…' : 'Generate QR Code'}
            </button>
          </form>
        </section>

        <section className="panel" aria-labelledby="list-heading">
          <div className="panel-head">
            <h2 id="list-heading">Generated Tickets</h2>
            <p>{tickets.length} total</p>
          </div>
          <label htmlFor="search">Search tickets</label>
          <input
            id="search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, event or ticket ID"
          />

          {loading ? (
            <div className="state" role="status" aria-live="polite">
              <div className="spinner" aria-hidden="true" />
              <p>Loading tickets…</p>
            </div>
          ) : visible.length === 0 ? (
            <div className="state">
              <p className="big">No tickets yet</p>
              <p className="muted">
                Fill the form and generate your first ticket QR code — it will appear here.
              </p>
            </div>
          ) : (
            <ul className="tickets">
              {visible.map((ticket) => (
                <li key={ticket.id} className="ticket">
                  <div className="ticket-qr">
                    <img src={ticket.qr} alt={`QR code for ticket ${ticket.id}`} width="120" height="120" />
                  </div>
                  <div className="ticket-info">
                    <span className="event">
                      {ticket.eventName}
                      <span className="badge">{ticket.ticketType}</span>
                      {ticket.status && ticket.status !== 'active' && (
                        <span className="badge badge-status">{ticket.status}</span>
                      )}
                    </span>
                    <span>{ticket.attendeeName}</span>
                    {(ticket.eventDate || ticket.venue) && (
                      <span className="muted">
                        {[ticket.eventDate, ticket.eventTime, ticket.venue].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    <div className="ticket-meta">
                      <div><span>Ticket ID</span><strong>{ticket.id}</strong></div>
                      <div><span>Seat</span><strong>{ticket.seat}</strong></div>
                      <div><span>Issued</span><strong>{new Date(ticket.createdAt).toLocaleDateString()}</strong></div>
                    </div>
                    <div className="actions">
                      <button type="button" className="download" onClick={() => downloadTicket(ticket)}>
                        Download Ticket
                      </button>
                      {(!ticket.status || ticket.status === 'active') && (
                        <button type="button" onClick={() => cancelTicket(ticket.id)}>Cancel</button>
                      )}
                      <button type="button" onClick={() => removeTicket(ticket.id)}>Delete</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        </div>
      </main>

      {toast && (
        <div className="toast" role="status" aria-live="polite">{toast}</div>
      )}
      <footer className="footer">
        <p>Ticket QR Code Generator Worker · Internal tool</p>
      </footer>
    </div>
  );
}
