// A QR-looking picture of a payment payload (VietQR content). The demo has no QR encoder, so the pattern is drawn
// from a hash of the text: it shows where the bank QR goes, it is not meant to be scanned.
import { useMemo } from 'react';

export default function QrCode({ text, size = 148, label }) {
  const cells = useMemo(() => {
    const n = 25;
    let h = 2166136261;
    const rnd = () => {
      h ^= h << 13;
      h ^= h >>> 17;
      h ^= h << 5;
      return (h >>> 0) / 4294967296;
    };
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
    const finder = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
    const out = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!finder(x, y) && rnd() > 0.52) out.push([x, y]);
    return { n, out };
  }, [text]);
  const { n, out } = cells;
  const box = (x, y) => (
    <g key={`f${x}${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="#111" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#fff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="#111" />
    </g>
  );
  return (
    <svg role="img" aria-label={label || 'Payment QR code'} width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`} className="rounded-xl bg-white" shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" />
      {out.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#111" />
      ))}
      {box(0, 0)}
      {box(n - 7, 0)}
      {box(0, n - 7)}
    </svg>
  );
}
