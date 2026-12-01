import React, { useState } from 'react';

export default function EventImage({ src, title, className = '' }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <div className={`ev-placeholder ${className}`} role="img" aria-label="No image available">◈</div>;
  return <img className={className} src={src} alt={`Poster for ${title}`} onError={() => setFailed(true)} />;
}
