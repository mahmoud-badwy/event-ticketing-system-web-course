import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../../shared/AuthContext.jsx';
import FeaturePage, { Feedback, formatEventTime, PageControls } from '../../../../shared/event-engagement/FeaturePage.jsx';

const reasons = {
  cancelled_without_notice: 'Cancelled without notice',
  misrepresentation: 'Misrepresentation'
};

function RatingForm({ event, path }) {
  const { request } = useAuth();
  const [score, setScore] = useState(event.ownScore ?? '');
  const [stats, setStats] = useState(event.ratings);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(submission) {
    submission.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const result = await request(`${path}/rating`, { method: 'PUT', body: { score: Number(score) } });
      setStats(result.ratings);
      setNotice('Rating saved.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <p>{stats.count ? `${stats.average.toFixed(1)}/5 · ${stats.count} rating${stats.count === 1 ? '' : 's'}` : 'No ratings yet.'}</p>
    {event.canRate ? (
      <form onSubmit={submit}>
        <div className="engagement-field">
          <label htmlFor={`rating-${event.id}`}>Your rating</label>
          <select id={`rating-${event.id}`} value={score} onChange={change => setScore(change.target.value)} required>
            <option value="">Choose a score</option>
            {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save rating'}</button>
      </form>
    ) : <p>You can rate this event after checking in.</p>}
    <Feedback error={error} notice={notice} />
  </>;
}

function OrganizerReport({ eventId, availableReasons, path }) {
  const { request } = useAuth();
  const [options, setOptions] = useState(availableReasons);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const details = new FormData(form).get('details');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`${path}/flags`, { method: 'POST', body: { reason, details } });
      setOptions(current => current.filter(option => option !== reason));
      setReason('');
      form.reset();
      setNotice('Organizer report submitted.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {options.length > 0 && (
      <form onSubmit={submit}>
        <div className="engagement-field">
          <label htmlFor={`reason-${eventId}`}>Report reason</label>
          <select id={`reason-${eventId}`} required value={reason} onChange={event => setReason(event.target.value)}>
            <option value="">Choose a reason</option>
            {options.map(option => <option key={option} value={option}>{reasons[option]}</option>)}
          </select>
        </div>
        <label>Details (optional)<textarea name="details" maxLength={1000} rows={3} /></label>
        <button disabled={busy}>{busy ? 'Submitting…' : 'Report organizer'}</button>
      </form>
    )}
    <Feedback error={error} notice={notice} />
  </>;
}

export default function FeedbackPage() {
  const { request } = useAuth();
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    let active = true;
    setEvents(null); setError('');
    request(`/event-engagement/attendee/events?page=${page}`).then(result => {
      if (active) { setEvents(result.events); setHasMore(result.pagination.hasMore); }
    }).catch(failure => {
      if (active) setError(failure.message);
    });
    return () => { active = false; };
  }, [page, request]);

  return (
    <FeaturePage title="Ratings and reports">
      <Feedback error={error} />
      {!error && !events && <p role="status">Loading events…</p>}
      {events?.length === 0 && <p>{page === 1 ? 'You have no booked events.' : 'No more booked events.'}</p>}
      {events?.map(event => {
        const path = `/event-engagement/attendee/events/${event.id}`;
        return (
          <article className="account" key={event.id}>
            <h2>{event.title}</h2>
            <p>{formatEventTime(event.startsAt)}{event.status === 'cancelled' && ' · Cancelled'}</p>
            <RatingForm event={event} path={path} />
            <OrganizerReport eventId={event.id} availableReasons={event.reportReasons} path={path} />
          </article>
        );
      })}
      {events && <PageControls page={page} hasMore={hasMore} busy={!events} onPage={setPage} />}
    </FeaturePage>
  );
}
