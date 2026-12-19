import Link from "next/link";
import RadarChart, { PALETTE } from "@/components/RadarChart";
import AutoRefresh from "@/components/AutoRefresh";
import { currentUser, requireUser } from "@/lib/session";
import { getProfile, groupsFor, syncListening } from "@/lib/data";
import { topGenres } from "@/lib/taste";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const user = await requireUser("/dashboard");
  // Refreshes from the music service at most every 15 minutes, and never while paused.
  const syncOk = await syncListening(user.id).then(() => true, (e) => (console.error("Sync failed", e), false));
  const fresh = (await currentUser()) ?? user;
  // Only keep auto-refreshing while lookups are actually making progress.
  const pending = syncOk && Boolean(fresh.genres_pending) && !fresh.tracking_paused;
  const top = topGenres(getProfile(user.id));
  const groups = groupsFor(user.id);
  const paused = Boolean(user.tracking_paused);

  return (
    <>
      <h1>Hey <span className="gradient-text">{user.display_name}</span></h1>
      <div className="grid">
        <section className="panel">
          <h2>Your taste chart</h2>
          <RadarChart axes={top.map((t) => t.genre)} series={[{ name: "You", color: PALETTE[0], values: top.map((t) => t.score) }]} />
          <div className="row" style={{ marginTop: 16 }}>
            <form action="/api/me/sync" method="post">
              <button type="submit" disabled={paused}>Refresh now</button>
            </form>
            <form action="/api/me/pause" method="post">
              <input type="hidden" name="paused" value={paused ? "0" : "1"} />
              <button className="ghost" type="submit">{paused ? "Resume tracking" : "Pause tracking"}</button>
            </form>
          </div>
          {pending && (
            <p className="small status">
              <span className="pulse" /> Mapping more of your artists. The chart fills in on its own.
              <AutoRefresh afterMs={4000} />
            </p>
          )}
          <p className="muted small status">
            <span className={`pulse ${paused ? "paused" : ""}`} />
            {paused
              ? "Tracking is paused. Your chart stays as it is until you resume."
              : `Updates as you listen. Last updated ${fresh.last_synced_at ? new Date(fresh.last_synced_at).toLocaleString() : "never"}.`}
          </p>
        </section>

        <section className="panel">
          <h2>Your groups</h2>
          {groups.length ? (
            <ul className="tracks">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link href={`/groups/${g.id}`}>{g.name}</Link>
                  <span className="meta">{g.members} {g.members === 1 ? "member" : "members"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No groups yet. Make one and send the invite link to your group chat.</p>
          )}
          <form action="/api/groups" method="post" className="row" style={{ marginTop: 16 }}>
            <input type="text" name="name" placeholder="Group name" maxLength={60} required />
            <button type="submit">Create group</button>
          </form>
        </section>
      </div>
    </>
  );
}
