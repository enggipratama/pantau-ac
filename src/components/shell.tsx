import { appBuild } from "@/lib/app-version";
import { InsideShell } from "@/lib/inside-shell";
import { IdleSession } from "@/components/idle-session";
import { NavigationProgress, RouteSkeleton } from "@/components/app-loading";
import { useEffect, useMemo, useState, useRef, type ReactNode, type RefObject } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Popover, PopoverTrigger, PopoverContent, actionMenuRowClass } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Badge, RoleBadge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CalendarClock, ClipboardCheck, ClipboardList, BookOpen, Building2, ChartLine, ChevronDown, ChevronRight, ClipboardPen, Database, Gauge, House, KeyRound, LayoutGrid, List, LogOut, MessageCircle, Bell, Search, Settings, UserRound, PackageSearch, X, Wrench, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/logo-menu";
import { AppVersion } from "@/components/app-version";
import { ProfileEditor, UserAvatar } from "@/components/profile-editor";
import { signOut } from "@/lib/auth/client";
import { Toaster } from "@/components/ui/toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setActiveSite, type AppContext } from "@/lib/session-api";
import { refreshSiteNavigation } from "@/lib/site-navigation";
import { getChatUnreadCount, heartbeatChatPresence } from "@/lib/chat-api";
import { useBranding } from "@/lib/brand-hooks";
import { showErrorToast, showSiteSwitchToast } from "@/lib/toast";
import type { Snapshot } from "@/lib/api";
import { operationalNotices, type OperationalNotice } from "@/lib/ui-notifications";
import { STATUS_ICON } from "@/lib/status-style";
import { formatDate } from "@/lib/format";

type NavTo = "/" | "/input" | "/monitoring" | "/tren" | "/hm" | "/master" | "/karyawan" | "/chat" | "/panduan" | "/backlog" | "/kebutuhan-part" | "/planning-service";
type NavLink = { to: NavTo; label: string; icon: LucideIcon; admin?: true };

const LINKS: NavLink[] = [
  { to: "/", label: "Hari ini", icon: House },
  { to: "/input", label: "Catat", icon: ClipboardPen, admin: true },
  { to: "/monitoring", label: "Daftar", icon: List },
  { to: "/planning-service", label: "Planning Service", icon: CalendarClock },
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
export function SitePicker({ app, compact = false, busy, onSwitch }: { app: SignedIn; compact?: boolean; busy:boolean; onSwitch:(next:string)=>void }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const onCompare = pathname.startsWith("/semua-site");
  const current = onCompare ? COMPARE : (app.active?.kode ?? "");
  const many = app.sites.length > 1 || app.canCompare;
  const label = onCompare ? "Semua site" : (app.active?.nama ?? "Belum ada site");
  if (!many) {
    return (
      <span className="inline-flex min-h-9 w-auto min-w-0 max-w-[12rem] md:min-h-8 shrink-0 items-center gap-1.5 rounded-lg border border-current/15 bg-white/10 px-2.5 text-xs font-medium md:max-w-[14rem] md:gap-2 md:border-line md:bg-soft/60 md:px-3 md:text-[13px]" title={label}>
        <Building2 className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
    );
  }
  return (
    <Select
      value={current}
      disabled={busy}
      onValueChange={(next) => {if(next!=null&&next!==current&&!busy)onSwitch(next);}}
    >
      <SelectTrigger
        aria-label={`Site aktif: ${label}. Ganti site`}
        title={label}
        className={`h-9 min-h-9 w-auto md:h-8 md:min-h-8 min-w-0 shrink-0 rounded-lg border-white/30 bg-white/10 px-2.5 text-[13px] font-medium text-steel-ink hover:bg-white/15 md:border-field md:bg-card md:text-ink md:hover:bg-soft [&_svg]:text-steel-ink md:[&_svg]:text-muted ${compact ? "max-w-[13rem] md:max-w-[16rem]" : "max-w-[18rem]"}`}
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
  const item = actionMenuRowClass;
  const tile = "flex size-4 shrink-0 items-center justify-center text-steel";
  const role = app.user.globalRole === "superadmin" ? "superadmin" : app.user.globalRole === "viewer_all" ? "viewer_all" : app.active?.role ?? "";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={rail ? "group relative flex size-[clamp(40px,6dvh,48px)] items-center justify-center rounded-xl text-white/85 hover:bg-white/15 focus-visible:bg-white/15" : "inline-flex min-h-9 min-w-9 md:min-h-8 md:min-w-8 shrink-0 items-center justify-center rounded-lg text-steel-ink/90 hover:bg-white/10 md:text-ink md:hover:bg-soft"} aria-label={`Buka menu profil ${app.user.email}`}>
        <UserAvatar name={app.user.username ?? app.user.name} image={app.user.image} size="sm" />{rail ? <span aria-hidden="true" className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-hover:delay-500 group-focus-visible:opacity-100">Profil</span> : null}
      </PopoverTrigger>
      
        <PopoverContent align="end" side={rail ? "right" : "bottom"} sideOffset={rail ? 10 : 6} collisionPadding={12} className="z-50 flex max-h-[min(calc(100dvh-1.5rem),var(--available-height,calc(100dvh-1.5rem)))] w-[min(17rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-2xl border border-line bg-card p-2 text-ink shadow-lg">
          <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2"><p className="px-1 text-[15px] font-semibold">Profil</p><button type="button" aria-label="Tutup menu profil" onClick={() => setOpen(false)} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink"><X className="h-5 w-5" aria-hidden="true" /></button></div><div className="mb-1.5 shrink-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <p className="truncate text-[13px] font-semibold" title={app.user.name}>{app.user.name}</p>
            {app.user.username ? <p className="truncate text-xs font-semibold text-steel">@{app.user.username}</p> : null}
            <p className="truncate font-mono text-xs text-muted">{app.user.email}</p>
            {role ? <p className="mt-1.5"><RoleBadge role={role} /></p> : null}
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain">
          {app.isSuperAdmin ? (
            <Link to="/pengaturan" className={item}>
              <span className={tile}><Settings className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 truncate">Pengaturan</span><ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
            </Link>
          ) : null}
          {app.canCompare ? (
            <Link to="/semua-site" className={item}>
              <span className={tile}><LayoutGrid className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 truncate">Semua site</span><ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
            </Link>
          ) : null}
          <button type="button" className={item} onClick={() => { setOpen(false); setProfileMode("profile"); setProfileOpen(true); }}>
            <span className={tile}><UserRound className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 truncate">Ubah profil</span><ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
          </button>
          <button type="button" className={item} onClick={() => { setOpen(false); setProfileMode("password"); setProfileOpen(true); }}>
            <span className={tile}><KeyRound className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 truncate">Ganti kata sandi</span><ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
          </button>
          </div>
          <div className="mt-1.5 shrink-0 border-t border-line pt-1.5">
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
            <span className="min-w-0 flex-1 truncate">{busy ? "Keluar…" : "Keluar"}</span>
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
  "cek-hm": { icon: STATUS_ICON["CEK HM"], className: "bg-s-cekhm text-white" },
  urgent: { icon: STATUS_ICON["URGENT PREPARE"], className: "bg-s-urgent text-white" },
  check: { icon: ClipboardCheck, className: "bg-amber-bg text-amber" },
  "master-check": { icon: ClipboardCheck, className: "bg-amber-bg text-amber" },
  "missing-data": { icon: Gauge, className: "bg-soft text-steel" },
};
function NoticeIcon({ id }: { id: OperationalNotice["id"] }) {
  const { icon: Icon, className } = NOTICE_STYLE[id];
  return <span className={`flex h-9 w-9 shrink-0 items-center justify-center self-center rounded-lg ${className}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>;
}

function NotificationCenter({ snapshot, mobileAnchor }: { snapshot: Snapshot | null; mobileAnchor?: RefObject<HTMLElement | null> }) {
  const [open, setOpen] = useState(false);
  const notices = useMemo(() => operationalNotices(snapshot), [snapshot]);
  const partCount = notices.filter(n=>n.id!=="check"&&n.id!=="master-check").reduce((sum,n)=>sum+n.count,0);
  const recordCount = notices.find(n=>n.id==="check")?.count??0;
  const masterCount = notices.find(n=>n.id==="master-check")?.count??0;
  const actionCount = partCount + recordCount + masterCount;
  const actionSummary = [partCount ? partCount.toLocaleString("id-ID")+" part" : "", recordCount ? recordCount.toLocaleString("id-ID")+" catatan" : "", masterCount ? masterCount.toLocaleString("id-ID")+" unit master" : ""].filter(Boolean).join(" · ");
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={actionCount ? `Notifikasi operasional, ${actionSummary} perlu tindakan` : "Notifikasi operasional, tidak ada yang perlu tindakan"}
        title={actionCount ? `${actionSummary} perlu tindakan` : "Tidak ada yang perlu tindakan"}
        className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-steel-ink transition-colors hover:bg-white/10 md:h-8 md:min-w-8 md:rounded-xl md:border md:border-line md:bg-card md:text-ink md:hover:bg-soft"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {actionCount > 0 ? <span className="flex h-[20px] min-w-[20px] shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-amber px-1.5 text-[11px] font-bold leading-none tabular-nums text-white ring-2 ring-steel md:ring-card" aria-hidden="true">{actionCount.toLocaleString("id-ID")}</span> : null}
      </PopoverTrigger>
      
        <PopoverContent anchor={mobileAnchor} align={mobileAnchor ? "center" : "end"} sideOffset={8} collisionPadding={8} className="z-50 w-[calc(100vw-1rem)] max-w-[28rem] md:w-[24rem] overflow-x-hidden overflow-y-auto rounded-2xl border border-line bg-card p-2 text-ink shadow-xl">
          <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
            <div className="min-w-0"><h2 className="text-[15px] font-semibold">Notifikasi operasional</h2>
            <p className="mt-0.5 text-xs text-muted">{actionCount ? `${actionSummary} perlu tindakan di site ini.` : "Data site ini, bukan chat."}</p></div><button type="button" aria-label="Tutup notifikasi" onClick={() => setOpen(false)} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink"><X className="h-5 w-5" aria-hidden="true" /></button>
          </div>
          {notices.length ? (
            <ScrollArea className="max-h-[min(65dvh,26rem)]"><ul className="space-y-1.5">
              {notices.map((notice) => (
                <li key={notice.id}>
                  {notice.hash ? (
                    <a href="/#catatan-dicek" onClick={() => setOpen(false)} className="flex min-h-14 items-start gap-2.5 rounded-xl border border-line bg-card px-2.5 py-1.5 hover:bg-soft">
                      <NoticeIcon id={notice.id} />
                      <span className="min-w-0"><span className="line-clamp-2 text-[13px] font-semibold leading-snug">{notice.title}</span><span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{notice.detail}</span></span>
                      <ChevronRight className="ml-auto mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    </a>
                  ) : (
                    <Link to="/monitoring" search={notice.search} onClick={() => setOpen(false)} className="flex min-h-14 items-start gap-2.5 rounded-xl border border-line bg-card px-2.5 py-1.5 hover:bg-soft">
                      <NoticeIcon id={notice.id} />
                      <span className="min-w-0"><span className="line-clamp-2 text-[13px] font-semibold leading-snug">{notice.title}</span><span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{notice.detail}</span></span>
                      <ChevronRight className="ml-auto mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    </Link>
                  )}
                </li>
              ))}
            </ul></ScrollArea>
          ) : (
            <p role="status" className="rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-[13px] text-muted">
              {snapshot ? "0 perlu tindakan di site ini." : "Pilih site dulu."}
            </p>
          )}
          <div className="mt-1.5 border-t border-line px-1 pt-1.5 text-xs text-muted">
            {snapshot ? <><p>Data site ini · {formatDate(snapshot.today)}</p><p>Segera siapkan: ≤ {snapshot.thresholds.urgentMonths} bulan. Update HM: estimasi lewat dan HM lebih dari 7 hari atau HM tidak valid. Ganti: HM aktual mencapai target.</p></> : "Belum ada data site"}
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
      .map((unit) => ({ key: `u-${unit.cn}`, cn: unit.cn, title: unit.cn, detail: [unit.model, unit.section?.trim() || "Section belum diisi"].filter(Boolean).join(" · "), type: "Unit" }));
    const installed=new Map<string,Snapshot["parts"][number]>();
    for(const part of snapshot.parts.filter(p=>p.aktif).sort((a,b)=>b.tglGanti.localeCompare(a.tglGanti)||b.id-a.id)){
      const key=JSON.stringify([part.cn,part.komponen]);
      if(!installed.has(key))installed.set(key,part);
    }
    const parts = [...installed.values()]
      .filter((part) => [part.komponen, part.cn, part.problem, part.section].some((value) => String(value ?? "").toLocaleLowerCase("id-ID").includes(term)))
      .map((part) => ({ key: `p-${part.id}`, cn: part.cn, title: part.komponen, detail: part.cn+" · "+formatDate(part.tglGanti), type: "Part" }));
    const byMechanicUnit=new Map<string,{event:Snapshot["events"][number];count:number}>();
    for(const event of snapshot.events.filter(e=>e.jenis==="GANTI KOMPONEN"&&(e.mechanicNameDisplay??e.mechanicName??"").toLocaleLowerCase("id-ID").includes(term)).sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id)){
      const key=JSON.stringify([event.mechanicNameDisplay??event.mechanicName,event.cn]);
      const prior=byMechanicUnit.get(key);
      if(prior)prior.count++;else byMechanicUnit.set(key,{event,count:1});
    }
    const mechanics=[...byMechanicUnit.values()].map(({event,count})=>({key:`m-${event.id}`,cn:event.cn,title:event.mechanicNameDisplay??event.mechanicName??"",detail:event.cn+" · "+count+" catatan · "+formatDate(event.tanggal),type:"Mekanik"}));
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
    <div className="relative w-full min-w-0">
      <label className="relative block">
        <span className="sr-only">Cari unit, part atau mekanik pada site yang dipilih</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <Input
          type="text"
          inputMode="search"
          autoFocus={mobile}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={(event) => { if (!event.currentTarget.parentElement?.parentElement?.contains(event.relatedTarget)) setFocused(false); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") { setFocused(false); event.currentTarget.blur(); }
            if (event.key === "Enter" && filtered[0]) { event.preventDefault(); openUnit(filtered[0].cn); }
          }}
          placeholder="Cari unit, part, atau mekanik…"
          autoComplete="off"
          className="h-9 w-full rounded-lg border border-field bg-card py-1 pl-9 pr-10 text-[13px] font-medium md:h-8 text-ink outline-none placeholder:text-muted focus:border-steel focus:ring-2 focus:ring-steel/15"
        />
        {query ? (
          <button type="button" aria-label="Hapus pencarian" onClick={() => { setQuery(""); setFocused(true); }}
            className="absolute right-0.5 top-1/2 flex h-9 w-9 md:h-8 md:w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-soft"><X className="h-4 w-4" aria-hidden="true" /></button>
        ) : null}
      </label>
      {(mobile || focused) && term.length >= 2 ? (
        <div className={mobile ? "mt-1.5 overflow-hidden rounded-2xl border border-line bg-card p-2 text-ink" : "absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-2xl border border-line bg-card p-2 text-ink shadow-xl"} role="region" aria-label="Hasil pencarian global">
          <div className="flex items-center justify-between gap-2 px-1 pb-1.5 text-[11px] font-semibold text-muted"><span>Site ini · part terpasang</span><span>{results.length} hasil</span></div>
          <div className="mb-1.5 flex flex-wrap gap-1.5 px-1" role="group" aria-label="Filter hasil pencarian">{["Semua","Unit","Part","Mekanik"].map(type=><button key={type} type="button" aria-pressed={category===type} onMouseDown={e=>e.preventDefault()} onClick={()=>{setCategory(type);setLimit(20);}} className={"inline-flex min-h-8 items-center whitespace-nowrap rounded-md border px-1.5 text-[11px] font-semibold "+(category===type?"border-steel bg-soft text-steel":"border-line text-muted hover:bg-soft")}>{type} ({counts[type]})</button>)}</div>
          <div key={term+":"+category} className={mobile?"max-h-[30dvh] overflow-y-auto overscroll-contain":"max-h-[min(22rem,50dvh)] overflow-y-auto overscroll-contain"}>
          {filtered.length ? filtered.slice(0,limit).map((item) => (
            <button key={item.key} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => openUnit(item.cn)}
              title={`${item.title} · ${item.detail || item.type}`} className="mb-1.5 flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-card px-2.5 py-1.5 text-left last:mb-0 hover:bg-soft focus-visible:bg-soft">
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold">{item.title}</span>
                <span className="block truncate text-xs text-muted">{item.detail || item.type}</span>
              </span>
              <Badge tone={item.type==="Unit"?"info":item.type==="Part"?"steel":"hm"} className="max-w-28 shrink-0"><span className="truncate">{item.type}</span></Badge>
            </button>
          )) : <p className="px-2.5 py-2 text-[13px] text-muted">0 hasil sesuai cari. <button type="button" className="font-semibold text-steel underline" onMouseDown={e=>e.preventDefault()} onClick={()=>{setQuery("");setCategory("Semua");setLimit(20)}}>Atur ulang</button></p>}
          {filtered.length>limit ? <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>setLimit(n=>n+20)} className="mt-1 inline-flex min-h-8 items-center rounded-md border border-steel/45 bg-card px-1.5 py-1.5 text-[11px] font-semibold text-steel hover:bg-soft">Lagi 20</button>:null}
          </div>
          {filtered.length ? <p className="border-t border-line px-1 pt-1.5 text-[11px] tabular-nums text-muted">{Math.min(limit,filtered.length)} dari {filtered.length} hasil</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Jam operasional site (WITA), selalu berlabel supaya tidak dikira jam HP pengguna. */
function SiteClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const time = now ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).replace(":", ".") : "—";
  return (
    <span className="shrink-0 whitespace-nowrap tabular-nums" title="Tanggal dan jam operasional mengikuti waktu site (WITA), bukan jam HP Anda">
      Waktu site <span className="font-semibold text-ink">{time} WITA</span>
    </span>
  );
}

export function Shell({ children, app = null, snapshot = null }: { children: ReactNode; app?: SignedIn | null; snapshot?: Snapshot | null }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const changingPage=useRouterState({select:s=>s.status==="pending"&&s.resolvedLocation?.pathname!==s.location.pathname});
  const brand = useBranding();
  const canWrite = app?.active ? app.active.role === "admin" || app.active.role === "superadmin" : false;
  const siteCode = app?.active?.kode ?? "";
  const router=useRouter();
  const [siteSwitching,setSiteSwitching]=useState(false);
  const siteSwitchLock=useRef(false);
  async function switchSite(next:string){
    if(!app||siteSwitchLock.current)return;
    if(next===COMPARE){await router.navigate({to:"/semua-site"});return;}
    if(!app.sites.some(s=>s.kode===next))return;
    siteSwitchLock.current=true;setSiteSwitching(true);
    try{
      await setActiveSite({data:{site:next}});
      if(!await refreshSiteNavigation(router,{activeCode:next})){
        // Preference was already saved. Reload only the view, never repeat the write.
        window.location.reload();return;
      }
      if(pathname.startsWith("/semua-site"))await router.navigate({to:"/"});
      showSiteSwitchToast(app.sites.find(s=>s.kode===next)?.nama??next);
    }catch{showErrorToast("Site tidak bisa dibuka.");}
    finally{siteSwitchLock.current=false;setSiteSwitching(false);}
  }
  const [unreadState,setUnreadState]=useState<{site:string;count:number}|null>(null);
  const chatUnread=unreadState?.site===siteCode?unreadState.count:0;
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const [mobileViewport, setMobileViewport] = useState(false);
  useEffect(() => { const media = window.matchMedia("(max-width: 767.98px)"); const sync = () => { setMobileViewport(media.matches); if (!media.matches) setMobileSearchOpen(false); }; sync(); media.addEventListener("change",sync); return () => media.removeEventListener("change",sync); }, []);
  useEffect(() => setMobileSearchOpen(false), [pathname, siteCode]);


  useEffect(() => {
    if (!siteCode) {
      setUnreadState(null);
      return;
    }
    const heartbeat = () => {
      if (document.visibilityState === "visible") {
        void heartbeatChatPresence({ data: { site: siteCode } }).catch(() => undefined);
      }
    };
    heartbeat();
    const timer = window.setInterval(heartbeat, 60000);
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
        .then(({ count,siteCode:responseSite }) => { if (live&&responseSite===siteCode) setUnreadState({site:siteCode,count}); })
        .catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("mektek:chat-read", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("mektek:chat-read", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [siteCode, pathname]);


  const modeBadge = app?.isSuperAdmin ? <Badge tone={app.maintenance?"warning":"history"} className="shrink-0 whitespace-nowrap" title={app.maintenance?"Mode pemeliharaan aktif — akses pengguna lain dibatasi":"Mode pemeliharaan nonaktif; bukan pemeriksaan server"} aria-label={app.maintenance?"Mode pemeliharaan aktif":"Mode pemeliharaan nonaktif"}>{app.maintenance?<Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true"/>:null}{app.maintenance?"Mode pemeliharaan":"Pemeliharaan nonaktif"}</Badge> : null;
  const visibleLinks = LINKS.filter((link) => canWrite || !link.admin);
  // The Catat workspace uses the viewport on desktop: each panel owns its scrolling.
  // Other pages and narrow screens keep the normal document scrolling behaviour.
  const inputWorkspace = pathname.startsWith("/input");
  const chatWorkspace = pathname.startsWith("/chat");
  useEffect(()=>{
    if(!chatWorkspace||!window.visualViewport)return;
    const vv=window.visualViewport;
    const update=()=>{
      const keyboard=window.innerHeight-vv.height>100||document.activeElement?.id==="chat-message"&&window.innerHeight-vv.height>50;
      document.documentElement.style.setProperty("--chat-visible-height",vv.height+"px");
      document.documentElement.classList.toggle("chat-keyboard",Boolean(keyboard));
    };
    update();vv.addEventListener("resize",update);vv.addEventListener("scroll",update);
    return()=>{vv.removeEventListener("resize",update);vv.removeEventListener("scroll",update);document.documentElement.style.removeProperty("--chat-visible-height");document.documentElement.classList.remove("chat-keyboard");};
  },[chatWorkspace]);
  return (
    <div className={`app-layout flex min-h-dvh flex-col md:flex-row bg-bg ${chatWorkspace ? "h-dvh overflow-hidden" : ""}`}>
      {app ? (
        <aside className="app-icon-rail sticky top-0 z-40 hidden h-dvh w-[68px] shrink-0 flex-col items-center self-start bg-steel py-3 text-steel-ink md:flex" aria-label="Navigasi utama">
          <Link to="/" className="group relative mb-2 flex size-[clamp(40px,6dvh,48px)] shrink-0 items-center justify-center rounded-xl bg-white p-1" aria-label={`${brand.name} — Hari ini`}>
            <BrandLogo logo={brand.logo} name={brand.name} size="sm" className="!h-9 !max-w-9 !border-0 !p-0" /><span aria-hidden="true" className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-hover:delay-500 group-focus-visible:opacity-100">Hari ini</span>
          </Link>
          <nav className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Menu utama">
            {visibleLinks.map((link) => {
              const Icon = link.icon;
              const active = isActive(pathname, link.to);
              return (
                <Link key={link.to} to={link.to} aria-label={link.label} aria-current={active ? "page" : undefined} className={"group relative flex size-[clamp(40px,6dvh,48px)] shrink-0 items-center justify-center rounded-xl transition-colors " + (active ? "bg-white/25 text-white" : "text-white/80 hover:bg-white/15 hover:text-white focus-visible:bg-white/15")}>
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.85} aria-hidden="true" />
                  <span aria-hidden="true" className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-hover:delay-500 group-focus-visible:opacity-100">{link.label}</span>
                  {link.to === "/chat" && chatUnread > 0 ? <span className="absolute -right-0.5 -top-0.5 flex h-[20px] min-w-[20px] items-center justify-center whitespace-nowrap rounded-full bg-unread px-1.5 text-[11px] font-semibold leading-none tabular-nums text-white ring-2 ring-steel" aria-label={chatUnread.toLocaleString("id-ID") + " pesan belum dibaca"}>{chatUnread.toLocaleString("id-ID")}</span> : null}
                </Link>
              );
            })}
          </nav>
          <div className="mt-2 flex w-full shrink-0 flex-col items-center gap-1 border-t border-white/20 pt-2.5">
            <AccountMenu app={app} rail />
          </div>
        </aside>
      ) : null}
      <div className={`flex min-w-0 flex-1 flex-col ${inputWorkspace ? "md:min-h-0" : ""} ${chatWorkspace ? "min-h-0 overflow-hidden" : ""}`}>
        <header ref={headerRef} className="app-topbar sticky top-0 z-40 w-full shrink-0 bg-steel text-steel-ink md:border-b md:border-line md:bg-card md:text-ink">
          <div className="mx-auto flex min-h-[3.25rem] w-full max-w-[1680px] items-center gap-2 px-3 py-1.5 sm:px-4 md:min-h-[3.25rem] md:gap-2.5 md:px-4 md:py-2 xl:px-6">
            <Link to="/" aria-label="Hari ini" className="flex min-w-0 flex-1 items-center gap-2.5 md:hidden">
              <BrandLogo logo={brand.logo} name={brand.name} size="sm" className="!h-9 !w-9 !max-w-9 !rounded-lg !border-white/20 !p-0.5" />
              <span className="min-w-0">
                <span className="block truncate text-[0.95rem] font-bold leading-tight tracking-tight" title={brand.name}>{brand.name}</span>
                {(brand.subtitle || "Monitoring part AC").trim().toLowerCase() !== brand.name.trim().toLowerCase() ? <span className="block truncate text-[11px] leading-tight text-white/75">{brand.subtitle || "Monitoring part AC"}</span> : null}
              </span>
            </Link>
            <div className="hidden shrink-0 md:block">{app ? <SitePicker app={app} compact busy={siteSwitching} onSwitch={next=>void switchSite(next)} /> : <span className="text-sm font-semibold">{brand.name}</span>}</div>
            {app?.active ? <div className="hidden min-w-0 flex-1 md:flex"><GlobalSearch key={siteCode} snapshot={snapshot} /></div> : null}
            {app ? <div className="hidden shrink-0 md:block">{modeBadge}</div> : null}
            <div className="ml-auto flex shrink-0 items-center gap-1.5 md:gap-2">
              {app?.active ? <Popover open={mobileSearchOpen} onOpenChange={setMobileSearchOpen}><PopoverTrigger asChild><button type="button" aria-label="Pencarian global" className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10 md:hidden"><Search className="h-5 w-5"/></button></PopoverTrigger><PopoverContent anchor={headerRef} align="center" sideOffset={8} collisionPadding={8} className="z-[70] w-[calc(100vw-1rem)] max-w-[28rem] overflow-x-hidden overflow-y-auto rounded-2xl border border-line bg-card p-2 text-ink shadow-xl md:hidden"><div className="mb-1.5 flex items-center justify-between gap-2 px-1"><div className="min-w-0"><p className="text-[15px] font-semibold">Cari</p><p className="mt-0.5 text-xs text-muted">Unit, part, mekanik site ini.</p></div><button type="button" aria-label="Tutup pencarian" onClick={()=>setMobileSearchOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-soft"><X className="h-5 w-5"/></button></div><GlobalSearch key={siteCode} snapshot={snapshot} mobile onSelect={()=>setMobileSearchOpen(false)}/><p className="mt-1.5 border-t border-line px-1 pt-1.5 text-[11px] text-muted">Minimal 2 karakter.</p></PopoverContent></Popover> : null}
              {app ? <NotificationCenter snapshot={snapshot} mobileAnchor={mobileViewport ? headerRef : undefined} /> : null}
              {app ? <div className="md:hidden"><AccountMenu app={app} /></div> : null}
            </div>
          </div>
          {app ? <div className="flex min-w-0 flex-nowrap items-center gap-2 px-3 pb-2 sm:px-4 md:hidden"><div className="min-w-0 flex-1 overflow-hidden [&>*]:max-w-full [&_button]:max-w-full"><SitePicker app={app} compact busy={siteSwitching} onSwitch={next=>void switchSite(next)} /></div><div className="shrink-0">{modeBadge}</div></div> : null}
          {appBuild.environment!=="production"&&<div role="status" className="flex items-center justify-center gap-1 bg-amber-bg px-2 py-0.5 text-center text-[11px] font-semibold text-amber"><span>{appBuild.environment==="development"?"DEV":appBuild.environment==="preview"?"PREVIEW":"LOKAL"} · Lingkungan uji, bukan produksi</span></div>}
        </header>
        {siteSwitching?<div role="status" className="border-b border-line bg-card px-3 py-1 text-center text-xs font-semibold text-muted">Memuat site…</div>:null}
        <main aria-busy={siteSwitching||changingPage} inert={siteSwitching} className={`app-workspace relative z-10 mx-auto w-full min-w-0 max-w-[1680px] flex-1 bg-bg px-2.5 pb-[calc(4rem+env(safe-area-inset-bottom))] pt-2 sm:px-3 md:px-4 md:pb-4 md:pt-3 xl:px-6 ${chatWorkspace ? "!min-h-0 !overflow-hidden !pb-0 !pt-2 md:!pb-0 md:!pt-3" : ""}`}><InsideShell.Provider value={true}>{changingPage?<RouteSkeleton/>:children}</InsideShell.Provider></main>
        <footer className={`app-footer mx-auto w-full min-w-0 max-w-[1680px] shrink-0 bg-bg px-3 text-xs text-muted sm:px-4 md:px-4 xl:px-6 ${chatWorkspace ? "pb-[calc(3.5rem+1px+env(safe-area-inset-bottom))] pt-0 md:pb-1" : "pb-[calc(4rem+env(safe-area-inset-bottom))] pt-2 md:pb-3"} ${inputWorkspace ? "md:pt-0 md:pb-1" : ""}`}>
          <div className={`mx-auto flex min-w-0 items-center gap-x-2 ${chatWorkspace ? "min-h-5 justify-between" : "flex-col gap-y-1 border-t border-line pt-3 text-center md:flex-row md:justify-between md:text-left"} ${inputWorkspace ? "md:min-h-5 md:max-w-none md:border-0 md:pt-0" : ""}`}>
            <span className={`min-w-0 ${chatWorkspace ? "truncate text-[11px]" : "break-words text-pretty"} ${inputWorkspace ? "md:truncate md:text-[11px]" : ""}`} title={brand.footer || `${brand.name} · Monitoring komponen AC`}>{brand.footer || `${brand.name} · Monitoring komponen AC`}</span>
            <span className="flex min-w-0 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 md:justify-end"><SiteClock /><span aria-hidden="true">·</span><AppVersion className="text-muted" /></span>
          </div>
        </footer>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 hidden h-0.5 md:left-[68px] md:block"><NavigationProgress /></div>
      <Toaster />
      {app ? <IdleSession /> : null}
      {app?.active ? <PhoneNav pathname={pathname} isAdmin={canWrite} chatUnread={chatUnread} isSuperAdmin={app.isSuperAdmin} canCompare={app.canCompare} /> : null}
    </div>
  );
}

function PhoneNav({ pathname, isAdmin, chatUnread, isSuperAdmin, canCompare }: { pathname: string; isAdmin: boolean; chatUnread: number; isSuperAdmin: boolean; canCompare: boolean }) {
  const [open, setOpen] = useState(false);
  const [showScrollHint, setShowScrollHint] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [pathname]);
  const checkScrollHint = () => {
    const el = listRef.current;
    if (el) setShowScrollHint(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  };
  useEffect(() => {
    if (!open) { setShowScrollHint(false); return; }
    const frame = requestAnimationFrame(checkScrollHint);
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const primaryKeys: NavTo[] = isAdmin ? PHONE_ADMIN : PHONE_VIEW;
  const primary = primaryKeys.map((to) => LINKS.find((link) => link.to === to)).filter((link): link is NavLink => Boolean(link));
  const rest = LINKS.filter((link) => (isAdmin || !link.admin) && !primaryKeys.includes(link.to)).sort((a, b) => Number(b.to === "/chat") - Number(a.to === "/chat"));
  const restActive = rest.some((link) => isActive(pathname, link.to)) || (isSuperAdmin && pathname.startsWith("/pengaturan")) || (canCompare && pathname.startsWith("/semua-site"));
  const item = "relative m-0 box-border flex h-[52px] min-h-[52px] min-w-0 w-full flex-1 appearance-none flex-col items-center justify-center gap-[4px] rounded-lg border-0 px-0 py-[4px] text-[11px] font-medium leading-none transition-colors";
  return (
    <nav aria-label="Menu utama mobile" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      <NavigationProgress />
      <ul className="grid grid-cols-[repeat(5,minmax(0,1fr))] items-stretch gap-[4px] px-[6px] pb-[6px] pt-[6px]">
        {primary.map((link) => {
          const Icon = link.icon;
          const active = isActive(pathname, link.to);
          // Catat is a tab like every other menu (keputusan Enggi 15 Des 2026): no filled primary styling.
          return (
            <li key={link.to} className="flex min-w-0">
              <Link to={link.to} aria-current={active ? "page" : undefined} aria-label={link.label}
                className={item + " " + (active ? "bg-soft font-bold text-steel" : "text-muted hover:bg-soft hover:text-ink")}>
                <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.3 : 1.85} aria-hidden="true" />
                </span>
                <span className="max-w-full whitespace-nowrap text-center">{link.label}</span>
              </Link>
            </li>
          );
        })}
        <li className="flex min-w-0">
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger aria-label={chatUnread > 0 ? `Menu lainnya, ${chatUnread} pesan chat belum dibaca` : "Menu lainnya"} aria-expanded={open}
              className={item + " " + (restActive || open ? "bg-soft font-bold text-steel" : "text-muted hover:bg-soft hover:text-ink")}>
              <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={restActive || open ? 2.3 : 1.85} aria-hidden="true" />
                {chatUnread > 0 ? (
                  <span className="absolute -right-3 -top-2 inline-flex h-[20px] min-w-[20px] items-center justify-center whitespace-nowrap rounded-full bg-unread px-1.5 text-[11px] font-semibold leading-none tabular-nums text-white ring-2 ring-card" aria-hidden="true">
                    {chatUnread.toLocaleString("id-ID")}
                  </span>
                ) : null}
              </span>
              <span className="max-w-full whitespace-nowrap text-center">Lainnya</span>
            </PopoverTrigger>
            
              <PopoverContent side="top" align="end" sideOffset={8} collisionPadding={12}
                className="z-50 flex max-h-[min(calc(100dvh-5rem),var(--available-height,calc(100dvh-5rem)))] w-[min(20rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl border border-line bg-card p-2 text-ink shadow-xl">
                <div className="flex shrink-0 items-start justify-between gap-2 px-2 pb-2 pt-1"><div className="min-w-0"><p className="text-[15px] font-semibold">Menu lainnya</p><p className="mt-0.5 text-xs text-muted">Semua menu selain bar bawah.</p></div><button type="button" aria-label="Tutup menu lainnya" onClick={() => setOpen(false)} className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink"><X className="h-4 w-4" aria-hidden="true" /></button></div><div className="relative min-h-0 flex-1"><div ref={listRef} onScroll={checkScrollHint} className="h-full space-y-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {rest.map((link) => {
                  const Icon = link.icon;
                  const active = isActive(pathname, link.to);
                  return (
                    <Link key={link.to} to={link.to} aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      title={link.label} className={"flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-[13px] transition-colors " + (active ? "border-steel/40 bg-soft font-semibold text-steel" : "border-line bg-card hover:bg-soft")}>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1 truncate">{link.label}</span>
                      {link.to === "/chat" && chatUnread > 0 ? (
                        <span className="inline-flex h-[20px] min-w-[20px] shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-unread px-1.5 text-[11px] font-semibold leading-none tabular-nums text-white ring-2 ring-card" aria-label={chatUnread.toLocaleString("id-ID") + " pesan belum dibaca"}>
                          {chatUnread.toLocaleString("id-ID")}
                        </span>
                      ) : null}
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
                    </Link>
                  );
                })}
                {isSuperAdmin ? (
                  <Link to="/pengaturan" aria-current={pathname.startsWith("/pengaturan") ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    title="Pengaturan" className={"flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-[13px] transition-colors " + (pathname.startsWith("/pengaturan") ? "border-steel/40 bg-soft font-semibold text-steel" : "border-line bg-card hover:bg-soft")}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><Settings className="h-4 w-4" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 truncate">Pengaturan</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
                  </Link>
                ) : null}
                {canCompare ? (
                  <Link to="/semua-site" aria-current={pathname.startsWith("/semua-site") ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    title="Semua site" className={"flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-[13px] transition-colors " + (pathname.startsWith("/semua-site") ? "border-steel/40 bg-soft font-semibold text-steel" : "border-line bg-card hover:bg-soft")}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><LayoutGrid className="h-4 w-4" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 truncate">Semua site</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted/60" aria-hidden="true" />
                  </Link>
                ) : null}
                </div>
                {showScrollHint ? (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-card via-card/90 to-transparent pb-1 pt-6">
                    <span className="inline-flex h-[20px] items-center gap-1 whitespace-nowrap rounded-full border border-line bg-card px-1.5 py-0 text-[11px] font-semibold leading-none text-muted shadow-sm"><ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> Gulir untuk menu lain</span>
                  </div>
                ) : null}
                </div>
              </PopoverContent>
            
          </Popover>
        </li>
      </ul>
    </nav>
  );
}
