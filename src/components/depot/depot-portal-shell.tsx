"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTrackedRouter } from "@/lib/ui/navigation";
import { signOut } from "next-auth/react";
import { Bell, ChevronDown, KeyRound, LogOut, Search } from "lucide-react";
import { AccessibilityMenu } from "@/components/a11y/accessibility-menu";
import { cn } from "@/lib/utils";
import "@/components/staff/staff-portal.css";
import "@/app/intelligence/retail/staff-portal-hero.css";
import "@/app/depot/depot-portal.css";

export type DepotPortalNavKey = "home" | "orders" | "messages" | "support";

function activeKey(pathname: string): DepotPortalNavKey {
  if (pathname.startsWith("/depot/orders")) return "orders";
  if (pathname.startsWith("/depot/messaging")) return "messages";
  if (pathname.startsWith("/depot/support")) return "support";
  return "home";
}

const NAV: { key: DepotPortalNavKey; href: string; label: string }[] = [
  { key: "home", href: "/depot/dashboard", label: "Home" },
  { key: "orders", href: "/depot/orders", label: "Orders" },
  { key: "messages", href: "/depot/messaging", label: "Messages" },
  { key: "support", href: "/depot/support", label: "Support" },
];

export function DepotPortalShell({
  user,
  depotName,
  notificationCount = 0,
  depots = [],
  activeDepotId = null,
  children,
}: {
  user: {
    firstName?: string | null;
    lastName?: string | null;
    name?: string | null;
    email?: string | null;
  };
  depotName: string;
  notificationCount?: number;
  depots?: { id: string; code: string; name: string }[];
  activeDepotId?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useTrackedRouter();
  const active = activeKey(pathname);
  const [userOpen, setUserOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const showSwitcher = depots.length > 1;

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (userRef.current && !userRef.current.contains(t)) setUserOpen(false);
      if (searchRef.current && !searchRef.current.contains(t)) setSearchOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.name?.trim() ||
    "Depot Manager";
  const initials = (() => {
    const fromParts = `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase();
    if (fromParts) return fromParts;
    const bits = displayName.split(/\s+/).filter(Boolean);
    if (bits.length >= 2) return `${bits[0][0]}${bits[1][0]}`.toUpperCase();
    return (bits[0]?.[0] ?? "D").toUpperCase();
  })();

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    setSearchOpen(false);
    router.push(q ? `/depot/orders?q=${encodeURIComponent(q)}` : "/depot/orders");
  }

  async function switchDepot(nextId: string) {
    if (!nextId || nextId === activeDepotId || switching) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/depot/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ depotId: nextId }),
      });
      if (!res.ok) return;
      setUserOpen(false);
      // Order detail pages 404 after a switch (order belongs to the previous depot).
      // Always land on the target depot home so the shell never refreshes a forbidden URL.
      router.replace("/depot/dashboard");
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="sp dp-shell">
      <header className="sp-header">
        <div className="sp-header__inner">
          <Link href="/depot/dashboard" className="dp-brand" aria-label="Depot & Operations home">
            <img src="/assets2/img/logo.png" alt="" className="dp-brand__logo" />
            <span className="dp-brand__rule" aria-hidden />
            <span className="dp-brand__text">
              <small>Trinity Retail Intelligence</small>
              <b>Depot &amp; Operations</b>
            </span>
          </Link>

          <nav className="sp-nav" aria-label="Depot Portal">
            {NAV.map((it) => (
              <Link key={it.key} href={it.href} className={cn("sp-nav__link", active === it.key && "is-active")}>
                {it.label}
              </Link>
            ))}
          </nav>

          <div className="sp-header__right">
            {showSwitcher ? (
              <label className="dp-depot-switch" title="Switch depot">
                <span className="visually-hidden">Active depot</span>
                <select
                  value={activeDepotId ?? ""}
                  disabled={switching}
                  onChange={(e) => void switchDepot(e.target.value)}
                  aria-label="Active depot"
                >
                  {depots.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div ref={searchRef} className="sp-search-wrap">
              <button
                type="button"
                className="sp-round"
                aria-label="Search orders"
                aria-expanded={searchOpen}
                onClick={() => setSearchOpen((v) => !v)}
              >
                <Search size={16} strokeWidth={2} aria-hidden />
              </button>
              {searchOpen ? (
                <form className="sp-search" onSubmit={onSearch} role="search">
                  <Search className="sp-search__ico" aria-hidden />
                  <input
                    autoFocus
                    className="sp-search__input"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Escape" && setSearchOpen(false)}
                    placeholder="Search orders, dealers, trucks..."
                    aria-label="Search orders"
                  />
                </form>
              ) : null}
            </div>

            <AccessibilityMenu variant="header" />

            <Link
              href="/depot/messaging"
              className="sp-bell"
              aria-label={notificationCount > 0 ? `${notificationCount} notifications` : "Notifications"}
            >
              <Bell size={16} strokeWidth={2} />
              {notificationCount > 0 ? (
                <span className="sp-bell__badge">{notificationCount > 99 ? "99+" : notificationCount}</span>
              ) : null}
            </Link>

            <div ref={userRef} className="sp-user-wrap">
              <button
                type="button"
                className="sp-user"
                aria-label="Account menu"
                aria-haspopup="menu"
                aria-expanded={userOpen}
                onClick={() => setUserOpen((v) => !v)}
              >
                <span className="sp-user__avatar">{initials}</span>
                <span className="sp-user__meta">
                  <span className="sp-user__name">{displayName}</span>
                  <span className="sp-user__role">{depotName}</span>
                </span>
                <ChevronDown size={16} strokeWidth={2} aria-hidden />
              </button>
              {userOpen ? (
                <div className="sp-user__menu" role="menu" aria-label="Account">
                  <div className="sp-user__who">
                    <strong>{displayName}</strong>
                    <span>{depotName}</span>
                    {user.email ? <span>{user.email}</span> : null}
                  </div>
                  <Link href="/depot/login" role="menuitem" onClick={() => setUserOpen(false)}>
                    <KeyRound size={15} aria-hidden />
                    Change password
                  </Link>
                  <button type="button" role="menuitem" onClick={() => signOut({ callbackUrl: "/access" })}>
                    <LogOut size={15} aria-hidden />
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>
      <main className="sp-main dp-content">{children}</main>
    </div>
  );
}
