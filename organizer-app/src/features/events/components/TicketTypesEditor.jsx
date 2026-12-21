import React, { useState } from 'react';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import { formatMoney, poundsToMinor, minorToPounds } from '../utils/format.js';

// O3: ticket types (name, price, quantity) for one event.
// Prices are typed in EGP and sent to the API as whole piastres.
export default function TicketTypesEditor({ event, editable, onChanged }) {
  const { request } = useAuth();
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const base = `/events/${event._id}/ticket-types`;

  // converts what the organizer typed (price in EGP) to what the API wants (piastres, quantity as a number).
  function read(form) {
    const data = Object.fromEntries(new FormData(form));
    const priceMinor = poundsToMinor(data.price);
    if (priceMinor === null) throw new Error('Enter the price in EGP, for example 150 or 150.50');
    return { name: data.name.trim(), priceMinor, capacity: Number(data.capacity) };
  }

  // shared helper for add/save/delete: call the API, show a message, then onChanged() reloads the event so the table is fresh.
  async function run(action, success) {
    setError(''); setMessage(''); setBusy(true);
    try { await action(); setMessage(success); await onChanged(); return true; }
    catch (err) { setError(err.message); return false; }
    finally { setBusy(false); }
  }

  async function add(e) {
    e.preventDefault();
    const form = e.currentTarget;
    let body;
    try { body = read(form); } catch (err) { setError(err.message); return; }
    if (await run(() => request(base, { method: 'POST', body }), `Ticket type "${body.name}" added.`)) form.reset();
  }

  async function save(e, ticketType) {
    e.preventDefault();
    let body;
    try { body = read(e.currentTarget); } catch (err) { setError(err.message); return; }
    // PATCH only the fields that changed; if nothing changed, just close the edit row.
    const changes = Object.fromEntries(Object.entries(body).filter(([key, value]) => value !== ticketType[key]));
    if (!Object.keys(changes).length) { setEditingId(null); return; }
    if (await run(() => request(`${base}/${ticketType._id}`, { method: 'PATCH', body: changes }), `Ticket type "${body.name}" updated.`)) setEditingId(null);
  }

  async function remove(ticketType) {
    if (!window.confirm(`Delete the "${ticketType.name}" ticket type? This cannot be undone.`)) return;
    await run(() => request(`${base}/${ticketType._id}`, { method: 'DELETE' }), `Ticket type "${ticketType.name}" deleted.`);
  }

  return (
    <section className="account" aria-labelledby="ticket-types-heading">
      <h2 id="ticket-types-heading">Ticket types</h2>
      <p>Each ticket type has its own price and quantity. Attendees can never buy more than the quantity you set.</p>
      {message && <p className="success" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {event.ticketTypes.length === 0
        ? <p className="notice">No ticket types yet. Add at least one before publishing.</p>
        : (
          <div className="table-wrap" role="region" aria-label="Ticket types" tabIndex={0}>
            <table>
              <thead><tr><th scope="col">Name</th><th scope="col">Price (EGP)</th><th scope="col">Quantity</th><th scope="col">Sold</th><th scope="col">Remaining</th>{editable && <th scope="col">Actions</th>}</tr></thead>
              <tbody>
                {event.ticketTypes.map(t => editingId === t._id ? (
                  <tr key={t._id}>
                    <td colSpan={editable ? 6 : 5}>
                      <form className="grid-2" onSubmit={e => save(e, t)}>
                        <label>Name<input name="name" required maxLength={60} defaultValue={t.name} /></label>
                        <label>Price (EGP)<input name="price" required inputMode="decimal" defaultValue={minorToPounds(t.priceMinor)} /></label>
                        <label>Quantity<input name="capacity" type="number" required min={Math.max(1, t.sold)} step={1} defaultValue={t.capacity} /></label>
                        <div className="row-actions"><button className="primary" disabled={busy}>Save</button><button type="button" onClick={() => setEditingId(null)}>Cancel</button></div>
                      </form>
                    </td>
                  </tr>
                ) : (
                  <tr key={t._id}>
                    <td>{t.name}</td><td>{formatMoney(t.priceMinor)}</td><td>{t.capacity}</td><td>{t.sold}</td><td>{t.remainingQuantity}</td>
                    {editable && <td><div className="row-actions">
                      <button type="button" onClick={() => { setEditingId(t._id); setError(''); setMessage(''); }} aria-label={`Edit ${t.name}`}>Edit</button>
                      <button type="button" className="danger" disabled={busy || t.sold > 0} onClick={() => remove(t)} aria-label={`Delete ${t.name}`} title={t.sold > 0 ? 'Ticket types with sales cannot be deleted' : undefined}>Delete</button>
                    </div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      {editable && (
        <form onSubmit={add} aria-label="Add ticket type">
          <h3>Add a ticket type</h3>
          <div className="grid-2">
            <label>Name<input name="name" required maxLength={60} placeholder="e.g. General or VIP" /></label>
            <label>Price (EGP)<input name="price" required inputMode="decimal" placeholder="e.g. 150" /></label>
            <label>Quantity<input name="capacity" type="number" required min={1} step={1} placeholder="e.g. 100" /></label>
          </div>
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Add ticket type'}</button>
        </form>
      )}
    </section>
  );
}
