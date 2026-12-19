/* eslint-disable @next/next/no-img-element */
import TasteChart3D from "@/components/TasteChart3D";
import AutoRefresh from "@/components/AutoRefresh";
import Avatar from "@/components/Avatar";
import CountUp from "@/components/CountUp";
import { currentUser, requireUser } from "@/lib/session";
import { getProfile, listeningStats, recentPlays, startGenreLookups, syncListening, topArtists, weeklyChange } from "@/lib/data";
import TasteCard from "@/components/TasteCard";
import { personaFor } from "@/lib/persona";
import { topGenres } from "@/lib/taste";
import { PALETTE } from "@/lib/colors";
import { timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Live() {
  const user = await requireUser("/dashboard");
  // Refreshes from the music service at most every 15 minutes, and never while paused.
  await syncListening(user.id).catch((e) => console.error("Sync failed", e));
  const me = (await currentUser()) ?? user;
  const paused = Boolean(me.tracking_paused);
  // Keep refreshing the page while genres are being looked up in the background.
  const pending = Boolean(me.genres_pending) && !paused && startGenreLookups(user.id);

  const profile = getProfile(user.id);
  const total = Object.values(profile).reduce((a, b) => a + b, 0) || 1;
  const top = topGenres(profile);
  const artists = topArtists(user.id, 12);
  const recent = recentPlays(user.id, 10);
  const stats = listeningStats(user.id);
  const persona = personaFor(profile);
  const week = weeklyChange(user.id);
  const sinceLabel = week ? new Date(`${week.since}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;
  const movers = week ? Object.entries(week.change).filter(([, d]) => Math.abs(d) >= 2).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2) : [];
  const backdrop = artists.find((a) => a.imageUrl)?.imageUrl;
  const constellation = topArtists(user.id, 36).map((a) => ({ name: a.name, genres: a.genres, weight: a.weight }));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Live taste profile</div>
          <h1 style={{ marginTop: 8 }}>Hey <span className="gradient-text">{me.display_name}</span></h1>
          {top.length >= 3 && (
            <p className="muted" style={{ margin: "6px 0 0" }}>
              You&apos;re <b style={{ color: "var(--text)" }}>{persona.title}</b>. {persona.tagline}
            </p>
          )}
        </div>
        <div className="row">
          <span className={`pill ${paused ? "paused" : ""}`}>
            <span className="pulse" /> {paused ? "Tracking paused" : "Tracking live"}
          </span>
          <TasteCard
            name={me.display_name}
            persona={persona}
            genres={top.map((g) => ({ ...g, share: (profile[g.genre] ?? 0) / total }))}
            artists={artists.map((a) => a.name)}
          />
          <form action="/api/me/sync" method="post">
            <button className="ghost" type="submit" disabled={paused}>Refresh</button>
          </form>
          <form action="/api/me/pause" method="post">
            <input type="hidden" name="paused" value={paused ? "0" : "1"} />
            <button type="submit">{paused ? "Resume tracking" : "Pause tracking"}</button>
          </form>
        </div>
      </div>

      <div className="stats">
        {[["Songs mapped", stats.songs], ["Artists", stats.artists], ["Genres", stats.genres], ["Playlists made", stats.playlists]].map(([label, n], i) => (
          <div className="stat reveal" key={label} style={{ "--i": i } as React.CSSProperties}>
            <div className="num"><CountUp value={n as number} /></div>
            <div className="label">{label}</div>
          </div>
        ))}
      </div>

      <div className="live-grid">
        <section className="panel chart-stage reveal" style={{ "--i": 2 } as React.CSSProperties}>
          {backdrop && <div className="chart-backdrop" style={{ backgroundImage: `url(${backdrop})` }} />}
          <div className="panel-head">
            <h2>Your taste in 3D</h2>
            <span className="muted small">
              {me.last_synced_at ? `Updated ${timeAgo(me.last_synced_at)}` : "Not synced yet"}
            </span>
          </div>
          <TasteChart3D
            axes={top.map((t) => t.genre)}
            series={[{ name: "You", color: PALETTE[0], values: top.map((t) => t.score) }]}
            live={!paused}
            artists={constellation}
          />
          {pending && (
            <p className="small muted row" style={{ justifyContent: "center" }}>
              <span className="pill"><span className="pulse" /> Mapping genres: {stats.artistsMapped} of {stats.artists} artists done</span>
              <AutoRefresh afterMs={4000} />
            </p>
          )}
        </section>

        <section className="panel reveal" style={{ "--i": 3 } as React.CSSProperties}>
          <div className="panel-head"><h2>Genre breakdown</h2></div>
          {top.length ? (
            <div className="bars">
              {top.map((g, i) => (
                <div key={g.genre}>
                  <div className="bar-top">
                    <span>{g.genre}</span>
                    <span>
                      {Math.round(((profile[g.genre] ?? 0) / total) * 100)}%
                      {week && Math.abs(week.change[g.genre] ?? 0) >= 1 && (
                        <span className={`delta ${(week.change[g.genre] ?? 0) > 0 ? "up" : "down"}`}>
                          {(week.change[g.genre] ?? 0) > 0 ? "▲" : "▼"} {Math.abs(week.change[g.genre] ?? 0)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="bar">
                    <i style={{ width: `${g.score}%`, background: PALETTE[i % PALETTE.length], "--i": i } as React.CSSProperties} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Your genres show up here once your listening is mapped.</p>
          )}
          <div className="recap">
            <div className="eyebrow">Weekly recap</div>
            {week ? (
              <p className="small" style={{ margin: "6px 0 0" }}>
                {movers.length
                  ? <>Since {sinceLabel}: {movers.map(([g, d], i) => <span key={g}>{i ? " and " : ""}<b>{g}</b> {d > 0 ? "up" : "down"} {Math.abs(d)} points</span>)}.</>
                  : <>Since {sinceLabel}, your taste has held steady.</>}
              </p>
            ) : (
              <p className="muted small" style={{ margin: "6px 0 0" }}>Your first recap shows up next week, once there&apos;s a week to compare.</p>
            )}
          </div>
          <p className="muted small" style={{ marginTop: 14, marginBottom: 0 }}>
            {paused ? "Paused: your chart stays as it is until you resume." : "Updates as you listen, every 15 minutes while the app is open."}
          </p>
        </section>
      </div>

      <div className="grid-2" style={{ marginTop: 20 }}>
        <section className="panel reveal" style={{ "--i": 4 } as React.CSSProperties}>
          <div className="panel-head"><h2>Top artists right now</h2></div>
          {artists.length ? (
            <div className="artists">
              {artists.map((a, i) => (
                <div className="artist" key={a.name}>
                  <div className="artist-wrap">
                    <span className="rank">{i + 1}</span>
                    <Avatar name={a.name} src={a.imageUrl} />
                  </div>
                  <b>{a.name}</b>
                  <small>{a.genres[0] ?? "\u00a0"}</small>
                </div>
              ))}
            </div>
          ) : <p className="muted">No artists yet.</p>}
        </section>

        <section className="panel reveal" style={{ "--i": 5 } as React.CSSProperties}>
          <div className="panel-head"><h2>Recently played</h2></div>
          {recent.length ? (
            <ul className="tracks">
              {recent.map((r) => (
                <li key={r.playedAt}>
                  <div className="thumb">{r.imageUrl && <img src={r.imageUrl} alt="" loading="lazy" />}</div>
                  <div className="track-main"><b>{r.title}</b><span>{r.artist}</span></div>
                  <span className="meta">{timeAgo(r.playedAt)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Nothing played recently.</p>}
        </section>
      </div>
    </div>
  );
}
