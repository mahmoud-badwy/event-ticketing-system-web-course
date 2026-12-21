import React from 'react';
import { createRoot } from 'react-dom/client';
import Portal from '../../shared/Portal.jsx';
import { discoveryRoutes, discoveryLinks } from './features/discovery/routes.jsx';
import FeedbackPage from './features/feedback/FeedbackPage.jsx';
import BookEvent from './features/bookings/pages/BookEvent.jsx';
import MyBookings from './features/bookings/pages/MyBookings.jsx';

const path = '/feedback';
// S4: S3's event detail page should link to /events/:eventId/book.
const bookingRoutes = [
  { path: '/events/:eventId/book', element: <BookEvent /> },
  { path: '/bookings', element: <MyBookings /> }
];

createRoot(document.getElementById('root')).render(
  <Portal
    role="attendee"
    basename={import.meta.env.BASE_URL} baseUrl={import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}
    routes={[...discoveryRoutes, ...bookingRoutes, { path, element: <FeedbackPage /> }]}
    links={[...discoveryLinks, { to: '/bookings', label: 'My bookings' }, { to: path, label: 'Ratings and reports' }]}
  />
);
