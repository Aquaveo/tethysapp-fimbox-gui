// reactapp/src/components/Hydrograph.tsx — a small SVG flow chart. Click to
// pick the time to map (design plan §4.2, step 2); the peak is marked.
import type { FlowPoint } from '../lib/hydrograph';
import { peakOf } from '../lib/hydrograph';

interface Props {
  points: FlowPoint[];
  selected?: number;
  onPick?: (t: number) => void;
}

const W = 640;
const H = 190;
const PAD = { l: 48, r: 12, t: 12, b: 26 };

export default function Hydrograph({ points, selected, onPick }: Props) {
  if (points.length === 0) return null;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const qMax = Math.max(...points.map((p) => p.q)) * 1.1;
  const x = (t: number) => PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (q: number) => H - PAD.b - (q / qMax) * (H - PAD.t - PAD.b);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.q).toFixed(1)}`).join('');
  const area = `${path}L${x(t1)},${H - PAD.b}L${x(t0)},${H - PAD.b}Z`;
  const peak = peakOf(points);
  const days = Array.from({ length: 8 }, (_, i) => t0 + i * 86_400_000).filter((t) => t <= t1);
  const yTicks = [0, 0.5, 1].map((f) => Math.round(qMax * f * 0.9));

  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    if (!onPick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const t = t0 + ((px - PAD.l) / (W - PAD.l - PAD.r)) * (t1 - t0);
    const nearest = points.reduce((b, p) => (Math.abs(p.t - t) < Math.abs(b.t - t) ? p : b), points[0]);
    onPick(nearest.t);
  }

  return (
    <svg
      className="hydrograph"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Streamflow over seven days; click to choose the time to map"
      onClick={handleClick}
      style={{ cursor: onPick ? 'crosshair' : 'default' }}
    >
      {yTicks.map((q) => (
        <g key={q}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(q)} y2={y(q)} stroke="#e3eef1" />
          <text x={PAD.l - 6} y={y(q) + 4} textAnchor="end" className="hg-tick">{q}</text>
        </g>
      ))}
      {days.map((t) => (
        <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className="hg-tick">
          {new Date(t).toISOString().slice(5, 10)}
        </text>
      ))}
      <text x={10} y={PAD.t + 4} className="hg-tick">m³/s</text>
      <path d={area} fill="#25C2DF" opacity={0.15} />
      <path d={path} fill="none" stroke="#289CB2" strokeWidth={2} />
      <circle cx={x(peak.t)} cy={y(peak.q)} r={4} fill="#123458" />
      <text x={x(peak.t) + 7} y={y(peak.q) - 6} className="hg-label">Peak {peak.q} m³/s</text>
      {selected !== undefined && selected >= t0 && selected <= t1 && (
        <line x1={x(selected)} x2={x(selected)} y1={PAD.t} y2={H - PAD.b} stroke="#E8590C" strokeWidth={2} strokeDasharray="4 3" />
      )}
    </svg>
  );
}
