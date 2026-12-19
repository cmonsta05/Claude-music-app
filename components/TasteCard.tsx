"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface Props {
  name: string;
  persona: { title: string; tagline: string };
  genres: { genre: string; score: number; share: number }[];
  artists: string[];
}

const W = 1080, H = 1350;

/** Draws the shareable Taste Card: listener type, the chart, top genres and artists. */
function draw(c: HTMLCanvasElement, { name, persona, genres, artists }: Props) {
  const ctx = c.getContext("2d")!;
  const font = getComputedStyle(document.body).fontFamily;
  ctx.fillStyle = "#1b1b1b";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let x = 12; x < W; x += 36) for (let y = 12; y < H; y += 36) ctx.fillRect(x, y, 2, 2);

  // Soft purple glow behind the chart
  const glow = ctx.createRadialGradient(W / 2, 780, 20, W / 2, 780, 520);
  glow.addColorStop(0, "rgba(139,108,239,0.22)");
  glow.addColorStop(1, "rgba(139,108,239,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 200, W, 1100);

  // Brand
  ctx.fillStyle = "#8b6cef";
  ctx.beginPath(); ctx.roundRect(80, 80, 44, 44, 10); ctx.fill();
  ctx.fillStyle = "#dcddde";
  ctx.font = `700 30px ${font}`;
  ctx.fillText("Taste Map", 140, 112);

  // Persona
  ctx.fillStyle = "#8f8f8f";
  ctx.font = `600 30px ${font}`;
  ctx.fillText(`${name.toUpperCase()}'S LISTENER TYPE`, 80, 220);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 76px ${font}`;
  const words = persona.title.split(" ");
  let line = "", y = 305;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > W - 160 && line) { ctx.fillText(line, 80, y); line = w; y += 86; }
    else line = test;
  }
  ctx.fillStyle = "#a78bfa";
  ctx.fillText(line, 80, y);
  ctx.fillStyle = "#b5b5b5";
  ctx.font = `400 34px ${font}`;
  ctx.fillText(persona.tagline, 80, y + 62);

  // Chart
  const cx = W / 2, cy = 820, R = 250, n = genres.length;
  if (n >= 3) {
    const pt = (i: number, v: number) => {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      return [cx + Math.cos(a) * R * (v / 100), cy + Math.sin(a) * R * (v / 100)] as const;
    };
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 2;
    for (const v of [33, 66, 100]) {
      ctx.beginPath();
      genres.forEach((_, i) => { const [x, yy] = pt(i, v); if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); });
      ctx.closePath(); ctx.stroke();
    }
    genres.forEach((_, i) => { const [x, yy] = pt(i, 100); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, yy); ctx.stroke(); });
    ctx.beginPath();
    genres.forEach((g, i) => { const [x, yy] = pt(i, Math.max(g.score, 6)); if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); });
    ctx.closePath();
    ctx.fillStyle = "rgba(139,108,239,0.28)"; ctx.fill();
    ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 4; ctx.stroke();
    genres.forEach((g, i) => {
      const [x, yy] = pt(i, Math.max(g.score, 6));
      ctx.fillStyle = "rgba(167,139,250,0.3)"; ctx.beginPath(); ctx.arc(x, yy, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, yy, 7, 0, Math.PI * 2); ctx.fill();
      const [lx, ly] = pt(i, 122);
      ctx.fillStyle = "#dcddde"; ctx.font = `600 28px ${font}`;
      ctx.textAlign = Math.abs(lx - cx) < 10 ? "center" : lx > cx ? "left" : "right";
      ctx.fillText(g.genre, lx, ly + 10);
      ctx.fillStyle = "#8f8f8f"; ctx.font = `400 24px ${font}`;
      ctx.fillText(`${Math.round(g.share * 100)}%`, lx, ly + 42);
      ctx.textAlign = "left";
    });
  }

  // Top artists
  ctx.fillStyle = "#8f8f8f";
  ctx.font = `600 26px ${font}`;
  ctx.fillText("ON REPEAT", 80, 1190);
  ctx.fillStyle = "#dcddde";
  ctx.font = `600 34px ${font}`;
  let ax = 80;
  for (const a of artists.slice(0, 3)) {
    const label = a.length > 18 ? a.slice(0, 17) + "…" : a;
    ctx.fillText(label, ax, 1240);
    ax += ctx.measureText(label).width + 48;
    if (ax > W - 200) break;
  }
  ctx.fillStyle = "#5c5c5c";
  ctx.font = `400 24px ${font}`;
  ctx.fillText("Map your taste at Taste Map", 80, 1300);
}

export default function TasteCard(props: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (open && ref.current) draw(ref.current, props); }, [open, props]);

  async function share() {
    const blob: Blob | null = await new Promise((r) => ref.current!.toBlob(r, "image/png"));
    if (!blob) return;
    const file = new File([blob], "taste-card.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "My Taste Card" }); return; } catch { /* fall back to download */ }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "taste-card.png";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <button className="ghost" onClick={() => setOpen(true)} disabled={props.genres.length < 3}>Taste Card</button>
      {open && createPortal(
        <div className="modal-back" onClick={() => setOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-head"><h2>Your Taste Card</h2><button className="ghost small-btn" onClick={() => setOpen(false)}>Close</button></div>
            <canvas ref={ref} width={W} height={H} />
            <div className="row" style={{ marginTop: 14 }}>
              <button onClick={share} style={{ flex: 1 }}>Share or download</button>
            </div>
            <p className="muted small" style={{ marginBottom: 0 }}>Post it to your story or drop it in the group chat.</p>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
