import React, { useState } from 'react';
import { toLocalInput, fromLocalInput } from '../utils/format.js';

// Event details form for O2 (create) and O4 (edit).
// In edit mode only the changed fields are sent (PATCH).
// lockSchedule disables date and venue once tickets are sold (the API enforces this too).
export default function EventForm({ initial, submitLabel, busyLabel, onSubmit, lockSchedule = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    // FormData reads every input by its name attribute. A disabled input (date/venue when locked) is not included.
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const fields = {
      title: data.title,
      description: data.description,
      category: data.category,
      venue: data.venue,
      imageUrl: data.imageUrl,
      ...(data.startsAt ? { startsAt: fromLocalInput(data.startsAt) } : {})
    };
    // never send date or venue after sales. The browser only helps; the server rejects it with 409 anyway.
    if (lockSchedule) { delete fields.startsAt; delete fields.venue; }
    let payload = fields;
    // edit mode (PATCH): send only the fields that changed. The date is compared by time value, text after trim().
    if (initial) {
      payload = Object.fromEntries(Object.entries(fields).filter(([key, value]) =>
        key === 'startsAt' ? new Date(value).getTime() !== new Date(initial.startsAt).getTime() : value.trim() !== String(initial[key])));
      if (!Object.keys(payload).length) { setError('Nothing changed yet.'); return; }
    }
    setBusy(true);
    try { await onSubmit(payload); }
    catch (err) { setError(err.message === 'Failed to fetch' ? 'Cannot reach the API. Check your connection.' : err.message); }
    // busy disables the submit button so a double click cannot send the request twice.
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit}>
      <label>Event title<input name="title" required maxLength={150} defaultValue={initial?.title} /></label>
      <label>Description<textarea name="description" required maxLength={5000} defaultValue={initial?.description} /></label>
      <div className="grid-2">
        <label>Category<input name="category" required maxLength={60} defaultValue={initial?.category} placeholder="e.g. music" /></label>
        <label>Date and time<input name="startsAt" type="datetime-local" required disabled={lockSchedule} defaultValue={initial ? toLocalInput(initial.startsAt) : undefined} /></label>
      </div>
      <label>Venue<input name="venue" required maxLength={250} disabled={lockSchedule} defaultValue={initial?.venue} /></label>
      {lockSchedule && <small>Date and venue are locked because tickets have been sold.</small>}
      <label>Image URL<input name="imageUrl" type="url" required maxLength={2048} defaultValue={initial?.imageUrl} placeholder="https://…" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? busyLabel : submitLabel}</button>
    </form>
  );
}
