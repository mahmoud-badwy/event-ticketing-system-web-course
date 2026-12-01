import React from 'react';
import EventsPage from './pages/EventsPage.jsx';
import EventDetailPage from './pages/EventDetailPage.jsx';

export const discoveryLinks = [{ to: '/events', label: 'Browse events' }];
export const discoveryRoutes = [
  { path: '/events', element: <EventsPage /> },
  { path: '/events/:eventId', element: <EventDetailPage /> }
];
