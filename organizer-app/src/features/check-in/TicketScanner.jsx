import React, { useCallback, useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';
import './ticket-scanner.css';

function CameraView({ onRead, onFailure }) {
  const video = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    let consumed = false;
    let scanner;
    try {
      scanner = new QrScanner(video.current, result => {
        if (!active || consumed) return;
        consumed = true;
        scanner.stop();
        onRead(result.data);
      }, {
        preferredCamera: 'environment',
        returnDetailedScanResult: true,
        highlightScanRegion: true,
        highlightCodeOutline: true,
        onDecodeError: failure => {
          // A frame with no visible QR is normal; report actual decoder failures.
          if (!active || consumed || failure === QrScanner.NO_QR_CODE_FOUND || failure?.message === QrScanner.NO_QR_CODE_FOUND) return;
          consumed = true;
          onFailure('Camera decoding stopped. Try again or use a QR image or manual code.');
        }
      });
      scanner.start().then(() => {
        if (active) setReady(true);
      }).catch(() => {
        if (active) onFailure('Could not open the camera. Check camera permissions or use a QR image or manual code.');
      });
    } catch {
      onFailure('Camera scanning is unavailable. Use a QR image or manual code.');
    }
    return () => {
      active = false;
      scanner?.destroy();
    };
  }, [onRead, onFailure]);

  return <div className="qr-camera">
    <video ref={video} muted playsInline aria-label="QR scanner camera preview" />
    <p role="status">{ready ? 'Position the ticket QR code inside the camera frame.' : 'Starting camera…'}</p>
  </div>;
}

export default function TicketScanner({ disabled, onScan, onError, onActivityChange }) {
  const [mode, setMode] = useState(null);
  const mounted = useRef(false);
  const processing = useRef(false);
  const cameraSupported = window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const end = useCallback(() => {
    processing.current = false;
    setMode(null);
    onActivityChange(false);
  }, [onActivityChange]);

  const read = useCallback(data => {
    end();
    onScan(data);
  }, [end, onScan]);

  const fail = useCallback(message => {
    end();
    onError(message);
  }, [end, onError]);

  function startCamera() {
    if (disabled || processing.current) return;
    processing.current = true;
    onError('');
    setMode('camera');
    onActivityChange(true);
  }

  async function scanImage(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || disabled || processing.current) return;
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      onError('Choose an image file up to 10 MB.');
      return;
    }
    processing.current = true;
    setMode('image');
    onActivityChange(true);
    onError('');
    try {
      const result = await QrScanner.scanImage(file, { returnDetailedScanResult: true, alsoTryWithoutScanRegion: true });
      if (mounted.current) read(result.data);
    } catch {
      if (mounted.current) fail('No readable QR code found. Try a clearer image or enter the ticket code manually.');
    }
  }

  return <section className="ticket-scanner" aria-label="QR ticket scanning">
    <h3>Scan QR code</h3>
    <p>Scan a ticket to check it in automatically for the selected event.</p>
    <div className="qr-actions">
      {mode === 'camera'
        ? <button type="button" onClick={end}>Stop QR scanner</button>
        : <button type="button" onClick={startCamera} disabled={disabled || Boolean(mode) || !cameraSupported}>Start QR scanner</button>}
      <label>
        Scan QR image
        <input type="file" accept="image/*" onChange={scanImage} disabled={disabled || Boolean(mode)} />
      </label>
    </div>
    {!cameraSupported && <p>Camera scanning requires HTTPS or localhost and a compatible browser. You can use a QR image or enter the code manually.</p>}
    {mode === 'camera' && <CameraView onRead={read} onFailure={fail} />}
    {mode === 'image' && <p role="status">Reading QR image…</p>}
  </section>;
}
