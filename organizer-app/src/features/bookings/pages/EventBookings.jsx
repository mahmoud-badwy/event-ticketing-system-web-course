// O5 — Bookings and attendee list for one of my events.
// Route: /events/:eventId/bookings
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import BookingsPage, { Pager } from '../../../../../shared/bookings/BookingsPage.jsx';
import { formatMoney, formatDate, errorMessage } from '../../../../../shared/bookings/format.js';

export default function EventBookings() {
  const { eventId } = useParams();
  const { request } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    request(`/bookings/organizer/events/${eventId}?page=${page}`).then(setData).catch(err => setError(errorMessage(err)));
  }, [eventId, page]);

  if (!data) {
    return (
      <BookingsPage title="Event bookings">
        {error ? <p className="error" role="alert">{error}</p> : <p role="status">Loading bookings…</p>}
        <Link to="/bookings">Back to bookings</Link>
      </BookingsPage>
    );
  }

  return (
    <BookingsPage eyebrow="Event bookings" title={data.event.title} intro={`${formatDate(data.event.startsAt)} · ${data.event.venue}`}>
      <p><Link to="/bookings">← Back to bookings</Link></p>
      <div className="stats">
        <div><strong>{data.totals.sold}</strong>tickets sold</div>
        <div><strong>{data.totals.remaining}</strong>tickets left</div>
        <div><strong>{data.totals.capacity}</strong>capacity</div>
        <div><strong>{data.totals.activeBookings}</strong>active bookings</div>
      </div>

      <div className="card table-wrap">
        <h2>Ticket types</h2>
        <table>
          <thead><tr><th>Type</th><th>Price</th><th>Sold</th><th>Left</th><th>Capacity</th></tr></thead>
          <tbody>
            {data.ticketTypes.map(t => (
              <tr key={t._id}><td>{t.name}</td><td>{formatMoney(t.priceMinor)}</td><td>{t.sold}</td><td>{t.remaining}</td><td>{t.capacity}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card table-wrap">
        <h2>Attendee list</h2>
        {data.bookings.length === 0 ? <p className="muted">No bookings yet.</p> : (
          <table>
            <thead><tr><th>Attendee</th><th>Email</th><th>Tickets</th><th>Checked in</th><th>Total</th><th>Status</th><th>Booked</th></tr></thead>
            <tbody>
              {data.bookings.map(b => (
                <tr key={b._id}>
                  <td>{b.attendee?.name}</td>
                  <td>{b.attendee?.email}</td>
                  <td>{b.items.map(i => `${i.quantity} × ${i.name}`).join(', ')}</td>
                  <td>{b.usedCount} / {b.ticketCount}</td>
                  <td>{formatMoney(b.totalMinor)}</td>
                  <td><span className={`status ${b.status}`}>{b.status}</span></td>
                  <td>{formatDate(b.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager pagination={data.pagination} onPage={setPage} />
      </div>
    </BookingsPage>
  );
}
