// Page frame for S4 screens: the team's shared DashboardLayout (header, navigation, sign out)
// plus a title area. Pager shows Previous / Next for lists loaded page by page.
import React from 'react';
import { DashboardLayout } from '../Portal.jsx';
import './bookings.css';

export default function BookingsPage({ eyebrow, title, intro, children }) {
  return (
    <DashboardLayout className="bookings-page">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      {intro && <p>{intro}</p>}
      {children}
    </DashboardLayout>
  );
}

export function Pager({ pagination, busy, onPage }) {
  if (!pagination || (pagination.page === 1 && !pagination.hasMore)) return null;
  return (
    <div className="pager" aria-label="Pages">
      <button type="button" disabled={busy || pagination.page === 1} onClick={() => onPage(pagination.page - 1)}>Previous</button>
      <span aria-live="polite">Page {pagination.page}</span>
      <button type="button" disabled={busy || !pagination.hasMore} onClick={() => onPage(pagination.page + 1)}>Next</button>
    </div>
  );
}
