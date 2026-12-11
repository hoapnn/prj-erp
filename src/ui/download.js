// Saves text as a file (CSV exports). Inside a Claude artifact the host's downloads capability is used.
export async function downloadText(filename, text, mime = 'text/csv;charset=utf-8') {
  const data = mime.startsWith('text/csv') ? `﻿${text}` : text; // BOM: Excel reads Vietnamese letters right
  if (typeof window !== 'undefined' && typeof window.claude?.use === 'function') {
    try {
      const host = await window.claude.use('downloads');
      if (host && typeof host.save === 'function') {
        await host.save({ filename, data });
        return true;
      }
    } catch (e) {
      if (e?.code === 'declined') return false;
    }
  }
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename, rel: 'noopener' });
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
