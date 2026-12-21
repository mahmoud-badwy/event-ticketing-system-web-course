import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import { DashboardLayout } from '../../../../../shared/Portal.jsx';
import EventFilters from '../components/EventFilters.jsx';
import EventCard from '../components/EventCard.jsx';
import { filterQuery, friendlyError, readFilters } from '../utils/format.js';
import '../discovery.css';

const PAGE_SIZE = 12;

export default function EventsPage() {
  const { request } = useAuth();
  const [params, setParams] = useSearchParams();
  const applied = readFilters(params);
  const page = Number(params.get('page')) || 1;
  const search = params.toString();

  const [events, setEvents] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setEvents(null); setError('');
    const query = filterQuery(readFilters(new URLSearchParams(search)), { page, limit: PAGE_SIZE });
    request(`/attendee/events?${query}`)
      .then(data => { if (active) { setEvents(data.events); setHasMore(data.pagination.hasMore); } })
      .catch(err => { if (active) setError(friendlyError(err)); });
    return () => { active = false; };
  }, [search, page, request]);

  const apply = filters => setParams(filterQuery(filters));
  const goTo = next => setParams(filterQuery(applied, { page: next > 1 ? next : '' }));
  const filtered = Object.values(applied).some(Boolean);

  return (
    <DashboardLayout className="discovery-page">
      <div className="market-hero"><div><h1>Upcoming events</h1><p>Discover live experiences, meet new people and book your next great day out.</p></div></div>

      <EventFilters key={filterQuery(applied).toString()} applied={applied} onApply={apply} onClear={() => setParams({})} />

      {error && <p className="error" role="alert">{error}</p>}
      {!error && events === null && <p role="status">Loading events…</p>}
      {events?.length === 0 && (
        <div className="account ev-empty">
          <h2>{page > 1 ? 'No more events' : filtered ? 'No events match your search' : 'No upcoming events yet'}</h2>
          <p>{filtered ? 'Try other words, another category or a wider date range.' : 'Check back soon: organizers are adding new events.'}</p>
          {filtered && <button type="button" onClick={() => setParams({})}>Clear filters</button>}
        </div>
      )}
      {events?.length > 0 && (
        <><div className="market-results"><h2>{filtered ? "Search results" : "Explore upcoming events"}</h2><span>{events.length} events on this page</span></div><div className="ev-grid" aria-live="polite">
          {events.map(e => <EventCard key={e.id} event={e} search={search} />)}
        </div></>
      )}
      {(page > 1 || hasMore) && (
        <nav className="ev-pages" aria-label="Event pages">
          <button type="button" disabled={page === 1 || !events} onClick={() => goTo(page - 1)}>Previous</button>
          <span aria-live="polite">Page {page}</span>
          <button type="button" disabled={!events || !hasMore} onClick={() => goTo(page + 1)}>Next</button>
        </nav>
      )}
    </DashboardLayout>
  );
}
