import React from 'react';
import { DashboardLayout } from '../../../../../shared/Portal.jsx';
import '../events.css';

export default function EventsShell({ children }) {
  return <DashboardLayout className="events-page">{children}</DashboardLayout>;
}
