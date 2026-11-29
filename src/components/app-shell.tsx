"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { authApi, type User } from "@/lib/api";
import { cn } from "@/lib/format";
import { Icon, type IconName } from "@/components/icons";
import { LoadingState } from "@/components/ui";

const navigation: Array<{ href: string; label: string; icon: IconName; active: (path: string, companySearchContext: boolean) => boolean }> = [
  { href: "/dashboard", label: "Overview", icon: "grid", active: (path) => path === "/dashboard" },
  { href: "/jobs", label: "Discover jobs", icon: "search", active: (path, companySearchContext) => path.startsWith("/jobs") || path.startsWith("/searches") && !companySearchContext },
  { href: "/companies", label: "Company search", icon: "briefcase", active: (path, companySearchContext) => path.startsWith("/companies") || companySearchContext },
  { href: "/applications", label: "Applications", icon: "send", active: (path) => path.startsWith("/applications") },
  { href: "/form-answers", label: "Form answers", icon: "file", active: (path) => path.startsWith("/form-answers") },
  { href: "/profile", label: "Profile", icon: "user", active: (path) => path.startsWith("/profile") },
  { href: "/connections", label: "Connections", icon: "link", active: (path) => path.startsWith("/connections") },
  { href: "/settings", label: "Settings", icon: "settings", active: (path) => path.startsWith("/settings") },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  const loadUser = useCallback(async () => {
    try {
      setUser(await authApi.me());
    } catch {
      router.replace("/login");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { loadUser(); }, [loadUser]);
  useEffect(() => { setMenuOpen(false); }, [pathname]);

  async function logout() {
    try { await authApi.logout(); } finally { router.replace("/login"); }
  }

  if (loading) return <div className="fullscreen-state"><LoadingState label="Opening your workspace" /></div>;
  if (!user) return null;

  const initials = (user.name ?? user.display_name ?? user.email)
    .split(/\s|@/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  const companySearchContext = pathname.startsWith("/searches") && searchParams.get("from") === "companies";

  return (
    <div className="app-frame">
      <aside className={cn("sidebar", menuOpen && "sidebar-open")}>
        <Link href="/dashboard" className="brand">
          <span className="brand-mark"><i/><i/><i/></span>
          <span><strong>ApplyPilot</strong><small>Local workspace</small></span>
        </Link>
        <nav className="side-nav" aria-label="Primary navigation">
          <p className="nav-label">Workspace</p>
          {navigation.map((item) => (
            <Link key={item.href} href={item.href} className={cn("nav-item", item.active(pathname, companySearchContext) && "nav-item-active")}>
              <Icon name={item.icon}/><span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="local-chip"><span className="health-dot"/><div><strong>Private & local</strong><small>Data stays on this Mac</small></div></div>
          <div className="account-row">
            <span className="avatar">{initials}</span>
            <div className="account-copy"><strong>{user.name ?? user.display_name ?? "Owner"}</strong><small>{user.email}</small></div>
            <button className="icon-button subtle" onClick={logout} aria-label="Log out"><Icon name="logout"/></button>
          </div>
        </div>
      </aside>
      {menuOpen && <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <div className="app-main">
        <header className="mobile-header">
          <button className="icon-button" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Icon name="menu"/></button>
          <Link href="/dashboard" className="mobile-brand"><span className="brand-mark small"><i/><i/><i/></span>ApplyPilot</Link>
          <span className="avatar small-avatar">{initials}</span>
        </header>
        {children}
      </div>
    </div>
  );
}
