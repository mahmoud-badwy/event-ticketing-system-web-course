// O5 — List my events with how many tickets were sold.
// Route: /bookings
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import BookingsPage, { Pager } from '../../../../../shared/bookings/BookingsPage.jsx';
import { formatDate, errorMessage } from '../../../../../shared/bookings/format.js';

export default function OrganizerBookings() {
  const { request } = useAuth();
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  useEffect(() => {
    request(`/bookings/organizer/events?page=${page}`)
      .then(data => { setEvents(data.events); setPagination(data.pagination); })
      .catch(err => setError(errorMessage(err)));
  }, [page]);

  return (
    <BookingsPage eyebrow="Bookings" title="Bookings by event" intro="Choose an event to see its bookings and attendee list.">
      {error && <p className="error" role="alert">{error}</p>}
      {events === null && !error && <p role="status">Loading events…</p>}
      {events?.length === 0 && <div className="card"><p className="muted">You have no events yet. Create an event first.</p></div>}
      {events?.length > 0 && (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Event</th><th>Date</th><th>Status</th><th>Sold / capacity</th><th><span className="sr-only">Action</span></th></tr></thead>
            <tbody>
              {events.map(e => (
                <tr key={e._id}>
                  <td>{e.title}</td>
                  <td>{formatDate(e.startsAt)}</td>
                  <td><span className={`status ${e.status}`}>{e.status}</span></td>
                  <td>{e.sold} / {e.capacity}</td>
                  <td><Link to={`/events/${e._id}/bookings`}>View attendees</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager pagination={pagination} onPage={setPage} />
    </BookingsPage>
  );
}
