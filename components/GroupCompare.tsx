"use client";

import { useState } from "react";
import TasteChart3D from "./TasteChart3D";
import { PALETTE } from "@/lib/colors";

export interface MemberChart {
  id: string;
  name: string;
  profile: Record<string, number>; // genre -> 0..100 relative to that member's top genre
}

/** Overlays members' charts. Corners are the six genres strongest across whoever is shown. */
export default function GroupCompare({ members }: { members: MemberChart[] }) {
  const [shown, setShown] = useState(() => new Set(members.map((m) => m.id)));
  const visible = members.filter((m) => shown.has(m.id));

  const totals = new Map<string, number>();
  for (const m of visible) for (const [g, v] of Object.entries(m.profile)) totals.set(g, (totals.get(g) ?? 0) + v);
  const axes = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([g]) => g);

  const toggle = (id: string) =>
    setShown((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <>
      <TasteChart3D
        height={420}
        axes={axes}
        series={visible.map((m) => ({
          name: m.name,
          color: PALETTE[members.indexOf(m) % PALETTE.length],
          values: axes.map((g) => m.profile[g] ?? 0),
        }))}
      />
      <div className="legend">
        {members.map((m, i) => (
          <button key={m.id} className={`chip ${shown.has(m.id) ? "" : "off"}`} onClick={() => toggle(m.id)}>
            <span className="dot" style={{ background: PALETTE[i % PALETTE.length] }} />
            {m.name}
          </button>
        ))}
      </div>
    </>
  );
}
