// Six-sided (or n-sided) radar chart drawn as plain SVG. Works on server and client.

export interface RadarSeries {
  name: string;
  color: string;
  values: number[]; // 0..100, one per axis
}

export const PALETTE = ["#1ed760", "#ff6b9a", "#5aa9ff", "#ffb84d", "#b07cff", "#4de1d2", "#ff7a59", "#c4e55a"];

export default function RadarChart({ axes, series, size = 340 }: { axes: string[]; series: RadarSeries[]; size?: number }) {
  if (axes.length < 3) {
    return <p className="muted">Not enough listening data yet. Play some music, then hit refresh.</p>;
  }
  const pad = 70;
  const c = size / 2 + pad;
  const r = size / 2;
  const angle = (i: number) => (Math.PI * 2 * i) / axes.length - Math.PI / 2;
  const point = (i: number, v: number) => [c + Math.cos(angle(i)) * r * (v / 100), c + Math.sin(angle(i)) * r * (v / 100)];
  const ring = (v: number) => axes.map((_, i) => point(i, v).join(",")).join(" ");

  return (
    <svg viewBox={`0 0 ${c * 2} ${c * 2}`} className="radar" role="img" aria-label="Taste chart">
      {[25, 50, 75, 100].map((v) => (
        <polygon key={v} points={ring(v)} className="radar-ring" />
      ))}
      {axes.map((a, i) => {
        const [x, y] = point(i, 100);
        const [lx, ly] = point(i, 118);
        const anchor = Math.abs(lx - c) < 8 ? "middle" : lx > c ? "start" : "end";
        return (
          <g key={a}>
            <line x1={c} y1={c} x2={x} y2={y} className="radar-ring" />
            <text x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" className="radar-label">
              {a}
            </text>
          </g>
        );
      })}
      {series.map((s) => (
        <polygon
          key={s.name}
          points={s.values.map((v, i) => point(i, Math.max(v, 3)).join(",")).join(" ")}
          fill={s.color}
          fillOpacity={series.length > 1 ? 0.18 : 0.3}
          stroke={s.color}
          strokeWidth={2.5}
        />
      ))}
    </svg>
  );
}
