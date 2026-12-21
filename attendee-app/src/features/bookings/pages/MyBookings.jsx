// A6 — See my bookings and tickets, and cancel a booking.
// Route: /bookings
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import BookingsPage, { Pager } from '../../../../../shared/bookings/BookingsPage.jsx';
import TicketQr from '../components/TicketQr.jsx';
import { formatMoney, formatDate, errorMessage } from '../../../../../shared/bookings/format.js';

export default function MyBookings() {
  const { request } = useAuth();
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancelling, setCancelling] = useState(null); // id of the booking being cancelled
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  async function load() {
    try {
      const data = await request(`/bookings/mine?page=${page}`);
      setBookings(data.bookings); setPagination(data.pagination);
    } catch (err) { setError(errorMessage(err)); }
  }
  useEffect(() => { load(); }, [page]);

  async function cancel(booking) {
    if (!window.confirm(`Cancel your booking for ${booking.event?.title}? All its tickets will be released.`)) return;
    setError(''); setNotice(''); setCancelling(booking._id);
    try {
      await request(`/bookings/${booking._id}/cancel`, { method: 'POST' });
      setNotice('Booking cancelled. Your tickets were released.');
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setCancelling(null); }
  }

  return (
    <BookingsPage eyebrow="Bookings" title="My bookings" intro="Your tickets and booking history.">
      {notice && <p className="success" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {bookings === null && !error && <p role="status">Loading bookings…</p>}
      {bookings?.length === 0 && <div className="card"><p className="muted">You have no bookings yet. Find an event and book your first ticket.</p></div>}
      {bookings?.map(b => {
        const canCancel = b.status === 'confirmed' && new Date(b.event?.startsAt) > new Date() && !b.tickets.some(t => t.status === 'used');
        return (
          <article className="card" key={b._id}>
            <div className="row">
              <div>
                <h3>{b.event?.title || 'Event'}</h3>
                <p className="muted">{b.event && `${formatDate(b.event.startsAt)} · ${b.event.venue}`}</p>
              </div>
              <span className={`status ${b.status}`}>{b.status}</span>
            </div>
            <p className="muted">
              {b.items.map(i => `${i.quantity} × ${i.name}`).join(', ')} · Total {formatMoney(b.totalMinor)} · Booked {formatDate(b.createdAt)}
            </p>
            <ul className="tickets" aria-label="Tickets">
              {b.tickets.map(t => (
                <li key={t._id}>
                  <span className={`status ${t.status}`}>{t.status}</span>
                  <span>{b.items.find(i => i.ticketTypeId === t.ticketTypeId)?.name}</span>
                  <code title="Ticket code shown at check-in">{t.code}</code>
                  {b.status === 'confirmed' && t.status === 'valid' && <TicketQr code={t.code} />}
                </li>
              ))}
            </ul>
            {canCancel && (
              <p className="actions">
                <button className="danger" onClick={() => cancel(b)} disabled={cancelling === b._id}>
                  {cancelling === b._id ? 'Cancelling…' : 'Cancel booking'}
                </button>
              </p>
            )}
          </article>
        );
      })}
      <Pager pagination={pagination} onPage={setPage} />
    </BookingsPage>
  );
}
