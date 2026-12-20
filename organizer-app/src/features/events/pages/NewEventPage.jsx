import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import EventsShell from '../components/EventsShell.jsx';
import EventForm from '../components/EventForm.jsx';

// O2: create an event. It is saved as a draft; ticket types are added next.
export default function NewEventPage() {
  const { request } = useAuth();
  const navigate = useNavigate();

  async function create(fields) {
    // request() is the shared API helper; it adds the Authorization: Bearer token automatically.
    // If the server answers with an error it throws, and EventForm shows the message.
    const { event } = await request('/events', { method: 'POST', body: fields });
    navigate(`/events/${event._id}`, { state: { created: true } });
  }

  return (
    <EventsShell>
      <div className="page-head">
        <div><p className="eyebrow">NEW EVENT</p><h1>Create an event</h1><p>Your event is saved as a draft. You will add ticket types and publish it on the next screen.</p></div>
        <Link to="/events">Back to my events</Link>
      </div>
      <div className="account">
        <EventForm submitLabel="Create draft event" busyLabel="Creating…" onSubmit={create} />
      </div>
    </EventsShell>
  );
}
