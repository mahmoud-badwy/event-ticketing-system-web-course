import React from 'react';
import { createRoot } from 'react-dom/client';
import Portal from '../../shared/Portal.jsx';
createRoot(document.getElementById('root')).render(<Portal role="organizer" baseUrl={import.meta.env.VITE_API_URL || 'http://localhost:5000/api'} />);
