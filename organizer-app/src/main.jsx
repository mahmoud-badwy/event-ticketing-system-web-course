import React from 'react';
import { createRoot } from 'react-dom/client';
import Portal from '../../shared/Portal.jsx';
import { eventRoutes, eventLinks } from './features/events/routes.jsx';
import CheckInPage from './features/s5/CheckInPage.jsx';

const path = '/check-in';
createRoot(document.getElementById('root')).render(
  <Portal role="organizer" baseUrl={import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}
    routes={[...eventRoutes, { path, element: <CheckInPage /> }]}
    links={[...eventLinks, { to: path, label: 'Check-in and no-shows' }]} />
);
