// Small line icons for the side menu.
const base = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24" };

export const icons = {
  live: (
    <svg {...base}><path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z" /><path d="M12 8l4 2.3v4.4L12 17l-4-2.3v-4.4z" /></svg>
  ),
  playlists: (
    <svg {...base}><path d="M4 6h11M4 11h11M4 16h7" /><circle cx="17.5" cy="16.5" r="2.5" /><path d="M20 16.5V6l-2 1" /></svg>
  ),
  build: (
    <svg {...base}><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><path d="m6 6 2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>
  ),
  groups: (
    <svg {...base}><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14c2.4 0 4.3 1.5 5 4" /></svg>
  ),
  play: (
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
  ),
  logout: (
    <svg {...base}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" /></svg>
  ),
};
