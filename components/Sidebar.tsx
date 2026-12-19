"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "./Icons";
import Avatar from "./Avatar";

const links = [
  { href: "/dashboard", label: "Live", icon: icons.live },
  { href: "/playlists", label: "Playlists", icon: icons.playlists },
  { href: "/build", label: "Build", icon: icons.build },
  { href: "/groups", label: "Friends", icon: icons.groups },
];

export default function Sidebar({ name, imageUrl }: { name: string; imageUrl: string | null }) {
  const path = usePathname();
  return (
    <nav className="sidebar">
      <Link href="/dashboard" className="brand">
        <span className="brand-mark" /> Taste Map
      </Link>
      {links.map((l) => (
        <Link key={l.href} href={l.href} className={`nav-link ${path.startsWith(l.href) || (l.href === "/groups" && path.startsWith("/bridge")) ? "active" : ""}`}>
          {l.icon}
          {l.label}
        </Link>
      ))}
      <div className="sidebar-foot">
        <Avatar name={name} src={imageUrl} size={34} />
        <Link href="/settings" className="who" style={{ color: "inherit" }}>
          <b>{name}</b>
          <span className="muted">Settings</span>
        </Link>
        <form action="/api/auth/logout" method="post">
          <button className="ghost icon" type="submit" title="Sign out" aria-label="Sign out">
            <span style={{ width: 18, height: 18, display: "block" }}>{icons.logout}</span>
          </button>
        </form>
      </div>
    </nav>
  );
}
