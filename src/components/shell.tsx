import { InsideShell } from "@/lib/inside-shell";
import { IdleSession } from "@/components/idle-session";
import { NavigationProgress } from "@/components/app-loading";
import { useEffect, useMemo, useState, useRef, type ReactNode, type RefObject } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Badge, RoleBadge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ClipboardCheck, ClipboardList, BookOpen, Building2, ChartLine, ChevronRight, ClipboardPen, Database, Gauge, House, KeyRound, LayoutGrid, List, LogOut, MessageCircle, Bell, Search, Settings, UserRound, PackageSearch, X, Wrench, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/logo-menu";
import { AppVersion } from "@/components/app-version";
import { ProfileEditor, UserAvatar } from "@/components/profile-editor";
import { signOut } from "@/lib/auth/client";
import { Toaster } from "@/components/ui/toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setActiveSite, type AppContext } from "@/lib/session-api";
import { getChatUnreadCount, heartbeatChatPresence } from "@/lib/chat-api";
import { useBranding } from "@/lib/brand-hooks";
import { showErrorToast, showSiteSwitchToast } from "@/lib/toast";
import type { Snapshot } from "@/lib/api";
import { operationalNotices, type OperationalNotice } from "@/lib/ui-notifications";
import { STATUS_ICON } from "@/lib/status-style";
import { formatDate } from "@/lib/format";

type NavTo = "/" | "/input" | "/monitoring" | "/tren" | "/hm" | "/master" | "/karyawan" | "/chat" | "/panduan" | "/backlog" | "/kebutuhan-part";
type NavLink = { to: NavTo; label: string; icon: LucideIcon; admin?: true };

const LINKS: NavLink[] = [
  { to: "/", label: "Hari ini", icon: House },
  { to: "/input", label: "Catat", icon: ClipboardPen, admin: true },
  { to: "/monitoring", label: "Daftar", icon: List },
  { to: "/backlog", label: "Backlog", icon: ClipboardList },
  { to: "/kebutuhan-part", label: "Kebutuhan Part", icon: PackageSearch },
  { to: "/tren", label: "Tren", icon: ChartLine },
  { to: "/hm", label: "HM", icon: Gauge },
  { to: "/master", label: "Master", icon: Database },
  { to: "/karyawan", label: "Karyawan", icon: UserRound },
  { to: "/chat", label: "Chat", icon: MessageCircle },
  { to: "/panduan", label: "Panduan", icon: BookOpen },
];

/** Mobile bottom bar per DESIGN.md; everything else (incl. Chat) lives under Lainnya. */
const PHONE_ADMIN: NavTo[] = ["/", "/input", "/monitoring", "/hm"];
const PHONE_VIEW: NavTo[] = ["/", "/monitoring", "/tren", "/hm"];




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
      <span className="inline-flex min-h-[44px] w-auto min-w-0 max-w-[14rem] shrink-0 items-center gap-1.5 rounded-lg border border-current/15 bg-white/10 px-3 text-sm font-medium md:max-w-[16rem] md:gap-2 lg:min-h-[40px] lg:border-line lg:bg-soft/60 lg:max-w-[20rem]" title={label}>
        <Building2 className="h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4" aria-hidden="true" />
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
        if (next == null) return;
        setBusy(true);
        setActiveSite({ data: { site: next } })
          .then(async () => {
            await router.invalidate();
            if (onCompare) await router.navigate({ to: "/" });
            showSiteSwitchToast(app.sites.find((s) => s.kode === next)?.nama ?? next);
          })
          .catch(() => showErrorToast("Site tidak bisa dibuka."))
          .finally(() => setBusy(false));
      }}
    >
      <SelectTrigger
        aria-label={`Site aktif: ${label}. Ganti site`}
        title={label}
        className={`h-[44px] min-h-[44px] w-auto min-w-0 shrink-0 rounded-lg border-white/30 bg-white/10 px-3 text-sm text-steel-ink hover:bg-white/15 lg:h-[40px] lg:min-h-[40px] lg:border-field lg:bg-card lg:text-ink lg:hover:bg-soft [&_svg]:text-steel-ink lg:[&_svg]:text-muted ${compact ? "max-w-[15rem] md:max-w-[17rem] lg:max-w-[20rem]" : "max-w-[20rem]"}`}
      >
        <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden">
          <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">
            <SelectValue>{label}</SelectValue>
          </span>
        </span>
      </SelectTrigger>
      <SelectContent className="min-w-[min(16rem,calc(100vw-1rem))]">
        {app.sites.map((site) => (
          <SelectItem key={site.kode} value={site.kode}>
            <span className="flex min-w-0 flex-col items-start gap-0.5 py-0.5">
              <span className="min-w-0 break-words leading-snug">{site.nama}</span>
              <RoleBadge role={site.role} size="sm" />
            </span>
          </SelectItem>
        ))}
        {app.canCompare ? <SelectItem value={COMPARE}>Semua site (bandingkan)</SelectItem> : null}
      </SelectContent>
    </Select>
  );
}

function AccountMenu({ app, rail = false }: { app: SignedIn; rail?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileMode, setProfileMode] = useState<"profile" | "password">("profile");
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  useEffect(() => setOpen(false), [pathname]);
  const item = "flex min-h-[48px] w-full min-w-0 items-center gap-2.5 rounded-xl border border-line bg-card px-3 py-2 text-left text-sm hover:bg-soft";
  const tile = "flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-lg bg-soft text-steel";
  const role = app.user.globalRole === "superadmin" ? "superadmin" : app.user.globalRole === "viewer_all" ? "viewer_all" : app.active?.role ?? "";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={rail ? "flex h-[44px] w-[44px] items-center justify-center rounded-lg text-white/85 hover:bg-white/15" : "inline-flex h-[44px] min-h-[44px] w-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-steel-ink/90 hover:bg-white/10 lg:h-[40px] lg:min-h-[40px] lg:w-[40px] lg:min-w-[40px] lg:text-ink lg:hover:bg-soft"} aria-label={`Buka menu profil ${app.user.email}`}>
        <UserAvatar name={app.user.username ?? app.user.name} image={app.user.image} size="sm" />
      </PopoverTrigger>
      
        <PopoverContent align="end" sideOffset={6} collisionPadding={8} className="z-50 w-[min(17rem,calc(100vw-1rem))] overflow-hidden rounded-xl border border-line bg-card p-2 text-ink shadow-lg">
          <div className="mb-2 rounded-xl border border-line bg-soft/40 px-3 py-2.5">
            <p className="break-words text-sm font-semibold" title={app.user.name}>{app.user.name}</p>
            {app.user.username ? <p className="break-all text-xs font-semibold text-steel">@{app.user.username}</p> : null}
            <p className="break-all font-mono text-xs text-muted">{app.user.email}</p>
            {role ? <p className="mt-1.5"><RoleBadge role={role} /></p> : null}
          </div>
          <div className="space-y-1">
          {app.isSuperAdmin ? (
            <Link to="/pengaturan" className={item}>
              <span className={tile}><Settings className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 break-words">Pengaturan</span><ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
            </Link>
          ) : null}
          {app.canCompare ? (
            <Link to="/semua-site" className={item}>
              <span className={tile}><LayoutGrid className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 break-words">Semua site</span><ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
            </Link>
          ) : null}
          <button type="button" className={item} onClick={() => { setOpen(false); setProfileMode("profile"); setProfileOpen(true); }}>
            <span className={tile}><UserRound className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 break-words">Ubah profil</span><ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
          </button>
          <button type="button" className={item} onClick={() => { setOpen(false); setProfileMode("password"); setProfileOpen(true); }}>
            <span className={tile}><KeyRound className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 break-words">Ganti kata sandi</span><ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={item}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              signOut("/login").catch(() => setBusy(false));
            }}
          >
            <span className={tile}><LogOut className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 break-words">{busy ? "Keluar…" : "Keluar"}</span>
          </button>
          </div>
        </PopoverContent>
      
      <ProfileEditor open={profileOpen} initialMode={profileMode} onClose={() => setProfileOpen(false)} />
    </Popover>
  );
}


/** Tone per notice: lewat jadwal and segera use the status ladder (with the same icons as the badges); data checks use amber/neutral. */
const NOTICE_STYLE: Record<OperationalNotice["id"], { icon: LucideIcon; className: string }> = {
  overdue: { icon: STATUS_ICON.OVERDUE, className: "bg-s-overdue text-white" },
  urgent: { icon: STATUS_ICON["URGENT PREPARE"], className: "bg-s-urgent text-white" },
  check: { icon: ClipboardCheck, className: "bg-amber-bg text-amber" },
  "missing-hm": { icon: Gauge, className: "bg-soft text-steel" },
};
function NoticeIcon({ id }: { id: OperationalNotice["id"] }) {
  const { icon: Icon, className } = NOTICE_STYLE[id];
  return <span className={`flex h-9 w-9 shrink-0 items-center justify-center self-center rounded-lg ${className}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>;
}

function NotificationCenter({ snapshot, mobileAnchor }: { snapshot: Snapshot | null; mobileAnchor?: RefObject<HTMLElement | null> }) {
  const [open, setOpen] = useState(false);
  const notices = useMemo(() => operationalNotices(snapshot), [snapshot]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={notices.length ? `Notifikasi operasional, ${notices.length} jenis peringatan` : "Notifikasi operasional, tidak ada peringatan"}
        title="Notifikasi operasional"
        className="relative flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-steel-ink transition-colors hover:bg-white/10 lg:h-[40px] lg:w-[40px] lg:rounded-xl lg:border lg:border-line lg:bg-card lg:text-ink lg:hover:bg-soft"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {notices.length > 0 ? <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-s-prepare ring-2 ring-steel lg:ring-card" aria-hidden="true" /> : null}
      </PopoverTrigger>
      
        <PopoverContent anchor={mobileAnchor} align={mobileAnchor ? "center" : "end"} sideOffset={8} collisionPadding={8} className="z-50 w-[calc(100vw-1rem)] max-w-[28rem] lg:w-[24rem] overflow-hidden rounded-xl border border-line bg-card p-2 text-ink shadow-xl">
          <div className="px-3 pb-2 pt-1">
            <h2 className="text-base font-semibold">Notifikasi</h2>
            <p className="mt-1 text-left text-xs text-muted">Berdasarkan data site aktif, bukan pesan chat atau push notification.</p>
          </div>
          {notices.length ? (
            <ScrollArea className="max-h-[min(65dvh,26rem)]"><ul className="space-y-1.5">
              {notices.map((notice) => (
                <li key={notice.id}>
                  {notice.hash ? (
                    <a href="/#catatan-dicek" onClick={() => setOpen(false)} className="flex min-h-[56px] items-start gap-2.5 rounded-xl border border-line bg-card px-3 py-2.5 hover:bg-soft">
                      <NoticeIcon id={notice.id} />
                      <span className="min-w-0"><span className="block break-words text-sm font-semibold leading-snug">{notice.title}</span><span className="mt-0.5 block break-words text-left text-xs leading-relaxed text-muted">{notice.detail}</span></span>
                      <ChevronRight className="ml-auto mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    </a>
                  ) : (
                    <Link to="/monitoring" search={notice.search} onClick={() => setOpen(false)} className="flex min-h-[56px] items-start gap-2.5 rounded-xl border border-line bg-card px-3 py-2.5 hover:bg-soft">
                      <NoticeIcon id={notice.id} />
                      <span className="min-w-0"><span className="block break-words text-sm font-semibold leading-snug">{notice.title}</span><span className="mt-0.5 block break-words text-left text-xs leading-relaxed text-muted">{notice.detail}</span></span>
                      <ChevronRight className="ml-auto mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    </Link>
                  )}
                </li>
              ))}
            </ul></ScrollArea>
          ) : (
            <p role="status" className="rounded-xl border border-line bg-soft/40 px-3 py-3 text-left text-sm text-muted">
              {snapshot ? "Tidak ada peringatan operasional dari data site saat ini." : "Pilih site untuk melihat notifikasi operasional."}
            </p>
          )}
          <div className="mt-2 border-t border-line px-3 py-2 text-xs text-muted">
            {snapshot ? `Data per ${formatDate(snapshot.today)}` : "Belum ada data site"}
          </div>
        </PopoverContent>
      
    </Popover>
  );
}

/** Searches only the active-site snapshot, respecting existing site access. */
function GlobalSearch({ snapshot, mobile = false, onSelect }: { snapshot: Snapshot | null; mobile?: boolean; onSelect?: () => void }) {
  const router = useRouter();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [category, setCategory] = useState("Semua");
  const [limit, setLimit] = useState(20);
  const term = query.trim().toLocaleLowerCase("id-ID");
  const results = useMemo(() => {
    if (!snapshot || term.length < 2) return [];
    const units = snapshot.units
      .filter((unit) => [unit.cn, unit.model, unit.eqType, unit.kategori, unit.section, unit.site].some((value) => String(value ?? "").toLocaleLowerCase("id-ID").includes(term)))
      .map((unit) => ({ key: `u-${unit.cn}`, cn: unit.cn, title: unit.cn, detail: [unit.model, unit.section || unit.site].filter(Boolean).join(" · "), type: "Unit" }));
    const parts = snapshot.parts
      .filter((part) => [part.komponen, part.cn, part.problem, part.section].some((value) => String(value ?? "").toLocaleLowerCase("id-ID").includes(term)))
      .map((part) => ({ key: `p-${part.id}`, cn: part.cn, title: part.komponen, detail: part.cn, type: "Part" }));
    const mechanics = snapshot.events
      .filter(event => event.jenis === "GANTI KOMPONEN" && (event.mechanicName ?? "").toLocaleLowerCase("id-ID").includes(term))
      .sort((a,b) => b.tanggal.localeCompare(a.tanggal) || b.id-a.id)
      .map(event => ({ key: `m-${event.id}`, cn: event.cn, title: event.mechanicName ?? "", detail: [event.cn,event.komponen,formatDate(event.tanggal)].filter(Boolean).join(" · "), type: "Mekanik" }));
    return [...units, ...parts, ...mechanics];
  }, [snapshot, term]);
  const counts = useMemo(() => { const c: Record<string,number> = {Semua:results.length,Unit:0,Part:0,Mekanik:0}; for (const item of results) c[item.type]++; return c; }, [results]);
  const filtered = useMemo(() => category === "Semua" ? results : results.filter(item => item.type === category), [results,category]);
  useEffect(() => { setFocused(false); setQuery(""); }, [pathname]);
  useEffect(() => { setCategory("Semua"); setLimit(20); }, [term,pathname]);
  function openUnit(cn: string) {
    setFocused(false);
    setQuery("");
    onSelect?.();
    void router.navigate({ to: "/unit/$cn", params: { cn } });
  }
  return (
    <div className="relative w-full min-w-0 max-w-md flex-1">
      <label className="relative block">
        <span className="sr-only">Cari unit, part atau mekanik pada site aktif</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <Input
          type="search"
          autoFocus={mobile}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={(event) => { if (!event.currentTarget.parentElement?.parentElement?.contains(event.relatedTarget)) setFocused(false); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") { setFocused(false); event.currentTarget.blur(); }
            if (event.key === "Enter" && filtered[0]) { event.preventDefault(); openUnit(filtered[0].cn); }
          }}
          placeholder="Cari"
          autoComplete="off"
          className={`h-[44px] min-h-[44px] w-full min-w-0 rounded-lg border border-field bg-card py-2 pl-10 text-base text-ink outline-none placeholder:text-muted focus:border-steel focus:ring-2 focus:ring-steel/15 lg:h-[40px] lg:min-h-[40px] lg:min-w-[14rem] lg:py-1.5 lg:text-sm ${query ? "pr-[48px]" : "pr-3"}`}
        />
        {query ? (
          <button type="button" aria-label="Hapus pencarian" onClick={() => { setQuery(""); setFocused(true); }}
            className="absolute right-0 top-1/2 flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-soft lg:h-[40px] lg:w-[40px]"><X className="h-4 w-4" aria-hidden="true" /></button>
        ) : null}
      </label>
      {(mobile || focused) && term.length >= 2 ? (
        <div className={mobile ? "mt-2 overflow-hidden rounded-xl border border-line bg-card p-2 text-ink" : "absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-xl border border-line bg-card p-2 text-ink shadow-xl"} role="region" aria-label="Hasil pencarian global">
          <div className="flex items-center justify-between gap-2 px-2 pb-1.5 pt-1 text-xs font-semibold text-muted"><span>Hasil dari site aktif</span><span>{results.length} hasil</span></div>
          <div className="mb-2 grid grid-cols-4 gap-1 px-1" role="group" aria-label="Filter hasil pencarian">{["Semua","Unit","Part","Mekanik"].map(type=><button key={type} type="button" aria-pressed={category===type} onMouseDown={e=>e.preventDefault()} onClick={()=>{setCategory(type);setLimit(20);}} className={"inline-flex min-h-[40px] min-w-0 items-center justify-center rounded-lg border px-1.5 text-center text-[11.5px] font-medium leading-tight "+(category===type?"border-steel bg-soft font-semibold text-steel":"border-line text-muted hover:bg-soft")}>{type} ({counts[type]})</button>)}</div>
          <div key={term+":"+category} className={mobile?"max-h-[30dvh] overflow-y-auto overscroll-contain":"max-h-[min(22rem,50dvh)] overflow-y-auto overscroll-contain"}>
          {filtered.length ? filtered.slice(0,limit).map((item) => (
            <button key={item.key} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => openUnit(item.cn)}
              title={`${item.title} · ${item.detail || item.type}`} className="mb-1.5 flex min-h-[48px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-card px-3 py-2 text-left last:mb-0 hover:bg-soft focus-visible:bg-soft">
              <span className="min-w-0">
                <span className="block break-words text-sm font-semibold">{item.title}</span>
                <span className="block break-words text-xs text-muted">{item.detail || item.type}</span>
              </span>
              <Badge tone="info" className="shrink-0"><span className="whitespace-nowrap">{item.type}</span></Badge>
            </button>
          )) : <p className="px-3 py-3 text-left text-sm text-muted">Tidak ada unit, part atau mekanik yang cocok.</p>}
          {filtered.length>limit ? <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>setLimit(n=>n+20)} className="mt-1 inline-flex min-h-[44px] items-center rounded-lg border border-steel/60 bg-card px-3.5 py-1.5 text-sm font-semibold text-steel hover:bg-soft lg:min-h-[40px]">Tampilkan 20 lagi</button>:null}
          </div>
          {filtered.length ? <p className="break-words border-t border-line px-2 pt-2 text-left text-xs leading-relaxed text-muted">Menampilkan {Math.min(limit,filtered.length)} dari {filtered.length} hasil · Pilih untuk membuka unit.</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export function Shell({ children, app = null, snapshot = null }: { children: ReactNode; app?: SignedIn | null; snapshot?: Snapshot | null }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const brand = useBranding();
  const canWrite = app?.active ? app.active.role === "admin" || app.active.role === "superadmin" : false;
  const siteCode = app?.active?.kode ?? "";
  const [chatUnread, setChatUnread] = useState(0);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const [mobileViewport, setMobileViewport] = useState(false);
  useEffect(() => { const media = window.matchMedia("(max-width: 1023px)"); const sync = () => { setMobileViewport(media.matches); if (!media.matches) setMobileSearchOpen(false); }; sync(); media.addEventListener("change",sync); return () => media.removeEventListener("change",sync); }, []);
  useEffect(() => setMobileSearchOpen(false), [pathname, siteCode]);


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
    const timer = window.setInterval(refresh, 7000);
    document.addEventListener("mektek:chat-read", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("mektek:chat-read", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [siteCode, pathname]);


  const modeBadge = app?.isSuperAdmin && app.maintenance ? <Badge tone="warning" className="shrink-0 whitespace-nowrap" title="Mode perawatan aktif"><Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true"/>Mode perawatan</Badge> : null;
  const visibleLinks = LINKS.filter((link) => canWrite || !link.admin);
  // The Catat workspace uses the viewport on desktop: each panel owns its scrolling.
  // Other pages and narrow screens keep the normal document scrolling behaviour.
  const inputWorkspace = pathname.startsWith("/input");
  const chatWorkspace = pathname.startsWith("/chat");
  return (
    <div className={`app-layout flex min-h-dvh flex-col md:flex-row bg-bg ${chatWorkspace ? "h-dvh overflow-hidden" : ""}`}>
      {app ? (
        <aside className="app-icon-rail sticky top-0 z-40 hidden h-dvh self-start w-16 shrink-0 flex-col items-center bg-steel py-2 text-steel-ink md:flex" aria-label="Navigasi desktop">
          <Link to="/" className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1" aria-label={`${brand.name} — Hari ini`}>
            <BrandLogo logo={brand.logo} name={brand.name} size="sm" className="!h-9 !max-w-9 !border-0 !p-0" />
          </Link>
          <nav className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-visible px-2 py-0" aria-label="Menu utama">
            {visibleLinks.map((link) => {
              const Icon = link.icon;
              const active = isActive(pathname, link.to);
              return (
                <Link key={link.to} to={link.to} aria-label={link.label} title={link.label} aria-current={active ? "page" : undefined} className={"group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-offset-[-2px] " + (active ? "bg-white/25 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.45)]" : "text-white/80 hover:bg-white/15 hover:text-white")}>
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.85} aria-hidden="true" />
                  <span role="tooltip" className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs font-medium text-white shadow-lg group-hover:block group-focus-visible:block">{link.label}</span>
                  {link.to === "/chat" && chatUnread > 0 ? <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-s-prepare px-1 text-[11px] font-bold tabular-nums text-ink ring-2 ring-steel" aria-label={chatUnread + " pesan belum dibaca"}>{chatUnread > 99 ? "99+" : chatUnread}</span> : null}
                </Link>
              );
            })}
          </nav>
          <div className="mt-2 flex w-full flex-col items-center gap-1 border-t border-white/20 px-2 pt-2">
            {app.canCompare ? <Link to="/semua-site" aria-label="Semua Site" title="Semua Site" aria-current={pathname.startsWith("/semua-site") ? "page" : undefined} className={"group relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors " + (pathname.startsWith("/semua-site") ? "bg-white/25 text-white" : "text-white/80 hover:bg-white/15 hover:text-white")}><LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" /><span role="tooltip" className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs font-medium text-white shadow-lg group-hover:block group-focus-visible:block">Semua Site</span></Link> : null}
            {app.isSuperAdmin ? <Link to="/pengaturan" aria-label="Pengaturan" title="Pengaturan" aria-current={pathname.startsWith("/pengaturan") ? "page" : undefined} className={"group relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors " + (pathname.startsWith("/pengaturan") ? "bg-white/25 text-white" : "text-white/80 hover:bg-white/15 hover:text-white")}><Settings className="h-[18px] w-[18px]" aria-hidden="true" /><span role="tooltip" className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs font-medium text-white shadow-lg group-hover:block group-focus-visible:block">Pengaturan</span></Link> : null}
            <AccountMenu app={app} rail />
          </div>
        </aside>
      ) : null}
      <div className={`flex min-w-0 flex-1 flex-col ${inputWorkspace ? "lg:min-h-0" : ""} ${chatWorkspace ? "min-h-0 overflow-hidden" : ""}`}>
        <header ref={headerRef} className="app-topbar sticky top-0 z-40 w-full shrink-0 bg-steel text-steel-ink lg:border-b lg:border-line lg:bg-card lg:text-ink">
          <div className="flex min-h-[52px] items-center gap-2 px-3 py-1 sm:px-5 lg:gap-3 lg:px-6 lg:py-1.5">
            <Link to="/" aria-label="Hari ini" className="flex min-h-[44px] min-w-0 shrink-0 items-center gap-2.5 md:hidden">
              <BrandLogo logo={brand.logo} name={brand.name} size="sm" className="!h-9 !w-9 !max-w-9 !rounded-lg !border-white/20 !p-0.5" />
              <span className="hidden min-w-0 min-[480px]:block">
                <span className="block break-words text-base font-bold leading-tight tracking-tight" title={brand.name}>{brand.name}</span>
                {(brand.subtitle || "Monitoring part AC").trim().toLowerCase() !== brand.name.trim().toLowerCase() ? <span className="block break-words text-xs leading-tight text-white/80">{brand.subtitle || "Monitoring part AC"}</span> : null}
              </span>
            </Link>
            <div className="min-w-0 shrink">{app ? <SitePicker app={app} compact /> : <span className="text-sm font-semibold">{brand.name}</span>}</div>
            {app?.active ? <div className="hidden min-w-0 flex-1 justify-start px-3 md:flex"><GlobalSearch snapshot={snapshot} /></div> : null}
            <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:gap-2">
              <div className="hidden lg:block">{modeBadge}</div>
              {app?.active ? <Popover open={mobileSearchOpen} onOpenChange={setMobileSearchOpen}><PopoverTrigger asChild><button type="button" aria-label="Pencarian global" className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10 md:hidden"><Search className="h-5 w-5"/></button></PopoverTrigger><PopoverContent anchor={headerRef} align="center" sideOffset={8} collisionPadding={8} className="z-[70] w-[calc(100vw-1rem)] max-w-[28rem] overflow-hidden rounded-xl border border-line bg-card p-2 text-ink shadow-xl md:hidden"><div className="mb-2 flex items-start justify-between gap-2 px-1 pt-1"><div className="min-w-0"><p className="text-base font-semibold">Cari</p><p className="mt-0.5 text-left text-xs text-muted">Unit, part, dan mekanik pada site aktif.</p></div><button type="button" aria-label="Tutup pencarian" onClick={()=>setMobileSearchOpen(false)} className="flex h-[44px] w-[44px] items-center justify-center rounded-lg text-muted hover:bg-soft"><X className="h-4 w-4"/></button></div><GlobalSearch snapshot={snapshot} mobile onSelect={()=>setMobileSearchOpen(false)}/><p className="mt-2 border-t border-line px-1 pt-2 text-left text-xs text-muted">Cari minimal 2 karakter pada site aktif.</p></PopoverContent></Popover> : null}
              {app ? <NotificationCenter snapshot={snapshot} mobileAnchor={mobileViewport ? headerRef : undefined} /> : null}
              {app ? <div className="md:hidden"><AccountMenu app={app} /></div> : null}
            </div>
          </div>
        </header>
        {app && modeBadge ? <div className="relative z-0 flex min-w-0 items-center bg-steel px-3 pb-2 text-steel-ink sm:px-5 lg:hidden">{modeBadge}</div> : null}
        <main className={`app-workspace relative z-10 mx-auto w-full min-w-0 max-w-[1400px] flex-1 bg-bg px-3 pb-[calc(88px+env(safe-area-inset-bottom))] pt-2.5 md:pb-6 sm:px-5 sm:pt-3 lg:px-6 lg:pb-6 ${chatWorkspace ? "!min-h-0 !overflow-hidden !pb-0 !pt-2 lg:!pb-0 lg:!pt-3" : ""}`}><InsideShell.Provider value={true}>{children}</InsideShell.Provider></main>
        <footer className={`app-footer mx-auto w-full min-w-0 max-w-[1400px] shrink-0 bg-bg px-3 text-xs text-muted sm:px-5 lg:px-6 ${chatWorkspace ? "pb-[calc(3.5rem+1px+env(safe-area-inset-bottom))] pt-0 lg:pb-1" : "pb-[calc(88px+env(safe-area-inset-bottom))] pt-4 md:pb-6 lg:pb-6"} ${inputWorkspace ? "lg:pt-0 lg:pb-1" : ""}`}>
          <div className={`mx-auto flex min-w-0 items-center gap-x-2 ${chatWorkspace ? "min-h-5 justify-between" : "max-w-[42rem] flex-col gap-y-1 border-t border-line pt-4 text-center lg:flex-row lg:justify-between lg:text-left"} ${inputWorkspace ? "lg:min-h-5 lg:max-w-none lg:border-0 lg:pt-0" : ""}`}>
            <span className={`min-w-0 ${chatWorkspace ? "break-words text-[11px]" : "break-words text-pretty"} ${inputWorkspace ? "lg:text-[11px]" : ""}`} title={brand.footer || `${brand.name} · Monitoring komponen AC`}>{brand.footer || `${brand.name} · Monitoring komponen AC`}</span>
            <AppVersion className="text-muted" />
          </div>
        </footer>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 hidden h-0.5 md:left-16 md:block"><NavigationProgress /></div>
      <Toaster />
      {app ? <IdleSession /> : null}
      {app?.active ? <PhoneNav pathname={pathname} isAdmin={canWrite} chatUnread={chatUnread} canCompare={app.canCompare} isSuperAdmin={app.isSuperAdmin} /> : null}
    </div>
  );
}

function PhoneNav({ pathname, isAdmin, chatUnread, canCompare, isSuperAdmin }: { pathname: string; isAdmin: boolean; chatUnread: number; canCompare: boolean; isSuperAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const primaryKeys: NavTo[] = isAdmin ? PHONE_ADMIN : PHONE_VIEW;
  const primary = primaryKeys.map((to) => LINKS.find((link) => link.to === to)).filter((link): link is NavLink => Boolean(link));
  const rest = LINKS.filter((link) => !primaryKeys.includes(link.to));
  const restActive = rest.some((link) => isActive(pathname, link.to)) || pathname.startsWith("/semua-site") || pathname.startsWith("/pengaturan");
  const item = "relative flex min-h-[56px] min-w-0 w-full flex-col items-center justify-center gap-1 rounded-lg px-0 text-xs font-medium leading-none transition-colors";
  return (
    <nav aria-label="Menu utama mobile" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      <NavigationProgress />
      <ul className="grid grid-cols-5 items-stretch gap-0 px-1">
        {primary.map((link) => {
          const Icon = link.icon;
          const active = isActive(pathname, link.to);
          // Catat is a tab like every other menu (keputusan Enggi 15 Des 2026): no filled primary styling.
          return (
            <li key={link.to} className="min-w-0">
              <Link to={link.to} aria-current={active ? "page" : undefined} aria-label={link.label}
                className={item + " " + (active ? "bg-soft font-bold text-steel" : "text-muted hover:bg-soft hover:text-ink")}>
                <span className="relative flex h-5 items-center justify-center">
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.85} aria-hidden="true" />
                </span>
                <span className="max-w-full whitespace-nowrap text-center">{link.label}</span>
              </Link>
            </li>
          );
        })}
        <li className="min-w-0">
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger aria-label={chatUnread > 0 ? `Menu lainnya, ${chatUnread} pesan chat belum dibaca` : "Menu lainnya"} aria-expanded={open}
              className={item + " " + (restActive || open ? "bg-soft font-bold text-steel" : "text-muted hover:bg-soft hover:text-ink")}>
              <span className="relative flex h-5 items-center justify-center">
                <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                {chatUnread > 0 ? (
                  <span className="absolute -right-3 -top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-s-prepare px-1 text-[11px] font-bold tabular-nums text-ink ring-2 ring-card" aria-hidden="true">
                    {chatUnread > 99 ? "99+" : chatUnread}
                  </span>
                ) : null}
              </span>
              <span className="max-w-full whitespace-nowrap text-center">Lainnya</span>
            </PopoverTrigger>
            
              <PopoverContent side="top" align="end" sideOffset={8} collisionPadding={12}
                className="z-50 w-[min(20rem,calc(100vw-1rem))] overflow-hidden rounded-xl border border-line bg-card p-2 text-ink shadow-xl">
                <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1"><p className="text-base font-semibold">Lainnya</p><button type="button" aria-label="Tutup" onClick={() => setOpen(false)} className="flex h-[44px] w-[44px] items-center justify-center rounded-lg text-muted hover:bg-soft"><X className="h-5 w-5" aria-hidden="true" /></button></div><div className="max-h-[min(78dvh,32rem)] space-y-1 overflow-y-auto overscroll-contain pb-1 [scrollbar-width:thin]">
                {rest.map((link) => {
                  const Icon = link.icon;
                  const active = isActive(pathname, link.to);
                  return (
                    <Link key={link.to} to={link.to} aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      title={link.label} className={"flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border px-2.5 py-1 text-sm transition-colors " + (active ? "border-steel/40 bg-soft font-semibold text-steel" : "border-line bg-card hover:bg-soft")}>
                      <span className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1 break-words">{link.label}</span>
                      {link.to === "/chat" && chatUnread > 0 ? (
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-s-prepare px-1 text-[11px] font-bold tabular-nums text-ink" aria-label={chatUnread + " pesan belum dibaca"}>
                          {chatUnread > 99 ? "99+" : chatUnread}
                        </span>
                      ) : null}
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
                    </Link>
                  );
                })}
                {canCompare ? (
                  <Link to="/semua-site" aria-current={pathname.startsWith("/semua-site") ? "page" : undefined} onClick={() => setOpen(false)}
                    className={"flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border px-2.5 py-1 text-sm transition-colors " + (pathname.startsWith("/semua-site") ? "border-steel/40 bg-soft font-semibold text-steel" : "border-line bg-card hover:bg-soft")}>
                    <span className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><LayoutGrid className="h-4 w-4" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 break-words">Semua Site</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
                  </Link>
                ) : null}
                {isSuperAdmin ? (
                  <Link to="/pengaturan" aria-current={pathname.startsWith("/pengaturan") ? "page" : undefined} onClick={() => setOpen(false)}
                    className={"flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border px-2.5 py-1 text-sm transition-colors " + (pathname.startsWith("/pengaturan") ? "border-steel/40 bg-soft font-semibold text-steel" : "border-line bg-card hover:bg-soft")}>
                    <span className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><Settings className="h-4 w-4" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 break-words">Pengaturan</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
                  </Link>
                ) : null}
                </div><p className="px-2.5 pb-1 pt-1.5 text-center text-[11px] text-muted">Geser untuk menu lain</p>
              </PopoverContent>
            
          </Popover>
        </li>
      </ul>
    </nav>
  );
}
