import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import './features.css';

export default function FeaturePage({ title, children }) {
  const { role } = useAuth();

  return (
    <main className="dashboard s5-page">
      <header>
        <div className="brand">◈ Eventline <span>{role}</span></div>
        <Link to="/dashboard">Dashboard</Link>
      </header>
      <section>
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  );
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
