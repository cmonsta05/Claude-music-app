import { requireUser } from "@/lib/session";
import { providerNames } from "@/lib/data";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const user = await requireUser("/settings");
  const { saved } = await searchParams;
  const provider = (db().prepare("SELECT provider FROM accounts WHERE user_id = ? LIMIT 1").get(user.id) as { provider: string } | undefined)?.provider ?? "";
  const phone = user.phone ? `(${user.phone.slice(0, 3)}) ${user.phone.slice(3, 6)}-${user.phone.slice(6)}` : "";
  return (
    <div className="page" style={{ maxWidth: 620 }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Settings</div>
          <h1 style={{ marginTop: 8 }}>Your account</h1>
        </div>
      </div>
      <section className="panel reveal">
        <div className="panel-head"><h2>Music service</h2></div>
        <p style={{ margin: 0 }}>Connected to <b>{providerNames[provider] ?? provider}</b> as {user.display_name}.</p>
      </section>
      <section className="panel reveal" style={{ marginTop: 20, "--i": 1 } as React.CSSProperties}>
        <div className="panel-head"><h2>Let friends find you</h2></div>
        <p className="muted small" style={{ marginTop: -6 }}>
          Add your phone number so friends can find you by typing it in. Only someone who types your exact number will see you,
          and the number itself is never shown to anyone.
        </p>
        <form action="/api/me/settings" method="post" className="row">
          <input type="text" name="phone" inputMode="tel" placeholder="Phone number" defaultValue={phone} style={{ flex: 1 }} />
          <button type="submit">Save</button>
        </form>
        {saved && <p className="small" style={{ color: "#7fd6a2" }}>Saved.</p>}
      </section>
    </div>
  );
}
