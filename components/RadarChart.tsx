// Six-sided (or n-sided) radar chart drawn as plain SVG. Works on server and client.

export interface RadarSeries {
  name: string;
  color: string;
  values: number[]; // 0..100, one per axis
}

export const PALETTE = ["#2ef2ff", "#ff3df2", "#a6ff4d", "#ffb02e", "#8a5cff", "#ff5c7a", "#4dffb8", "#5c8aff"];

export default function RadarChart({ axes, series, size = 340 }: { axes: string[]; series: RadarSeries[]; size?: number }) {
  if (axes.length < 3) {
    return <p className="muted">Still mapping your genres. This takes a minute the first time, so refresh shortly.</p>;
  }
  const pad = 70;
  const c = size / 2 + pad;
  const r = size / 2;
  const angle = (i: number) => (Math.PI * 2 * i) / axes.length - Math.PI / 2;
  const point = (i: number, v: number) => [c + Math.cos(angle(i)) * r * (v / 100), c + Math.sin(angle(i)) * r * (v / 100)];
  const ring = (v: number) => axes.map((_, i) => point(i, v).join(",")).join(" ");

  return (
    <svg viewBox={`0 0 ${c * 2} ${c * 2}`} className="radar" role="img" aria-label="Taste chart">
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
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
          className="radar-shape"
          filter="url(#glow)"
          points={s.values.map((v, i) => point(i, Math.max(v, 3)).join(",")).join(" ")}
          fill={s.color}
          fillOpacity={series.length > 1 ? 0.12 : 0.2}
          stroke={s.color}
          strokeWidth={2}
        />
      ))}
      {series.map((s) =>
        s.values.map((v, i) => {
          const [x, y] = point(i, Math.max(v, 3));
          return <circle key={`${s.name}-${i}`} cx={x} cy={y} r={3.5} fill={s.color} filter="url(#glow)" />;
        }),
      )}
    </svg>
  );
}
