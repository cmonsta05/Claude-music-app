// Muted, Obsidian-style palette for people and genres. Order matters: the first colors are the most distinct.
export const PALETTE = ["#a78bfa", "#4fb6a8", "#e0a458", "#d9748f", "#6aa5e0", "#9cc36b", "#c98bd9", "#d6c46a"];

/** Stable color for any label (e.g. a genre), so it looks the same everywhere. */
export function colorFor(label: string): string {
  let h = 0;
  for (const c of label) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
