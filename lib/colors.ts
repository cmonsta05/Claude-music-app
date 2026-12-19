// Aurora palette for people and genres. Order matters: the first colors are the most distinct.
export const PALETTE = ["#3ee6c4", "#ff7ac8", "#8b7bff", "#ffc46b", "#5cc8ff", "#ff8f6b", "#b6f36b", "#e08bff"];

/** Stable color for any label (e.g. a genre), so it looks the same everywhere. */
export function colorFor(label: string): string {
  let h = 0;
  for (const c of label) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
