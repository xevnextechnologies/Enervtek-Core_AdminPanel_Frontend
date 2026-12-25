"use client";

import { ChevronsLeft, ChevronsRight, LogOut, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { logout } from "@/app/(auth)/actions";
import { useDevices, useMonitoring } from "@/lib/api/queries";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { IdleGuard } from "./idle-guard";
import { NAV, type NavItem } from "./nav";
import { useCan, useMe } from "./session";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function usePendingDevices(enabled: boolean) {
  // Polls, so new gateways show up while an installer is on site.
  const { data } = useDevices({ status: "pending", limit: 1 }, { refetchInterval: 30_000, enabled });
  return enabled ? (data?.total ?? 0) : 0;
}

function useCriticalGateways(enabled: boolean) {
  // The same query as the Monitoring page (refreshed every minute), so it costs one request.
  const { data } = useMonitoring(enabled);
  return enabled ? (data?.devices.critical ?? 0) : 0;
}

function NavLink({
  item,
  mini,
  pending,
  critical,
  onNavigate,
}: {
  item: NavItem;
  mini: boolean;
  pending: number;
  critical: number;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href);
  const showBadge = item.pendingBadge && pending > 0;
  const showAlert = item.attentionBadge && critical > 0;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={mini ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13.5px] font-medium transition-colors",
        mini && "lg:justify-center lg:px-0",
        active ? "bg-sidebar-active text-white" : "text-sidebar-fg hover:bg-sidebar-hover hover:text-white",
      )}
    >
      {active && <span className="absolute top-2 bottom-2 -left-3 w-[3px] rounded-r bg-brand-soft" aria-hidden />}
      <item.icon className="size-4 shrink-0" />
      <span className={cn("flex-1 truncate", mini && "lg:hidden")}>{item.label}</span>
      {showBadge && (
        <span
          className={cn(
            "num grid min-w-5 place-items-center rounded-full bg-warn-bg px-1.5 text-[11px] font-semibold text-warn",
            mini && "lg:absolute lg:top-0.5 lg:right-1 lg:min-w-4 lg:px-1 lg:text-[10px]",
          )}
          aria-label={`${pending} waiting for approval`}
        >
          {pending}
        </span>
      )}
      {showAlert && (
        <span
          className={cn(
            "num grid min-w-5 place-items-center rounded-full bg-danger-bg px-1.5 text-[11px] font-semibold text-danger",
            mini && "lg:absolute lg:top-0.5 lg:right-1 lg:min-w-4 lg:px-1 lg:text-[10px]",
          )}
          aria-label={`${critical} gateways with a critical issue`}
        >
          {critical}
        </span>
      )}
    </Link>
  );
}

function Sidebar({ open, onClose, mini, onToggleMini }: { open: boolean; onClose: () => void; mini: boolean; onToggleMini: () => void }) {
  const { can, platformWide } = useCan();
  const pending = usePendingDevices(can(PERMISSIONS.devices));
  const critical = useCriticalGateways(can(PERMISSIONS.devices));
  const visible = (i: NavItem) =>
    !i.permission || (i.platformWide ? platformWide(i.permission) : can(i.permission));
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter(visible) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col bg-sidebar transition-[transform,width] duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          mini ? "lg:w-[68px]" : "lg:w-[232px]",
          open ? "translate-x-0 shadow-pop" : "-translate-x-full",
        )}
        aria-label="Main navigation"
      >
        <div className={cn("flex h-16 shrink-0 items-center gap-2.5 border-b border-white/8 px-5", mini && "lg:justify-center lg:px-0")}>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white">
            <Image src="/brand/enervtek-mark.png" alt="" width={24} height={24} priority />
          </span>
          <div className={cn("flex-1 leading-tight", mini && "lg:hidden")}>
            <div className="text-[15px] font-bold tracking-tight text-white">EnervTek</div>
            <div className="text-[11px] text-sidebar-muted">Core admin</div>
          </div>
          <button onClick={onClose} className="grid size-8 place-items-center rounded-lg text-sidebar-muted hover:text-white lg:hidden" aria-label="Close menu">
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 pt-5">
          {groups.map((g, i) => (
            <div key={g.title}>
              <div className={cn("mb-2 px-3 text-[10.5px] font-semibold tracking-[0.12em] text-sidebar-muted uppercase", mini && "lg:hidden")}>
                {g.title}
              </div>
              {mini && i > 0 && <div className="mx-2 -mt-3 mb-3 hidden h-px bg-white/8 lg:block" />}
              <div className="space-y-0.5">
                {g.items.map((item) => (
                  <NavLink key={item.href} item={item} mini={mini} pending={pending} critical={critical} onNavigate={onClose} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className={cn("hidden border-t border-white/8 p-3 lg:flex", mini ? "justify-center" : "justify-end")}>
          <button
            onClick={onToggleMini}
            className="grid size-8 place-items-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-white"
            aria-label={mini ? "Expand menu" : "Collapse menu"}
            title={mini ? "Expand menu" : "Collapse menu"}
          >
            {mini ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
          </button>
        </div>
      </aside>
    </>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const me = useMe();
  const roleLabel = me.roles.some((r) => r.role === "system_admin") ? "System admin" : "Admin";
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur sm:px-6">
      <button onClick={onMenu} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-fg lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
      </button>
      <div className="flex-1" />
      <div className="flex items-center gap-3">
        <div className="hidden text-right leading-tight sm:block">
          <div className="text-[13px] font-medium">{me.full_name}</div>
          <div className="text-[11.5px] text-muted">{me.email}</div>
        </div>
        <span className="grid size-9 place-items-center rounded-full bg-mint text-[13px] font-semibold text-brand-dark" title={`${me.full_name} · ${roleLabel}`}>
          {initials(me.full_name) || "?"}
        </span>
        <form action={logout}>
          <button
            type="submit"
            className="grid size-9 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-fg"
            aria-label="Log out"
            title="Log out"
          >
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </header>
  );
}

const MINI_KEY = "enervtek-admin:sidebar-mini";

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mini, setMini] = useState(false);

  useEffect(() => {
    // Restore the collapsed state after hydration (not stored in a cookie on purpose).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMini(localStorage.getItem(MINI_KEY) === "1");
  }, []);

  return (
    <div className="flex min-h-screen">
      <IdleGuard />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-panel focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Sidebar
        open={open}
        onClose={() => setOpen(false)}
        mini={mini}
        onToggleMini={() =>
          setMini((m) => {
            localStorage.setItem(MINI_KEY, m ? "0" : "1");
            return !m;
          })
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setOpen(true)} />
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
