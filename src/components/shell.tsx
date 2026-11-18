import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import * as Popover from "@radix-ui/react-popover";
import { BookOpen, Building2, ChartLine, ChevronRight, ClipboardPen, Database, Ellipsis, Gauge, House, KeyRound, LayoutGrid, List, LogOut, MessageCircle, PanelLeftClose, PanelLeftOpen, Settings, UserRound, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/logo-menu";
import { signOut } from "@/lib/auth/client";
import { Toaster } from "@/components/ui/sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setActiveSite, type AppContext, type AppSite } from "@/lib/session-api";
import { getChatUnreadCount, heartbeatChatPresence } from "@/lib/chat-api";
import { useBranding } from "@/lib/brand-hooks";
import { showToast } from "@/lib/toast";

type NavTo = "/" | "/input" | "/monitoring" | "/tren" | "/hm" | "/master" | "/chat" | "/panduan";
type NavLink = { to: NavTo; label: string; icon: LucideIcon; admin?: true };

const LINKS: NavLink[] = [
  { to: "/", label: "Hari ini", icon: House },
  { to: "/input", label: "Catat", icon: ClipboardPen, admin: true },
  { to: "/monitoring", label: "Daftar", icon: List },
  { to: "/tren", label: "Tren", icon: ChartLine },
  { to: "/hm", label: "HM", icon: Gauge },
  { to: "/master", label: "Master", icon: Database },
  { to: "/chat", label: "Chat", icon: MessageCircle },
  { to: "/panduan", label: "Panduan", icon: BookOpen },
];

/** Phone bottom bar: four primary destinations, the rest behind "Lainnya". */
const PHONE_PRIMARY_ADMIN = ["/", "/input", "/monitoring", "/hm"];
const PHONE_PRIMARY_VIEW = ["/", "/monitoring", "/tren", "/hm"];

const ROLE_LABEL: Record<AppSite["role"], string> = {
  superadmin: "Super admin",
  admin: "Admin site",
  viewer: "Lihat saja",
  viewer_all: "Lihat semua site",
};



function isActive(pathname: string, to: string) {
  return to === "/" ? pathname === "/" : pathname.startsWith(to);
}

type SignedIn = Extract<AppContext, { signedIn: true }>;

const COMPARE = "__semua__";

/** Active site, always visible. A picker when the account has more than one site (or may compare). */
export function SitePicker({ app, compact = false }: { app: SignedIn; compact?: boolean }) {
  const router = useRouter();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [busy, setBusy] = useState(false);
  const onCompare = pathname.startsWith("/semua-site");
  const current = onCompare ? COMPARE : (app.active?.kode ?? "");
  const many = app.sites.length > 1 || app.canCompare;
  const label = onCompare ? "Semua site" : (app.active?.nama ?? "Belum ada site");
  if (!many) {
    return (
      <span className="inline-flex min-h-9 w-auto min-w-0 max-w-[10.5rem] shrink-0 items-center gap-1.5 rounded-md bg-white/10 px-2.5 text-sm font-medium lg:max-w-[10rem]" title={label}>
        <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
    );
  }
  return (
    <Select
      value={current}
      disabled={busy}
      onValueChange={(next) => {
        if (next === COMPARE) {
          void router.navigate({ to: "/semua-site" });
          return;
        }
        setBusy(true);
        setActiveSite({ data: { site: next } })
          .then(async () => {
            await router.invalidate();
            if (onCompare) await router.navigate({ to: "/" });
            showToast(`Site aktif: ${app.sites.find((s) => s.kode === next)?.nama ?? next}`);
          })
          .catch(() => showToast("Site tidak bisa dibuka."))
          .finally(() => setBusy(false));
      }}
    >
      <SelectTrigger
        aria-label={`Site aktif: ${label}. Ganti site`}
        title={label}
        className={`h-11 min-h-11 w-auto min-w-0 shrink-0 border-white/30 bg-white/10 px-2.5 text-sm text-steel-ink hover:bg-white/15 [&_svg]:text-steel-ink ${compact ? "max-w-[10.5rem] md:max-w-[9.5rem] lg:max-w-[10rem]" : "max-w-[15rem]"}`}
      >
        <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden">
          <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">
            <SelectValue>{label}</SelectValue>
          </span>
        </span>
      </SelectTrigger>
      <SelectContent>
        {app.sites.map((site) => (
          <SelectItem key={site.kode} value={site.kode}>
            {site.nama}
            <span className="ml-2 text-xs text-muted">{ROLE_LABEL[site.role]}</span>
          </SelectItem>
        ))}
        {app.canCompare ? <SelectItem value={COMPARE}>Semua site (bandingkan, lihat saja)</SelectItem> : null}
      </SelectContent>
    </Select>
  );
}

function AccountMenu({ app }: { app: SignedIn }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  useEffect(() => setOpen(false), [pathname]);
  const item = "flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm hover:bg-soft";
  const role = app.user.globalRole === "superadmin" ? "Super admin" : app.user.globalRole === "viewer_all" ? "Lihat semua site" : app.active ? ROLE_LABEL[app.active.role] : "";
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-steel-ink/90 hover:bg-white/10" aria-label={`Akun ${app.user.email}`}>
        <UserRound className="h-5 w-5" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} collisionPadding={8} className="z-50 w-64 overflow-hidden rounded-xl border border-line bg-card text-ink">
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-sm font-semibold">{app.user.name}</p>
            <p className="truncate font-mono text-xs text-muted">{app.user.email}</p>
            {role ? <p className="mt-1 text-xs text-muted">{role}</p> : null}
          </div>
          {app.isSuperAdmin ? (
            <Link to="/pengaturan" className={item}>
              <Settings className="h-4 w-4 text-steel" aria-hidden="true" />
              Pengaturan
            </Link>
          ) : null}
          {app.canCompare ? (
            <Link to="/semua-site" className={item}>
              <LayoutGrid className="h-4 w-4 text-steel" aria-hidden="true" />
              Semua site
            </Link>
          ) : null}
          <Link to="/ganti-password" className={item}>
            <KeyRound className="h-4 w-4 text-steel" aria-hidden="true" />
            Ganti kata sandi
          </Link>
          <button
            type="button"
            className={`${item} border-t border-line`}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              signOut("/login").catch(() => setBusy(false));
            }}
          >
            <LogOut className="h-4 w-4 text-steel" aria-hidden="true" />
            {busy ? "Keluar…" : "Keluar"}
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function Shell({ children, app = null }: { children: ReactNode; app?: SignedIn | null }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const brand = useBranding();
  const canWrite = app?.active ? app.active.role === "admin" || app.active.role === "superadmin" : false;
  const siteCode = app?.active?.kode ?? "";
  const [chatUnread, setChatUnread] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (!siteCode) {
      setChatUnread(0);
      return;
    }
    const heartbeat = () => {
      if (document.visibilityState === "visible") {
        void heartbeatChatPresence({ data: { site: siteCode } }).catch(() => undefined);
      }
    };
    heartbeat();
    const timer = window.setInterval(heartbeat, 20000);
    document.addEventListener("visibilitychange", heartbeat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", heartbeat);
    };
  }, [siteCode]);

  useEffect(() => {
    if (!siteCode) return;
    let live = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void getChatUnreadCount({ data: { site: siteCode } })
        .then(({ count }) => { if (live) setChatUnread(count); })
        .catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [siteCode, pathname]);


  const visibleLinks = LINKS.filter((link) => canWrite || !link.admin);
  return (
    <div className="app-layout flex min-h-dvh flex-col">
      <header className="app-topbar sticky top-0 z-40 border-b border-white/10 bg-steel text-steel-ink">
        <div className="flex h-[4.25rem] items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-3" aria-label="Kembali ke dashboard">
            <BrandLogo logo={brand.logo} name={brand.name} size="sm" className="!rounded-xl !border-white/15" />
            <div className="hidden min-w-0 flex-col sm:flex">
              <span className="max-w-48 truncate text-sm font-bold tracking-tight">{brand.name}</span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-steel-ink/55">Maintenance intelligence</span>
            </div>
          </Link>
          <span className="mx-1 hidden h-7 w-px bg-white/15 sm:block" aria-hidden="true" />
          {app ? <SitePicker app={app} compact /> : null}
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-steel-ink/75 lg:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Workspace
            </span>
            {app ? <AccountMenu app={app} /> : null}
          </div>
        </div>
      </header>
      <div className="flex w-full flex-1">
        {app ? (
          <aside className={"app-sidebar sticky top-[4.25rem] hidden h-[calc(100dvh-4.25rem)] shrink-0 flex-col border-r border-line bg-card/90 py-4 transition-[width] duration-200 md:flex " + (sidebarCollapsed ? "w-[5.25rem]" : "w-[15.5rem]")} aria-label="Navigasi desktop">
            <div className={"mb-3 flex items-center px-3 " + (sidebarCollapsed ? "justify-center" : "justify-between")}>
              {!sidebarCollapsed ? <span className="px-3 text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Menu utama</span> : null}
              <button type="button" onClick={() => setSidebarCollapsed((prev) => !prev)} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition-colors hover:bg-soft hover:text-steel" aria-label={sidebarCollapsed ? "Buka sidebar" : "Tutup sidebar"} title={sidebarCollapsed ? "Buka sidebar" : "Tutup sidebar"}>
                {sidebarCollapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
              </button>
            </div>
            <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3" aria-label="Menu utama">
              {visibleLinks.map((link) => {
                const Icon = link.icon;
                const active = isActive(pathname, link.to);
                return (
                  <Link key={link.to} to={link.to} title={sidebarCollapsed ? link.label : undefined} aria-current={active ? "page" : undefined} className={"group relative flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors " + (active ? "bg-steel text-steel-ink shadow-sm" : "text-muted hover:bg-soft hover:text-ink") + (sidebarCollapsed ? " justify-center" : "")}>
                    <Icon className="h-[19px] w-[19px] shrink-0" strokeWidth={active ? 2.2 : 1.85} aria-hidden="true" />
                    {!sidebarCollapsed ? <span className="min-w-0 flex-1 truncate">{link.label}</span> : null}
                    {link.to === "/chat" && chatUnread > 0 ? <span aria-label={chatUnread + " pesan belum dibaca"} className={"rounded-full px-1.5 py-0.5 text-[10px] font-semibold " + (active ? "bg-white/20 text-white" : "bg-danger text-white")}>{chatUnread > 99 ? "99+" : chatUnread}</span> : null}
                  </Link>
                );
              })}
            </nav>
            <div className="mx-3 mt-4 border-t border-line pt-4">
              <div className={"flex items-center gap-3 rounded-xl bg-soft p-3 " + (sidebarCollapsed ? "justify-center" : "")} title={app.user.email}>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-steel text-sm font-bold text-steel-ink">{app.user.name?.charAt(0)?.toUpperCase() || "U"}</div>
                {!sidebarCollapsed ? <div className="min-w-0"><p className="truncate text-xs font-semibold text-ink">{app.user.name}</p><p className="truncate text-[11px] text-muted">{app.user.email}</p></div> : null}
              </div>
            </div>
          </aside>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="app-workspace mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {children}
          </main>
          {brand.footer ? <footer className="mx-auto w-full max-w-[1500px] px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] text-xs text-muted sm:px-6 md:pb-6 lg:px-8">{brand.footer}</footer> : <div className="pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0" />}
        </div>
      </div>
      <Toaster />
      {app?.active ? <PhoneNav pathname={pathname} isAdmin={canWrite} chatUnread={chatUnread} /> : null}
    </div>
  );
}


function PhoneNav({ pathname, isAdmin, chatUnread }: { pathname: string; isAdmin: boolean; chatUnread: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const visible = LINKS.filter((link) => isAdmin || !link.admin);
  const primaryKeys = isAdmin ? PHONE_PRIMARY_ADMIN : PHONE_PRIMARY_VIEW;
  const primary = visible.filter((link) => primaryKeys.includes(link.to));
  const rest = visible.filter((link) => !primaryKeys.includes(link.to));
  const restActive = rest.some((link) => isActive(pathname, link.to));
  const item = "flex min-h-[3.75rem] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold";
  return (
    <nav aria-label="Menu utama mobile" className="fixed inset-x-3 bottom-[calc(0.65rem+env(safe-area-inset-bottom))] z-40 rounded-[1.4rem] border border-line bg-card/95 p-1.5 shadow-[0_15px_55px_rgba(13,34,54,0.20)] backdrop-blur-xl sm:inset-x-6 md:hidden">
      <ul className="flex items-stretch gap-1">
        {primary.map((link) => {
          const active = isActive(pathname, link.to);
          const Icon = link.icon;
          return <li key={link.to} className="flex min-w-0 flex-1"><Link to={link.to} aria-current={active ? "page" : undefined} className={item + " " + (active ? "bg-steel text-steel-ink" : "text-muted hover:bg-soft")}>
            <span className="relative"><Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.8} aria-hidden="true" /></span>
            <span className="truncate">{link.label}</span>
          </Link></li>;
        })}
        <li className="flex min-w-0 flex-1">
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger className={item + " " + (restActive ? "bg-steel text-steel-ink" : "text-muted hover:bg-soft")} aria-label="Menu lainnya" aria-expanded={open}>
              <Ellipsis className="h-5 w-5" aria-hidden="true" />
              <span>Lainnya</span>
              {chatUnread > 0 && !primary.some((link) => link.to === "/chat") ? <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-danger" aria-label={chatUnread + " pesan baru"} /> : null}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content side="top" align="end" sideOffset={12} collisionPadding={12} className="z-50 w-60 overflow-hidden rounded-2xl border border-line bg-card p-2 text-ink shadow-xl">
                <p className="px-3 pb-2 pt-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Navigasi lainnya</p>
                {rest.map((link) => {
                  const Icon = link.icon;
                  const active = isActive(pathname, link.to);
                  return <Link key={link.to} to={link.to} aria-current={active ? "page" : undefined} className={"flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm " + (active ? "bg-soft font-semibold text-steel" : "hover:bg-soft")}>
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" /><span className="flex-1">{link.label}</span>
                    {link.to === "/chat" && chatUnread > 0 ? <span className="rounded-full bg-danger px-2 py-0.5 text-xs text-white">{chatUnread > 99 ? "99+" : chatUnread}</span> : null}
                    <ChevronRight className="h-4 w-4 text-muted/60" aria-hidden="true" />
                  </Link>;
                })}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </li>
      </ul>
    </nav>
  );
}
