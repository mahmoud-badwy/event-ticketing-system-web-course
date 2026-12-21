import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../../shared/AuthContext.jsx';
import FeaturePage, { Feedback, formatEventTime, PageControls } from '../../../../shared/event-engagement/FeaturePage.jsx';
import { normalizeTicketCode } from '../../../../shared/event-engagement/ticketCode.mjs';
import TicketScanner from './TicketScanner.jsx';

function CheckInForm({ path }) {
  const { request } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const inFlight = useRef(false);

  const scannerError = useCallback(message => {
    setError(message);
    setNotice('');
  }, []);

  const checkIn = useCallback(async value => {
    if (inFlight.current) return;
    setError('');
    setNotice('');
    const payload = normalizeTicketCode(value);
    if (!payload) {
      setError('Enter or scan a valid Eventline ticket code (64 hexadecimal characters).');
      return;
    }
    setCode(payload);
    inFlight.current = true;
    setBusy(true);
    try {
      const { checkedInAt } = await request(`${path}/check-in`, { method: 'POST', body: { code: payload } });
      setCode('');
      setNotice(`Ticket checked in at ${formatEventTime(checkedInAt)}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [path, request]);

  function submit(event) {
    event.preventDefault();
    if (!scanning) checkIn(code);
  }

  return (
    <div className="account">
      <h2>Check in a ticket</h2>
      <form onSubmit={submit}>
        <label>Ticket code<input name="code" required minLength={64} maxLength={64} autoComplete="off" spellCheck={false} value={code} onChange={event => setCode(event.target.value)} disabled={busy || scanning} /></label>
        <button className="primary" disabled={busy || scanning}>{busy ? 'Checking in…' : 'Check in'}</button>
      </form>
      <TicketScanner disabled={busy} onScan={checkIn} onError={scannerError} onActivityChange={setScanning} />
      <Feedback error={error} notice={notice} />
    </div>
  );
}

function NoShowReports({ path, endsAt }) {
  const { request } = useAuth();
  const [bookings, setBookings] = useState(null);
  const [bookingId, setBookingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  async function load(nextPage = 1) {
    const result = await request(`${path}/no-shows?page=${nextPage}`);
    setBookings(result.bookings);
    setPage(result.pagination.page);
    setHasMore(result.pagination.hasMore);
    setBookingId('');
  }

  async function findBookings(nextPage = 1) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await load(nextPage);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const details = new FormData(event.currentTarget).get('details');
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await request(`${path}/no-shows/${bookingId}`, { method: 'POST', body: { details } });
      setNotice('No-show report submitted.');
      setBookings(null);
      await load();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="account">
      <h2>Report a no-show</h2>
      <p>Eligible bookings are available after {formatEventTime(endsAt)}.</p>
      {bookings === null && <button type="button" onClick={() => findBookings()} disabled={busy}>Find eligible bookings</button>}
      {bookings?.length === 0 && <p>No eligible bookings.</p>}
      {bookings?.length > 0 && (
        <form onSubmit={submit}>
          <div className="engagement-field">
            <label htmlFor="engagement-booking">Booking</label>
            <select id="engagement-booking" value={bookingId} onChange={event => setBookingId(event.target.value)} required>
              <option value="">Choose a booking</option>
              {bookings.map(booking => (
                <option key={booking.id} value={booking.id}>{booking.attendeeName} ({booking.id.slice(-6)})</option>
              ))}
            </select>
          </div>
          <label>Details (optional)<textarea name="details" maxLength={1000} rows={3} /></label>
          <button className="primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit no-show report'}</button>
        </form>
      )}
      {bookings && <PageControls page={page} hasMore={hasMore} busy={busy} onPage={findBookings} />}
      <Feedback error={error} notice={notice} />
    </div>
  );
}

export default function CheckInPage() {
  const { request } = useAuth();
  const [events, setEvents] = useState(null);
  const [eventId, setEventId] = useState('');
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    let active = true;
    setEvents(null); setEventId(''); setError('');
    request(`/event-engagement/organizer/events?page=${page}`).then(result => {
      if (active) { setEvents(result.events); setHasMore(result.pagination.hasMore); }
    }).catch(failure => {
      if (active) setError(failure.message);
    });
    return () => { active = false; };
  }, [page, request]);

  const event = events?.find(item => item.id === eventId);
  const path = `/event-engagement/organizer/events/${eventId}`;

  return (
    <FeaturePage title="Check-in and no-shows">
      <Feedback error={error} />
      {!error && !events && <p role="status">Loading events…</p>}
      {events?.length === 0 && <p>No published events.</p>}
      {events?.length > 0 && (
        <div className="account engagement-field">
          <label htmlFor="engagement-event">Event</label>
          <select id="engagement-event" value={eventId} onChange={change => setEventId(change.target.value)}>
            <option value="">Choose an event</option>
            {events.map(item => (
              <option key={item.id} value={item.id}>{item.title} — {formatEventTime(item.startsAt)}</option>
            ))}
          </select>
        </div>
      )}
      {events && <PageControls page={page} hasMore={hasMore} busy={!events} onPage={setPage} />}
      {event && <React.Fragment key={event.id}>
        <p>Check-in runs from {formatEventTime(event.startsAt)} to {formatEventTime(event.checkInEndsAt)}.</p>
        <CheckInForm path={path} />
        <NoShowReports path={path} endsAt={event.checkInEndsAt} />
      </React.Fragment>}
    </FeaturePage>
  );
}
