import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

// Remove characters that could break markup before storing user text.
function sanitize(text) {
  return text.replace(/[<>"'`]/g, '').trim();
}

function track(action, detail) {
  console.log('[analytics]', action, detail);
}

const TICKET_TYPES = ['General', 'VIP', 'Staff', 'Guest'];

export default function App() {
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

  // Simulate a slow connection so the loading state is visible.
  useEffect(() => {
    const saved = localStorage.getItem('tickets');
    const timer = setTimeout(async () => {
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
          sample.qr = await QRCode.toDataURL(
            JSON.stringify({ ticketId: sample.id, event: sample.eventName, attendee: sample.attendeeName }),
            { width: 320, margin: 2 }
          );
        }
        setTickets(samples);
      }
      setLoading(false);
    }, 900);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!loading) localStorage.setItem('tickets', JSON.stringify(tickets));
  }, [tickets, loading]);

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
      createdAt: new Date().toISOString(),
    };
    const payload = JSON.stringify({
      ticketId: ticket.id,
      event: ticket.eventName,
      attendee: ticket.attendeeName,
      type: ticket.ticketType,
      seat: ticket.seat,
    });
    ticket.qr = await QRCode.toDataURL(payload, { width: 320, margin: 2 });
    // Short pause so staff on slow networks see progress, not a frozen page.
    setTimeout(() => {
      setTickets([ticket, ...tickets]);
      setGenerating(false);
      setForm({ eventName: '', attendeeName: '', email: '', ticketType: 'General', seat: '' });
      track('ticket_qr_generated', { ticketId: ticket.id, type: ticket.ticketType });
      setToast('Ticket ' + ticket.id + ' generated successfully.');
      setTimeout(() => setToast(''), 3500);
    }, 600);
  }

  function removeTicket(id) {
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
          <strong>Ticketing Desk</strong>
          Internal tool · Staff only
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
            <label htmlFor="eventName">Event name *</label>
            <input
              id="eventName"
              type="text"
              value={form.eventName}
              onChange={(e) => update('eventName', e.target.value)}
              aria-invalid={Boolean(errors.eventName)}
              aria-describedby={errors.eventName ? 'eventName-error' : undefined}
              className={errors.eventName ? 'invalid' : ''}
              placeholder="e.g. Annual Tech Conference"
            />
            {errors.eventName && (
              <p className="error" id="eventName-error" role="alert">{errors.eventName}</p>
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
                    </span>
                    <span>{ticket.attendeeName}</span>
                    <span className="muted">{ticket.email}</span>
                    <div className="ticket-meta">
                      <div><span>Ticket ID</span><strong>{ticket.id}</strong></div>
                      <div><span>Seat</span><strong>{ticket.seat}</strong></div>
                      <div><span>Issued</span><strong>{new Date(ticket.createdAt).toLocaleDateString()}</strong></div>
                    </div>
                    <div className="actions">
                      <a href={ticket.qr} download={`${ticket.id}.png`}>Download QR</a>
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
