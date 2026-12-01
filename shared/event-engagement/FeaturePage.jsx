import React from 'react';
import { DashboardLayout } from '../Portal.jsx';
import './features.css';

export default function FeaturePage({ title, children }) {
  return <DashboardLayout className="engagement-page"><h1>{title}</h1>{children}</DashboardLayout>;
}

export function PageControls({ page, hasMore, busy, onPage }) {
  return <div className="engagement-pagination" aria-label="Pages">
    <button type="button" disabled={busy || page === 1} onClick={() => onPage(page - 1)}>Previous</button>
    <span aria-live="polite">Page {page}</span>
    <button type="button" disabled={busy || !hasMore} onClick={() => onPage(page + 1)}>Next</button>
  </div>;
}

export const formatEventTime = value => new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium', timeStyle: 'short'
}).format(new Date(value));

export function Feedback({ error, notice }) {
  return <>
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </>;
}
