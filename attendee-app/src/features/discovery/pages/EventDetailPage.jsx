import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import { DashboardLayout } from '../../../../../shared/Portal.jsx';
import EventImage from '../components/EventImage.jsx';
import CommentsSection from '../components/CommentsSection.jsx';
import { categoryLabel, formatDateTime, formatMoney, friendlyError } from '../utils/format.js';
import '../discovery.css';

export default function EventDetailPage() {
  const { eventId } = useParams();
  const { request } = useAuth();
  const location = useLocation();
  const [event, setEvent] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setEvent(null); setError('');
    request(`/attendee/events/${eventId}`)
      .then(data => { if (active) setEvent(data.event); })
      .catch(err => { if (active) setError(err.status === 404 ? 'This event is not available. It may have been cancelled or already started.' : friendlyError(err)); });
    return () => { active = false; };
  }, [eventId, request]);

  const back = `/events${location.state?.search ? `?${location.state.search}` : ''}`;

  return (
    <DashboardLayout className="discovery-page">
      <Link className="ev-back" to={back}>← All events</Link>
      {error && <p className="error" role="alert">{error}</p>}
      {!error && !event && <p role="status">Loading event…</p>}
      {event && (
        <>
          <div className="ev-detail-head">
            <EventImage src={event.imageUrl} title={event.title} className="ev-hero" />
            <div>
              <span className="ev-tag">{categoryLabel(event.category)}</span>
              <h1>{event.title}</h1>
              <dl className="ev-facts">
                <dt>When</dt><dd><time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time></dd>
                <dt>Where</dt><dd>{event.venue}</dd>
                {event.organizer && <><dt>Organizer</dt><dd>{event.organizer.name}</dd></>}
              </dl>
            </div>
          </div>

          <section className="account">
            <h2>About this event</h2>
            <p className="ev-description">{event.description}</p>
          </section>

          <section className="account">
            <h2>Tickets</h2>
            {event.ticketTypes.length === 0 ? <p>The organizer has not added tickets yet.</p> : (
              <div className="ev-table-wrap" role="region" aria-label="Ticket prices" tabIndex={0}>
                <table>
                  <thead><tr><th scope="col">Ticket</th><th scope="col">Price</th><th scope="col">Availability</th></tr></thead>
                  <tbody>
                    {event.ticketTypes.map(t => (
                      <tr key={t.id}>
                        <td>{t.name}</td>
                        <td>{t.priceMinor === 0 ? 'Free' : formatMoney(t.priceMinor)}</td>
                        <td>{t.remainingQuantity === 0 ? <span className="ev-soldout">Sold out</span> : `${t.remainingQuantity} left`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {event.ticketTypes.some(t => t.remainingQuantity > 0) ? <p><Link className="button-link primary" to={`/events/${event.id}/book`}>Book tickets</Link></p> : <p role="status">No tickets available for booking.</p>}
          <CommentsSection key={event.id} eventId={event.id} />
        </>
      )}
    </DashboardLayout>
  );
}
