import React, { useEffect, useId, useState } from 'react';
import QRCode from 'qrcode';
import { normalizeTicketCode } from '../../../../../shared/event-engagement/ticketCode.mjs';
import './ticket-qr.css';

export default function TicketQr({ code }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setImage('');
    setError('');
    const payload = normalizeTicketCode(code);
    if (!payload) {
      setError('The QR code is unavailable. Use the ticket code above.');
      return;
    }
    QRCode.toDataURL(payload, {
      width: 296,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' }
    }).then(url => {
      if (active) setImage(url);
    }).catch(() => {
      if (active) setError('Could not generate the QR code. Use the ticket code above.');
    });
    return () => { active = false; };
  }, [code, open]);

  return (
    <div className="ticket-qr">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
        {open ? 'Hide QR code' : 'Show QR code'}
      </button>
      <div id={id} className="ticket-qr-panel" hidden={!open}>
        {open && error && <p className="error" role="alert">{error}</p>}
        {open && !error && !image && <p role="status">Generating QR code…</p>}
        {open && image && <>
          <img src={image} alt="Ticket QR code for check-in" width="296" height="296" />
          <p className="muted">Show this QR code to the organizer at check-in. Keep it private.</p>
        </>}
      </div>
    </div>
  );
}
