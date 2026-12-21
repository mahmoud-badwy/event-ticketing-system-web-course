import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import EventsShell from '../components/EventsShell.jsx';
import EventForm from '../components/EventForm.jsx';
import TicketTypesEditor from '../components/TicketTypesEditor.jsx';
import { formatDateTime, statusLabel, hasStarted, ticketsSold } from '../utils/format.js';

// One event: details, publish, O3 ticket types, O4 edit and cancel.
export default function ManageEventPage() {
  const { eventId } = useParams();
  const { request } = useAuth();
  const location = useLocation();
  const [event, setEvent] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState(location.state?.created ? 'Draft created. Add ticket types, then publish your event.' : '');
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function load() {
    const data = await request(`/events/mine/${eventId}`);
    setEvent(data.event);
  }

  useEffect(() => {
    let active = true;
    setEvent(null); setLoadError('');
    request(`/events/mine/${eventId}`).then(data => { if (active) setEvent(data.event); })
      .catch(err => { if (active) setLoadError(err.status === 404 || err.status === 400 ? 'Event not found.' : err.message); });
    return () => { active = false; };
  }, [eventId, request]);

  // shared helper for publish/cancel: clear messages, set busy, call the API, show the returned event and a success text,
  // or the error message. finally always clears busy.
  async function act(action, success) {
    setError(''); setMessage(''); setBusy(true);
    try { const data = await action(); setEvent(data.event); setMessage(success(data)); return true; }
    catch (err) { setError(err.message); return false; }
    finally { setBusy(false); }
  }

  const publish = () => act(() => request(`/events/${eventId}/publish`, { method: 'POST' }), () => 'Event published.');

  async function cancel(e) {
    e.preventDefault();
    const reason = new FormData(e.currentTarget).get('reason');
    const done = await act(
      () => request(`/events/${eventId}/cancel`, { method: 'POST', body: reason.trim() ? { reason } : {} }),
      data => `Event cancelled. ${data.cancelledBookings} booking(s) were cancelled and their tickets released.`
    );
    if (done) setConfirmCancel(false);
  }

  async function saveDetails(changes) {
    const data = await request(`/events/${eventId}`, { method: 'PATCH', body: changes });
    setEvent(data.event); setError(''); setMessage('Event details saved.');
  }

  if (loadError) return <EventsShell><p className="error" role="alert">{loadError}</p><Link to="/events">Back to my events</Link></EventsShell>;
  if (!event) return <EventsShell><p role="status">Loading event…</p></EventsShell>;

  const started = hasStarted(event);
  // same rule as the server (cancelled or started events cannot change). The server still enforces it.
  const editable = event.status !== 'cancelled' && !started;
  const sold = ticketsSold(event);

  return (
    <EventsShell>
      <div className="page-head">
        <div>
          <p className="eyebrow">MANAGE EVENT</p>
          <h1>{event.title}</h1>
          <p><span className={`status ${event.status}`}>{statusLabel[event.status]}</span> · {formatDateTime(event.startsAt)} · {event.venue}</p>
        </div>
        <Link to="/events">Back to my events</Link>
      </div>

      {message && <p className="success" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {event.status === 'cancelled' && <p className="notice">This event was cancelled on {formatDateTime(event.cancelledAt)}{event.cancellationReason ? ` (reason: ${event.cancellationReason})` : ''}. It can no longer be changed.</p>}
      {event.status !== 'cancelled' && started && <p className="notice">This event has already started, so it can no longer be changed.</p>}

      <section className="account" aria-labelledby="overview-heading">
        <h2 id="overview-heading">Overview</h2>
        <img className="event-image" src={event.imageUrl} alt={`Image for ${event.title}`} />
        <dl className="meta">
          <dt>Category</dt><dd>{event.category}</dd>
          <dt>Description</dt><dd>{event.description}</dd>
          <dt>Tickets sold</dt><dd>{sold}</dd>
        </dl>
        {editable && (
          <div className="actions">
            {event.status === 'draft' && <button className="primary" disabled={busy || !event.ticketTypes.length} onClick={publish}>Publish event</button>}
            {event.status === 'draft' && !event.ticketTypes.length && <small>Add a ticket type to publish.</small>}
            {!confirmCancel && <button type="button" className="danger" onClick={() => { setConfirmCancel(true); setMessage(''); }}>Cancel event…</button>}
          </div>
        )}
        {editable && confirmCancel && (
          <form onSubmit={cancel} aria-label="Confirm event cancellation">
            <p className="notice">Cancelling cannot be undone. {sold > 0 ? `All ${sold} sold ticket(s) will be cancelled and their bookings released.` : 'No tickets have been sold yet.'}</p>
            <label>Reason shown to attendees (optional)<textarea name="reason" maxLength={500} /></label>
            <div className="actions">
              <button className="primary" disabled={busy}>{busy ? 'Cancelling…' : 'Confirm cancellation'}</button>
              <button type="button" onClick={() => setConfirmCancel(false)}>Keep event</button>
            </div>
          </form>
        )}
      </section>

      <TicketTypesEditor event={event} editable={editable} onChanged={load} />

      {editable && (
        <section className="account" aria-labelledby="edit-heading">
          <h2 id="edit-heading">Edit details</h2>
          <EventForm key={event.updatedAt} initial={event} lockSchedule={sold > 0} submitLabel="Save changes" busyLabel="Saving…" onSubmit={saveDetails} />
        </section>
      )}
    </EventsShell>
  );
}
