import React from 'react';
import { createRoot } from 'react-dom/client';
import Portal from '../../shared/Portal.jsx';
import FeedbackPage from './features/s5/FeedbackPage.jsx';

const path = '/feedback';

createRoot(document.getElementById('root')).render(
  <Portal
    role="attendee"
    baseUrl={import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}
    routes={[{ path, element: <FeedbackPage /> }]}
    links={[{ to: path, label: 'Ratings and reports' }]}
  />
);
