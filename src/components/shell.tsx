import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import * as Popover from "@radix-ui/react-popover";
import { BookOpen, Building2, ChartLine, ClipboardPen, Database, Ellipsis, Gauge, House, KeyRound, LayoutGrid, List, LogOut, MessageCircle, Settings, UserRound, type LucideIcon } from "lucide-react";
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

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-black/10 bg-steel text-steel-ink">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:gap-3">
          <BrandLogo logo={brand.logo} name={brand.name} size="sm" />
          <Link
            to="/"
            title={brand.name}
            className="hidden min-h-11 min-w-0 max-w-[9.5rem] flex-col justify-center sm:inline-flex md:hidden lg:inline-flex lg:max-w-[12rem] xl:max-w-[16rem]"
          >
            <span className="block w-full truncate text-sm font-semibold leading-tight lg:whitespace-normal lg:line-clamp-2">{brand.name}</span>
          </Link>
          {app ? (
            <div className="min-w-0 shrink-0">
              <SitePicker app={app} compact />
            </div>
          ) : null}
          <nav className="ml-auto hidden min-w-0 items-center gap-1 overflow-hidden md:flex" aria-label="Menu utama">
            {LINKS.filter((link) => canWrite || !link.admin).map((link) => {
              const active = isActive(pathname, link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2.5 text-sm font-medium ${
                    active ? "bg-steel-ink text-steel" : "text-steel-ink/85 hover:bg-white/10"
                  }`}
                >
                  {link.label}
                  {link.to === "/chat" && chatUnread > 0 ? <span className="ml-1 rounded-md bg-steel-ink px-1.5 py-0.5 text-xs text-steel" aria-label={`${chatUnread} pesan belum dibaca`}>{chatUnread > 99 ? "99+" : chatUnread}</span> : null}
                </Link>
              );
            })}
          </nav>
          {app ? (
            <div className="ml-auto shrink-0 md:ml-0">
              <AccountMenu app={app} />
            </div>
          ) : null}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-4 sm:py-6">{children}</main>
      {brand.footer ? (
        <footer className="mx-auto w-full max-w-6xl px-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] text-xs text-muted sm:px-4 md:pb-6">{brand.footer}</footer>
      ) : (
        <div className="pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0" />
      )}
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
  const item = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium";
  return (
    <nav
      aria-label="Menu utama"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-steel pb-[env(safe-area-inset-bottom)] text-steel-ink md:hidden"
    >
      <ul className="flex">
        {primary.map((link) => {
          const active = isActive(pathname, link.to);
          const Icon = link.icon;
          return (
            <li key={link.to} className="flex flex-1">
              <Link
                to={link.to}
                aria-current={active ? "page" : undefined}
                className={`${item} ${active ? "text-steel-ink" : "text-steel-ink/75"}`}
              >
                <span className={`inline-flex h-7 w-12 items-center justify-center rounded-md ${active ? "bg-steel-ink text-steel" : ""}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                {link.label}
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger className={`${item} ${restActive ? "text-steel-ink" : "text-steel-ink/75"}`} aria-label={`Lainnya: ${rest.map((link) => link.label).join(", ")}`}>
              <span className={`inline-flex h-7 w-12 items-center justify-center rounded-md ${restActive ? "bg-steel-ink text-steel" : ""}`}>
                <Ellipsis className="h-5 w-5" aria-hidden="true" />
              </span>
              Lainnya
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content side="top" align="end" sideOffset={6} collisionPadding={8} className="z-50 w-56 overflow-hidden rounded-xl border border-line bg-card text-ink">
                <ul>
                  {rest.map((link) => {
                    const Icon = link.icon;
                    const active = isActive(pathname, link.to);
                    return (
                      <li key={link.to} className="border-b border-line last:border-b-0">
                        <Link
                          to={link.to}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-12 items-center gap-3 px-4 text-sm ${active ? "bg-soft font-semibold" : "hover:bg-soft"}`}
                        >
                          <Icon className="h-4 w-4 text-steel" aria-hidden="true" />
                          {link.label}
                          {link.to === "/chat" && chatUnread > 0 ? <span className="ml-auto rounded-md bg-steel px-2 py-0.5 text-xs text-steel-ink" aria-label={`${chatUnread} pesan belum dibaca`}>{chatUnread > 99 ? "99+" : chatUnread}</span> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </li>
      </ul>
    </nav>
  );
}
