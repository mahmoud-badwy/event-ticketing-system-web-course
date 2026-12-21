import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import EventsShell from '../components/EventsShell.jsx';
import { formatDateTime, statusLabel, ticketsSold, ticketsTotal } from '../utils/format.js';

// O2/O4: list of the organizer's own events.
export default function MyEventsPage() {
  const { request } = useAuth();
  // null = still loading, [] = loaded but empty. That is how the page tells the loading and empty states apart.
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    // 'active' ignores a late answer if the user changed page or left the screen before it arrived (avoids showing stale data).
    let active = true;
    setError(''); setEvents(null);
    request(`/events/mine?page=${page}`)
      .then(data => { if (active) { setEvents(data.events); setHasMore(data.pagination.hasMore); } })
      .catch(err => { if (active) setError(err.message === 'Failed to fetch' ? 'Cannot reach the API. Check your connection.' : err.message); });
    return () => { active = false; };
  }, [page, request]);


  return (
    <EventsShell>
      <div className="page-head">
        <div><p className="eyebrow">EVENT MANAGEMENT</p><h1>My events</h1><p>Create events, set ticket types and manage what attendees see.</p></div>
        <Link className="button-link primary" to="/events/new">Create event</Link>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!error && events === null && <p role="status">Loading your events…</p>}
      {page === 1 && events?.length === 0 && (
        <div className="account empty"><h2>No events yet</h2><p>Create your first event, add its ticket types, then publish it.</p><Link to="/events/new">Create your first event</Link></div>
      )}
      {events?.length > 0 && (
        <div className="account table-wrap" role="region" aria-label="My events" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Event</th><th scope="col">Date</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Tickets sold</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {events.map(e => (
                <tr key={e._id}>
                  <td>{e.title}</td>
                  <td>{formatDateTime(e.startsAt)}</td>
                  <td>{e.category}</td>
                  <td><span className={`status ${e.status}`}>{statusLabel[e.status]}</span></td>
                  <td>{ticketsSold(e)} / {ticketsTotal(e)}</td>
                  <td><Link to={`/events/${e._id}`} aria-label={`Manage ${e.title}`}>Manage</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {events && page > 1 && events.length === 0 && <p>No more events.</p>}
      <div className="actions" aria-label="Event pages"><button disabled={page === 1 || !events} onClick={() => setPage(p => p - 1)}>Previous</button><span aria-live="polite">Page {page}</span><button disabled={!events || !hasMore} onClick={() => setPage(p => p + 1)}>Next</button></div>
    </EventsShell>
  );
}
