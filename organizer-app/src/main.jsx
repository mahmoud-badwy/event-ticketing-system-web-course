import React from 'react';
import { createRoot } from 'react-dom/client';
import Portal from '../../shared/Portal.jsx';
import { eventRoutes, eventLinks } from './features/events/routes.jsx';
import CheckInPage from './features/check-in/CheckInPage.jsx';
import OrganizerBookings from './features/bookings/pages/OrganizerBookings.jsx';
import EventBookings from './features/bookings/pages/EventBookings.jsx';

const path = '/check-in';
// S4 (O5): bookings overview and the attendee list of one event.
const bookingRoutes = [
  { path: '/bookings', element: <OrganizerBookings /> },
  { path: '/events/:eventId/bookings', element: <EventBookings /> }
];
createRoot(document.getElementById('root')).render(
  <Portal role="organizer" basename={import.meta.env.BASE_URL} baseUrl={import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}
    routes={[...eventRoutes, ...bookingRoutes, { path, element: <CheckInPage /> }]}
    links={[...eventLinks, { to: '/bookings', label: 'Bookings and attendees' }, { to: path, label: 'Check-in and no-shows' }]} />
);
