import React from 'react';
import MyEventsPage from './pages/MyEventsPage.jsx';
import NewEventPage from './pages/NewEventPage.jsx';
import ManageEventPage from './pages/ManageEventPage.jsx';

// S2 organizer pages. Portal wraps each one in ProtectedRoute.
export { eventLinks } from './links.js';
export const eventRoutes = [
  { path: '/events', element: <MyEventsPage /> },
  { path: '/events/new', element: <NewEventPage /> },
  { path: '/events/:eventId', element: <ManageEventPage /> }
];
