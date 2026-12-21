import React from 'react';
import { Link } from 'react-router-dom';
import EventImage from './EventImage.jsx';
import { categoryLabel, formatDateTime, formatMoney } from '../utils/format.js';

function priceText(event) {
  if (event.fromPriceMinor === null) return 'Tickets not on sale yet';
  if (event.available === 0) return 'Sold out';
  return event.fromPriceMinor === 0 ? 'Free' : `From ${formatMoney(event.fromPriceMinor)}`;
}

export default function EventCard({ event, search }) {
  return (
    <article className="ev-card">
      <Link className="ev-card-cover" to={`/events/${event.id}`} state={{ search }} tabIndex={-1} aria-hidden="true"><EventImage src={event.imageUrl} title={event.title} /></Link>
      <div className="ev-card-body">
        <span className="ev-tag">{categoryLabel(event.category)}</span>
        <h2><Link to={`/events/${event.id}`} state={{ search }}>{event.title}</Link></h2>
        <p className="ev-meta"><time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time><br />{event.venue}</p>
        <div className="ev-card-footer"><p className={`ev-price${event.available === 0 && event.fromPriceMinor !== null ? ' sold-out' : ''}`}>{priceText(event)}</p><Link className="ev-card-action" aria-label={`View tickets for ${event.title}`} to={`/events/${event.id}`} state={{ search }}>View tickets →</Link></div>
      </div>
    </article>
  );
}
