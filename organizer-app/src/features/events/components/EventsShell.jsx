import React from 'react';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import { PortalNav } from '../../../../../shared/Portal.jsx';
import { eventLinks } from '../links.js';
import '../events.css';

// Same header and layout as the shared dashboard (brand, navigation, sign out).
export default function EventsShell({ children }) {
  const { logout, role } = useAuth();
  return (
    <main className="dashboard events-page">
      <header>
        <div className="brand">◈ Eventline <span>{role}</span></div>
        <div className="portal-actions">
          <PortalNav links={eventLinks} />
          <button onClick={logout}>Sign out</button>
        </div>
      </header>
      <section>{children}</section>
    </main>
  );
}
