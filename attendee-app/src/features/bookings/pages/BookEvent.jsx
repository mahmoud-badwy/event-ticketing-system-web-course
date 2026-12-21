// A5 — Choose tickets and confirm with a simulated checkout (no real payment).
// Route: /events/:eventId/book  (discovery's event page links here)
import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import BookingsPage from '../../../../../shared/bookings/BookingsPage.jsx';
import { formatMoney, formatDate, errorMessage } from '../../../../../shared/bookings/format.js';

export default function BookEvent() {
  const { eventId } = useParams();
  return <Checkout key={eventId} eventId={eventId} />;
}

function Checkout({ eventId }) {
  const { request } = useAuth();
  const [data, setData] = useState(null);          // { event, bookingOpen, ticketTypes }
  const [quantities, setQuantities] = useState({}); // { ticketTypeId: number }
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(null);
  // A unique key for this checkout. If the network fails and the user clicks again,
  // the server sees the same key and does not create a second booking.
  const storageKey = `eventline:checkout:${eventId}`;
  const pending = useRef(null);
  const [uncertain, setUncertain] = useState(false);
  useEffect(() => {
    try { const saved = JSON.parse(sessionStorage.getItem(storageKey)); if (saved?.idempotencyKey && Array.isArray(saved.items)) { pending.current = saved; setQuantities(Object.fromEntries(saved.items.map(i => [i.ticketTypeId, i.quantity]))); setUncertain(true); } } catch { sessionStorage.removeItem(storageKey); }
  }, [storageKey]);

  async function load() {
    setLoading(true);
    try { setData(await request(`/bookings/events/${eventId}/checkout`)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [eventId]);

  const items = Object.entries(quantities).filter(([, q]) => q > 0).map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));
  const total = data ? items.reduce((sum, i) => sum + i.quantity * (data.ticketTypes.find(t => t._id === i.ticketTypeId)?.priceMinor ?? 0), 0) : 0;

  async function confirm(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      if (!pending.current) { pending.current = { eventId, items, idempotencyKey: crypto.randomUUID() }; sessionStorage.setItem(storageKey, JSON.stringify(pending.current)); }
      const result = await request('/bookings', { method: 'POST', body: pending.current });
      sessionStorage.removeItem(storageKey); pending.current = null; setUncertain(false);
      setBooking(result.booking);
    } catch (err) {
      setError(errorMessage(err));
      if ([400, 404, 409].includes(err.status)) { sessionStorage.removeItem(storageKey); pending.current = null; setUncertain(false); setQuantities({}); load(); }
      else { setUncertain(true); }
    } finally { setBusy(false); }
  }

  if (loading && !data) return <BookingsPage title="Checkout"><p role="status">Loading tickets…</p></BookingsPage>;
  if (!data) return <BookingsPage title="Checkout"><p className="error" role="alert">{error || 'Event not found'}</p></BookingsPage>;

  if (booking) {
    return (
      <BookingsPage eyebrow="Booking confirmed" title="You're going!" intro={`${data.event.title} · ${formatDate(data.event.startsAt)}`}>
        <p className="success" role="status">Your booking is confirmed: {booking.tickets.length} ticket(s), total {formatMoney(booking.totalMinor)}.</p>
        <Link to="/bookings">View my bookings and tickets</Link>
      </BookingsPage>
    );
  }

  const soldOut = data.ticketTypes.every(t => t.remainingQuantity === 0);
  return (
    <BookingsPage eyebrow="Checkout" title={data.event.title} intro={`${formatDate(data.event.startsAt)} · ${data.event.venue}`}>
      <form className="card" onSubmit={confirm}>
        <h2>Choose your tickets</h2>
        {!data.bookingOpen && <p className="error">This event has already started.</p>}
        {data.ticketTypes.length === 0 ? <p className="muted">The organizer has not added ticket types yet.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Ticket</th><th>Price</th><th>Left</th><th>Quantity</th></tr></thead>
              <tbody>
                {data.ticketTypes.map(t => (
                  <tr key={t._id}>
                    <td>{t.name}</td>
                    <td>{formatMoney(t.priceMinor)}</td>
                    <td>{t.remainingQuantity === 0 ? 'Sold out' : t.remainingQuantity}</td>
                    <td>
                      <input type="number" min="0" max={Math.min(10, t.remainingQuantity)} value={quantities[t._id] || 0}
                        disabled={busy || uncertain || t.remainingQuantity === 0 || !data.bookingOpen} aria-label={`Quantity of ${t.name}`}
                        onChange={e => setQuantities({ ...quantities, [t._id]: Math.max(0, Number(e.target.value) || 0) })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="row">
          <p className="total">Total: {formatMoney(total)}</p>
          <p className="muted">Simulated checkout — no real payment is taken.</p>
        </div>
        {uncertain && <p role="status">The previous booking result is uncertain. Retry the original request to avoid duplicate tickets.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy || (!uncertain && (items.length === 0 || soldOut || !data.bookingOpen))}>
          {busy ? 'Confirming…' : uncertain ? 'Retry original booking' : 'Confirm booking'}
        </button>
      </form>
    </BookingsPage>
  );
}
