import { popupFactWide } from "@/lib/popup-facts";
import { LoadingMark } from "@/components/app-loading";
import { Textarea } from "@/components/ui/textarea";
import { appBuild } from "@/lib/app-version";
import { refreshSiteNavigation } from "@/lib/site-navigation";
import { useCardPagination } from "@/lib/use-card-pagination";
import { filterTriggerLabel } from "@/lib/filter-label";
import { DeviceLimits } from "@/components/device-sessions";
import { getGithubBackups, dispatchGithubBackup, getGithubBackupDetail, getGithubRestoreTests, dispatchGithubRestoreTest, getDatabaseStatus } from "@/lib/github-backup-api";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RowAction } from "@/components/row-action";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { SlidersHorizontal as PageIcon, Globe2, UsersRound, Building2, ScrollText, Search, RotateCcw, DatabaseBackup, Download, Wrench, ShieldCheck, ExternalLink, Clock, ChevronRight, CheckCircle2, AlertTriangle, LoaderCircle, CircleX, Ban, MinusCircle } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Copy, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/alert";
import { Button, SegmentedControl } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AlertDialog, AlertDialogCancel, AlertDialogBody, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DialogFooter } from "@/components/ui/dialog";
import { buttonClass } from "@/lib/button-style";
import { DatePicker } from "@/components/date-picker";
import { ForbiddenPage } from "@/components/error-pages";
import { BrandLogo } from "@/components/logo-menu";
import { fitImage } from "@/lib/fit-image";
import { SelectField } from "@/components/select-field";
import { Field, FormActions, FormGrid, ListRow, Modal, SectionCard, Toolbar } from "@/components/ui";
import { Badge, BadgeGroup, RoleBadge } from "@/components/ui/badge";
import { ChatCustomBadgeChip } from "@/components/chat-custom-badge";
import { CHAT_BADGE_TONES, type ChatCustomBadge } from "@/lib/chat-badge-style";
import { UserAvatar } from "@/components/profile-editor";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { PageControls } from "@/components/ui/page-controls";
import { authErrorKind } from "@/lib/app-auth";
import { pageTitle } from "@/lib/page-title";
import { accentIssue, contrastRatio, DEFAULT_ACCENT, PAGE_BG } from "@/lib/site-rules";
import { showToast, showErrorToast } from "@/lib/toast";
import {
  changeUserEmail,
  createUser,
  createChatBadge,
  deleteChatBadge,
  deleteSite,
  deleteUser,
  getSettings,
  listAudit,
  previewResetEmail,
  resetUserPassword,
  revokeUserSessions,
  saveAsset,
  saveBranding,
  saveLoadingBranding,
  saveIconName,
  saveSessionSecurity,
  saveMaintenance,
  saveSite,
  updateUser,
  type SettingsUser,
} from "@/lib/settings-api";

type Tab = "website" | "user" | "site" | "log" | "backup";
const TABS: { value: Tab; label: string }[] = [
  { value: "website", label: "Website" },
  { value: "user", label: "Pengguna" },
  { value: "site", label: "Site" },
  { value: "log", label: "Log" },
  { value: "backup", label: "Cadangan" },
];

/** Pengaturan: super admin only. The server answers 403 to everyone else (every call re-checks). */
export const Route = createFileRoute("/_app/pengaturan")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => {
    const tab = TABS.find((t) => t.value === search.tab)?.value;
    return tab ? { tab } : {};
  },
  head: ({ matches }) => pageTitle(matches, "Pengaturan"),
  loader: async () => getSettings(),
  errorComponent: ({ error }) =>
    authErrorKind(error) === "forbidden" ? (
      <ForbiddenInline />
    ) : (
      <Alert tone="danger" title="Pengaturan tidak termuat">
        Muat ulang halaman.
      </Alert>
    ),
  component: Settings,
});

function ForbiddenInline() {
  return (
    <ForbiddenPage />
  );
}

type Data = Awaited<ReturnType<typeof getSettings>>;

function Settings() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pengaturan" });
  const tab = search.tab ?? "website";
  const tabs = [
    { id: "website" as const, title: "Website", desc: "Nama & warna", icon: Globe2 },
    { id: "user" as const, title: "Pengguna", desc: `${data.users.length} akun`, icon: UsersRound },
    { id: "site" as const, title: "Site", desc: `${data.sites.length} lokasi`, icon: Building2 },
    { id: "log" as const, title: "Log", desc: "Aktivitas", icon: ScrollText },
    { id: "backup" as const, title: "Cadangan", desc: "Cadangan & pemulihan", icon: DatabaseBackup },
  ];
  return (
    <div className="min-w-0 space-y-2">
      <PageHeader icon={PageIcon} title="Pengaturan"
        description={<>Tampilan, akun, site, dan log.</>}
        actions={<>
          <RoleBadge role="superadmin" />
        </>} />
      <Tabs value={tab} onValueChange={(value) => void navigate({ search: { tab: value as typeof tab } })}>
        <TabsList aria-label="Menu pengaturan" className="settings-tabs grid w-full min-w-0 grid-cols-6 gap-1.5 overflow-visible border-0 bg-transparent p-0 sm:grid-cols-5 [&>*]:col-span-2 [&>*:nth-child(n+4)]:col-span-3 sm:[&>*]:col-span-1 sm:[&>*:nth-child(n+4)]:col-span-1">
          {tabs.map((item, index) => {
            const Icon = item.icon;
            return (
              <TabsTrigger key={item.id} value={item.id} title={`${item.title} · ${item.desc}`}
                className={`flex h-full min-h-9 min-w-0 items-center justify-start gap-1.5 rounded-2xl border border-line bg-card px-2.5 py-1.5 text-left ui-selectable`}>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-soft text-steel"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><span className="block break-words text-xs font-semibold leading-snug">{item.title}</span><span className="hidden min-[380px]:block break-words text-[11px] leading-tight text-muted">{item.desc}</span></span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
      {tab === "website" ? <WebsiteTab data={data} /> : null}
      {tab === "user" ? <UsersTab data={data} /> : null}
      {tab === "site" ? <SitesTab data={data} /> : null}
      {tab === "log" ? <AuditTab data={data} /> : null}
      {tab === "backup" ? <BackupTab maintenance={data.maintenance} maintenanceNote={data.maintenanceNote} /> : null}
    </div>
  );
}

function BackupStatusBadge({status,restore=false}:{status:"normal"|"maintenance"|"queued"|"running"|"success"|"failure"|"cancelled"|"skipped"|"expired"|"available"|"online"|"offline"|"unconfigured";restore?:boolean}) {
  const styles = {
    normal: {tone:"history",label:"Pemeliharaan nonaktif",Icon:MinusCircle},
    maintenance: {tone:"warning",label:"Pemeliharaan aktif",Icon:Wrench},
    queued: {tone:"prepare",label:"Menunggu",Icon:Clock},
    running: {tone:"progress",label:"Berjalan",Icon:LoaderCircle},
    success: {tone:"ok",label:restore?"Lulus":"Berhasil",Icon:CheckCircle2},
    failure: {tone:"danger",label:"Gagal",Icon:CircleX},
    cancelled: {tone:"history",label:"Dibatalkan",Icon:Ban},
    skipped: {tone:"history",label:"Dilewati",Icon:MinusCircle},
    expired: {tone:"overdue",label:"Kedaluwarsa",Icon:Clock},
    available: {tone:"ok",label:"Tersedia",Icon:ShieldCheck},
    online: {tone:"ok",label:"Online",Icon:CheckCircle2},
    offline: {tone:"danger",label:"Offline",Icon:CircleX},
    unconfigured: {tone:"warning",label:"Belum terhubung",Icon:MinusCircle},
  } as const;
  const {tone,label,Icon}=styles[status];
  return <Badge tone={tone} className="shrink-0 whitespace-nowrap"><Icon aria-hidden="true" strokeWidth={2.25} className={`h-3.5 w-3.5 shrink-0 ${status==="running"?"motion-safe:animate-spin":""}`}/>{label}</Badge>;
}

function BackupTab({maintenance,maintenanceNote}:{maintenance:boolean;maintenanceNote:string}) {
  const [note,setNote]=useState(maintenanceNote);
  useEffect(()=>{setNote(maintenanceNote);},[maintenanceNote]);
  const router=useRouter();
  const [confirm,setConfirm]=useState<{kind:"maintenance";enabled:boolean}|{kind:"backup"}|{kind:"restore";id:number}|null>(null);
  const [maintenanceBusy,setMaintenanceBusy]=useState(false);
  async function toggleMaintenance(enabled:boolean){
    setMaintenanceBusy(true);
    try{await saveMaintenance({data:{enabled,note}});await router.invalidate({sync:true});showToast(enabled?"Pemeliharaan aktif.":"Pemeliharaan berakhir.");}catch{setMessage("Status pemeliharaan gagal diubah. Muat ulang untuk memeriksa.");}finally{setMaintenanceBusy(false);}
  }
  const url = "https://github.com/enggipratama/pantau-ac/actions/workflows/production-database-backup.yml";
  const [data,setData]=useState<Awaited<ReturnType<typeof getGithubBackups>> | null>(null);
  const [restore,setRestore]=useState<Awaited<ReturnType<typeof getGithubRestoreTests>>|null>(null);
  const [dbStatus,setDbStatus]=useState<Awaited<ReturnType<typeof getDatabaseStatus>>|null>(null);
  const [busy,setBusy]=useState(false);
  const [sending,setSending]=useState(false);
  const [testing,setTesting]=useState(false);
  const [submitted,setSubmitted]=useState<{at:number;previous:number[]}|null>(null);
  const isPreview=appBuild.environment!=="production";
  const [recoveryOpen,setRecoveryOpen]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [detailId,setDetailId]=useState<number|null>(null);
  const [detail,setDetail]=useState<Awaited<ReturnType<typeof getGithubBackupDetail>>|null>(null);
  const [detailError,setDetailError]=useState("");
  useEffect(()=>{
    if(detailId===null)return;
    let active=true;
    setDetail(null);setDetailError("");
    getGithubBackupDetail({data:detailId}).then(v=>{if(active)setDetail(v);}).catch(()=>{if(active)setDetailError("Detail cadangan tidak dapat dimuat.");});
    return()=>{active=false;};
  },[detailId]);
  const [page,setPage]=useState(1);
  const [perPage,setPerPage]=useState(10);
  async function load(){
    setBusy(true);setError("");
    try{const [b,r,d]=await Promise.all([getGithubBackups(),getGithubRestoreTests().catch(()=>({error:"Riwayat uji pemulihan tidak dapat dimuat.",runs:[]})),getDatabaseStatus().catch(()=>null)]);setData(b);setRestore(r);setDbStatus(d);}catch{setError("Riwayat tidak dapat dimuat.");}finally{setBusy(false);}
  }
  useEffect(()=>{void load();const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void load();},30000);return()=>window.clearInterval(timer);},[]);
  useEffect(()=>{if(!submitted)return;if(restore?.runs.some(r=>!submitted.previous.includes(r.id)&&r.event==="workflow_dispatch"&&Date.parse(r.created_at)>=submitted.at-60000)){setSubmitted(null);return;}const timer=window.setTimeout(()=>setSubmitted(null),Math.max(0,submitted.at+90000-Date.now()));return()=>window.clearTimeout(timer);},[submitted,restore]);
  const runs=data?.runs??[];
  const success=runs.filter(r=>r.conclusion==="success");
  const failed=runs.filter(r=>r.status==="completed"&&r.conclusion!=="success");
  const running=runs.some(r=>r.status!=="completed");
  const date=(v:string)=>new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",dateStyle:"medium",timeStyle:"short"}).format(new Date(v))+" WITA";
  const canTest=!isPreview&&detailId!==null&&runs.some(r=>r.id===detailId&&r.conclusion==="success")&&Boolean(detail?.artifacts?.some(a=>!a.expired&&a.name.endsWith(".dump.enc")));
  const pages=Math.max(1,Math.ceil(runs.length/perPage));
  const current=Math.min(page,pages);
  async function dispatch(){
    setSending(true);setMessage("");
    try{const result=await dispatchGithubBackup();setMessage(result.message);if(result.ok)showToast(result.message);else showErrorToast(result.message);await load();}catch{setMessage("Permintaan cadangan gagal.");showErrorToast("Permintaan cadangan gagal.");}finally{setSending(false);}
  }
  async function testRestore(id:number){
    setTesting(true);setMessage("");
    try{const result=await dispatchGithubRestoreTest({data:id});setMessage(result.message);if(result.ok){showToast(result.message);setSubmitted({at:Date.now(),previous:restore?.runs.map(r=>r.id)??[]});}else showErrorToast(result.message);setDetailId(null);await load();}catch{setMessage("Permintaan uji pemulihan gagal.");showErrorToast("Permintaan uji pemulihan gagal.");}finally{setTesting(false);}
  }
  return <Section title="Cadangan" note={isPreview?"Lingkungan uji · cadangan produksi tidak dapat diakses":"Salinan data produksi · retensi 30 hari"}>
    <div className="mb-1.5 grid min-w-0 items-center gap-2 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"><div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-2"><span className="rounded-lg bg-soft p-2 text-steel"><Wrench className="h-5 w-5"/></span><div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold">Mode pemeliharaan</h3><BackupStatusBadge status={maintenance?"maintenance":"normal"}/></div><p className="mt-0.5 text-xs text-muted">Semua site dibatasi; super admin tetap masuk.</p></div></div><Button className="w-full sm:w-auto min-w-0 shrink-0 justify-center px-3" aria-label={maintenance?"Akhiri pemeliharaan":"Aktifkan pemeliharaan"} title={maintenance?"Akhiri pemeliharaan":"Aktifkan pemeliharaan"} variant={maintenance?"primary":"dangerSoft"} disabled={maintenanceBusy} onClick={()=>setConfirm({kind:"maintenance",enabled:!maintenance})}><Wrench className="h-4 w-4 shrink-0"/>{maintenance?"Akhiri":"Aktifkan"}</Button></div>
    <div className="min-w-0 space-y-1 border-t border-line pt-1.5 xl:border-l xl:border-t-0 xl:pl-2 xl:pt-0"><Label htmlFor="maintenance-note">Catatan pemeliharaan</Label><Textarea id="maintenance-note" maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Contoh: Pembaruan sistem. Estimasi selesai pukul 22.00 WITA."/><div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><p className="min-w-0 text-xs tabular-nums text-muted">Tampil saat pemeliharaan. {note.length}/500</p>{maintenance&&<Button className="w-full sm:w-auto shrink-0 px-3" aria-label="Simpan catatan pemeliharaan" variant="secondary" loading={maintenanceBusy} disabled={note.trim()===maintenanceNote} onClick={()=>void toggleMaintenance(true)}>Simpan catatan pemeliharaan</Button>}</div></div></div>

    <div className="mb-1.5 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
      <h3 className="flex items-center gap-2 text-sm font-bold"><DatabaseBackup className="h-4 w-4 text-steel"/>Status database</h3>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">{dbStatus ? (dbStatus.failoverEnabled ? "Saat database utama bermasalah, aplikasi otomatis pindah ke Prisma cadangan." : "Perpindahan otomatis tidak aktif di lingkungan ini.") : "Memeriksa database utama dan cadangan."}</p>
      {dbStatus?<><div className={`mt-1.5 grid grid-cols-1 items-start gap-1.5 ${isPreview?"":"sm:grid-cols-2"}`}>{dbStatus.databases.filter(db=>!isPreview||db.role==="Utama").map(db=><div key={db.role} className={`flex h-auto min-w-0 flex-col gap-1 rounded-xl border bg-card px-2.5 py-1.5 ${db.active?"border-steel ring-1 ring-steel/30":"border-line opacity-90"}`}>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><p className="min-w-0 break-words text-sm font-bold">{db.role==="Utama"?(db.provider==="PGlite"?"Database uji lokal (PGlite)":isPreview?"Database pengembangan":"Database utama"):"Prisma cadangan"}</p><BadgeGroup>{db.active?<Badge tone="steel" className="whitespace-nowrap">Sedang dipakai aplikasi</Badge>:<Badge tone="history" className="whitespace-nowrap">Tidak aktif di aplikasi</Badge>}<BackupStatusBadge status={db.state}/></BadgeGroup></div>
        <p className="text-xs text-muted">{db.active?"Sumber data yang dipakai aplikasi.":db.role==="Utama"?"Aplikasi tidak sedang memakai database ini.":dbStatus.failoverEnabled?"Siaga bila database utama bermasalah.":"Perpindahan otomatis nonaktif."}</p>
        {!isPreview&&(db.role==="Cadangan"?<p className="text-xs text-muted">Sinkron mengikuti backup 03.00 WITA (02.00 WIB). {data?.sync?.conclusion==="success"&&data.sync.completedAt?`Sinkron terverifikasi: ${date(data.sync.completedAt)}`:data?.sync?.conclusion?`Sinkron terakhir: ${data.sync.conclusion==="skipped"?"dilewati":data.sync.conclusion==="failure"?"gagal":"belum terverifikasi"}`:"Waktu sinkron belum terverifikasi."}</p>:<p className="text-xs text-muted">Backup otomatis 03.00 WITA (02.00 WIB), dapat terlambat. Terakhir berhasil: {success[0]?date(success[0].updated_at):"belum tercatat"}.</p>)}
      </div>)}</div>{dbStatus.active==="standby"?<p role="alert" className="mt-1.5 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-xs font-semibold">Mode cadangan aktif{dbStatus.stickyStandby?"; catatan baru perlu digabung ke utama.":"."}</p>:null}</>:<p role="status" className="mt-2 text-xs text-muted">{busy?"Memuat status database…":"Status database belum dapat dimuat."}</p>}
    </div>
    {isPreview?<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-soft/50 px-2.5 py-2"><p className="text-xs text-muted">Cadangan, sinkron Prisma dan uji pemulihan produksi tidak tersedia di lingkungan uji.</p><Button variant="secondary" disabled={busy} onClick={()=>void load()}><RotateCcw className="size-4"/>Muat ulang</Button></div>:<>
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-4">
      {[["Pencadangan berhasil",data&&!data.error?`${success.length.toLocaleString("id-ID")} kali`:busy?"Memuat…":"—","text-ok"],["Pencadangan gagal",data&&!data.error?`${failed.length.toLocaleString("id-ID")} kali`:busy?"Memuat…":"—",failed.length?"text-danger":"text-muted"],["Pencadangan terakhir berhasil",success[0]?date(success[0].updated_at):busy?"Memuat…":"Belum ada","text-ink"],["Jadwal cadangan","Tiap hari 03.00 WITA","text-steel"]].map(([label,value,tone])=><div key={label} className="flex min-w-0 flex-col gap-0.5 bg-card px-2.5 py-1.5"><p className="text-[11px] leading-tight text-muted">{label}</p><p title={value} className={`break-words text-[13px] font-semibold leading-snug tabular-nums ${tone}`}>{value}</p></div>)}
    </div>
    <div className="mt-1.5 flex min-w-0 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center">
    <div className="min-w-0 flex-1 space-y-0.5 empty:hidden sm:empty:block">
    {running?<p role="status" className="text-xs text-muted">Pencadangan berjalan.</p>:null}
    {isPreview?<p className="text-xs text-muted">Backup, Prisma cadangan dan uji pemulihan produksi hanya dapat dibuka di produksi.</p>:null}
    {message?<p role="status" className="text-xs text-muted">{message}</p>:null}
    {error||data?.error?<p role="alert" className="text-xs text-danger">{error||data?.error}</p>:null}
    </div>
    <div className="grid grid-cols-1 gap-1.5 sm:flex sm:flex-wrap sm:justify-end [&>*]:min-w-0 max-sm:[&>*]:w-full [&>*]:justify-center">
      <Button className="min-w-0 justify-center px-3" variant="secondary" disabled={busy} onClick={()=>void load()}><RotateCcw className="h-4 w-4 shrink-0"/>Muat ulang</Button>
      {!isPreview&&<a href={url} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")+" min-w-0 justify-center gap-1.5 px-3"}><ExternalLink className="h-4 w-4 shrink-0"/>Riwayat cadangan</a>}
      {!isPreview&&<Button className="min-w-0 justify-center px-3" aria-label="Cadangkan sekarang" title="Cadangkan sekarang" variant="primary" disabled={sending||running||!data?.configured||!!data.error} loading={sending} onClick={()=>setConfirm({kind:"backup"})}><DatabaseBackup className="h-4 w-4 shrink-0"/>Cadangkan sekarang</Button>}
    </div>
    </div>
    <div className="mt-1.5 grid min-w-0 items-start gap-1.5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
    <h3 className="flex items-center gap-2 text-sm font-bold"><DatabaseBackup className="h-4 w-4 shrink-0 text-steel"/>Riwayat cadangan</h3>
    <p className="mt-0.5 text-xs text-muted">Maks. 100 cadangan terakhir</p>
    {runs[0]?.status==="completed"&&runs[0].conclusion!=="success"?<p role="alert" className="mt-2 text-xs font-semibold text-danger">Pencadangan terakhir gagal.</p>:null}
    <div className="mt-1.5 grid min-w-0 grid-cols-1 items-start gap-1.5 sm:grid-cols-2">
      {runs.slice((current-1)*perPage,current*perPage).map(r=><button type="button" key={r.id} aria-haspopup="dialog" aria-label={`Lihat detail cadangan ${date(r.created_at)}`} onClick={()=>{setDetail(null);setDetailError("");setDetailId(r.id);}} className="grid min-h-10 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 rounded-lg border border-line bg-card px-2 py-1.5 text-left transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-steel">
        <span title={date(r.created_at)} className="min-w-0 break-words text-xs font-semibold leading-snug tabular-nums">{date(r.created_at)}</span>
        <span className="row-span-2 flex items-center gap-1"><BackupStatusBadge status={r.status==="completed"?(r.conclusion==="success"?"success":r.conclusion==="cancelled"?"cancelled":r.conclusion==="skipped"?"skipped":"failure"):r.status==="in_progress"?"running":"queued"}/><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true"/></span>
        <span className="min-w-0 break-words text-xs text-muted">{r.event==="schedule"?"Otomatis":r.event==="workflow_dispatch"?"Manual":r.event}{r.status==="completed"?" · "+Math.max(0,Math.round((Date.parse(r.updated_at)-Date.parse(r.run_started_at||r.created_at))/1000))+" detik":""}</span>
      </button>)}
      {!runs.length?<p className="col-span-full rounded-lg border border-line bg-card p-2.5 text-xs text-muted">{busy?"Memuat…":error||data?.error?"Riwayat belum tersedia.":"Belum ada riwayat cadangan."}</p>:null}
    </div>
    <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5"><p className="text-xs tabular-nums text-muted" aria-live="polite">{!data&&busy?"Memuat riwayat cadangan…":`${runs.length.toLocaleString("id-ID")} riwayat cadangan dimuat`}</p>{pages>1&&<PageControls page={current} pageCount={pages} perPage={perPage} sizes={[10,20,50]} noun="Cadangan" onPage={setPage} onPerPage={n=>{setPerPage(n);setPage(1);}}/>}</div>
    </div>
    <div className="grid min-w-0 content-start gap-1.5">
    <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
      <h3 className="flex items-center gap-2 text-sm font-bold"><ShieldCheck className="h-4 w-4 text-steel"/>Uji pemulihan</h3>
      <p className="mt-1 text-xs text-muted">Senin 05.00 WITA · Database sementara.</p>
      {submitted?<div role="status" className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-card px-2.5 py-1.5"><BackupStatusBadge status="queued"/><p className="text-xs text-muted">Permintaan diterima.</p></div>:null}
      {restore?.error?<p role="alert" className="mt-2 text-xs text-danger">{restore.error}</p>:null}
      {restore?.runs[0]?.status==="completed"&&restore.runs[0].conclusion!=="success"?<p role="alert" className="mt-2 text-xs font-semibold text-danger">Uji pemulihan terakhir gagal.</p>:null}
      <div className="mt-1.5 divide-y divide-line">
      {restore?.runs.slice(0,5).map(r=><div key={r.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 py-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span title={date(r.created_at)} className="min-w-0 break-words text-xs font-semibold leading-snug tabular-nums">{date(r.created_at)}</span>
          <span className="min-w-0 break-words text-xs text-muted">{r.event==="schedule"?"Otomatis":r.event==="workflow_dispatch"?"Manual":r.event}</span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-0.5">
          <BackupStatusBadge status={r.status==="completed"?(r.conclusion==="success"?"success":r.conclusion==="cancelled"?"cancelled":r.conclusion==="skipped"?"skipped":"failure"):r.status==="in_progress"?"running":"queued"} restore/>
          <a className="inline-flex min-h-6 items-center justify-end whitespace-nowrap text-xs font-semibold text-steel hover:underline" href={`https://github.com/enggipratama/pantau-ac/actions/runs/${r.id}`} target="_blank" rel="noopener noreferrer">Lihat detail</a>
        </div>
      </div>)}
      {!restore?.runs.length&&!restore?.error?<p className="py-2 text-xs text-muted">{busy?"Memuat…":"Belum ada hasil uji pemulihan."}</p>:null}
      </div>
    </div>
    <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
      <h3 className="flex items-center gap-2 text-sm font-bold"><AlertTriangle className="h-4 w-4 text-steel"/>Pemulihan bencana</h3>
      <p className="my-1.5 text-xs text-muted">Lewat prosedur darurat pengelola.</p>
      <Button aria-label="Panduan pemulihan data" variant="secondary" className="w-full justify-center px-3 sm:w-auto" onClick={()=>setRecoveryOpen(true)}>Panduan pemulihan data</Button>
    </div>
    </div>
    </div>
    <Modal open={recoveryOpen} title="Prosedur pemulihan data" onClose={()=>setRecoveryOpen(false)}>
      <div className="space-y-2">
        {[
          ["Pilih & uji arsip","Pilih cadangan yang sesuai, lalu jalankan uji pemulihan."],
          ["Verifikasi data","Periksa data dan fungsi aplikasi di lingkungan terisolasi."],
          ["Siapkan pemeliharaan","Hentikan penulisan data, termasuk oleh super admin, dan cadangkan data utama terkini."],
          ["Pulihkan data","Pulihkan ke tempat data baru melalui pengelola."],
          ["Validasi & alihkan","Verifikasi ulang, autentikasi, setujui pengalihan koneksi dan simpan branch lama untuk pengembalian."],
          ["Catat hasil","Dokumentasikan tindakan dan hasil pada audit operasional."]
        ].map(([title,desc],i)=><div key={title} className="flex items-start gap-2 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-soft text-xs font-bold text-steel">{i+1}</span><div className="min-w-0"><h3 className="text-xs font-semibold">{title}</h3><p className="mt-0.5 text-xs leading-relaxed text-muted">{desc}</p></div></div>)}
        <Alert tone="warning" title="Panduan manual">Tidak mengubah data atau sambungan website.</Alert>
      </div>
    </Modal>
    <Modal open={detailId!==null} title="Detail cadangan" onClose={()=>setDetailId(null)}>
      {detailError?<p role="alert" className="text-xs text-danger">{detailError}</p>:!detail?<div role="status" className="space-y-2 py-2"><div className="h-4 w-32 animate-pulse rounded bg-soft"/><div className="h-14 animate-pulse rounded-lg bg-soft"/><p className="text-xs text-muted">Memuat detail cadangan…</p></div>:<div className="space-y-2">
        <h3 className="text-sm font-semibold">Arsip terenkripsi</h3>
        {detail.artifacts===null?<p className="text-xs text-muted">Arsip tidak tersedia.</p>:detail.artifacts.length===0?<p className="text-xs text-muted">0 arsip.</p>:detail.artifacts.map(a=><div key={a.id} className="rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><p className="text-xs font-medium leading-relaxed [overflow-wrap:anywhere]">{a.name}</p><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted">{(a.size/1048576).toFixed(2)} MiB</p><BackupStatusBadge status={a.expired?"expired":"available"}/></div></div>)}
        <h3 className="text-sm font-semibold">Langkah gagal</h3>
        {detail.failures===null?<p className="text-xs text-muted">Langkah tidak tersedia.</p>:detail.failures.length?detail.failures.map((v,i)=><p key={i} className="text-xs text-danger">{v}</p>):<p className="text-xs text-muted">0 langkah gagal.</p>}
      </div>}
      <FormActions className="mt-1.5">
      <a aria-label="Lihat detail dan unduh arsip cadangan" title="Lihat detail dan unduh arsip cadangan" className={buttonClass("secondary")+" min-w-0 justify-center gap-2"} href={`https://github.com/enggipratama/pantau-ac/actions/runs/${detailId}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4 shrink-0"/>Log dan unduh arsip</a>
      {canTest&&detailId!==null?<Button className="min-w-0" aria-label="Uji pemulihan arsip ini" title="Uji pemulihan arsip ini" variant="primary" disabled={testing||!!submitted||restore?.runs.some(r=>r.status!=="completed")} onClick={()=>{setConfirm({kind:"restore",id:detailId});setDetailId(null);}}><ShieldCheck className="h-4 w-4 shrink-0"/>Uji pemulihan arsip</Button>:null}
      </FormActions>
    </Modal>
    </>}
    <ConfirmDialog open={confirm!==null} onOpenChange={open=>{if(!open)setConfirm(null);}}
      title={confirm?.kind==="maintenance"?(confirm.enabled?"Aktifkan pemeliharaan?":"Akhiri pemeliharaan?"):confirm?.kind==="restore"?"Uji pemulihan arsip?":"Jalankan pencadangan?"}
      description={confirm?.kind==="maintenance"?(confirm.enabled?"Akses semua site dihentikan, kecuali super admin.":"Akses semua pengguna dibuka lagi."):confirm?.kind==="restore"?"Ke data sementara; utama tidak berubah.":"Dicadangkan + terenkripsi; data tidak diubah."}
      confirmLabel={confirm?.kind==="maintenance"?(confirm.enabled?"Aktifkan":"Akhiri"):confirm?.kind==="restore"?"Uji pemulihan":"Cadangkan sekarang"}
      tone={confirm?.kind==="maintenance"&&confirm.enabled?"danger":"primary"} busy={maintenanceBusy||sending||testing} loadingText="Memproses…"
      onConfirm={()=>{if(!confirm)return;const action=confirm;void (async()=>{try{if(action.kind==="maintenance")await toggleMaintenance(action.enabled);else if(action.kind==="backup")await dispatch();else await testRestore(action.id);}finally{setConfirm(null);}})();}}/>
    {!isPreview&&<p className="mt-1.5 text-xs text-muted">Jadwal bisa terlambat beberapa menit.</p>}
  </Section>;
}

function Section({ title, note, children, action }: { title: string; note?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <SectionCard title={title} description={note} actions={action} className="h-auto">
      {children}
    </SectionCard>
  );
}

const failText = (err: unknown) => (authErrorKind(err) === "forbidden" ? "Khusus super admin." : "Tidak tersimpan. Coba lagi.");

/* ------------------------------------------------------------------ Website */

function WebsiteTab({ data }: { data: Data }) {
  const router = useRouter();
  const b = data.branding;
  const [name, setName] = useState(b.name);
  const [subtitle, setSubtitle] = useState(b.subtitle);
  const [accent, setAccent] = useState(b.accent ?? "");
  const [footer, setFooter] = useState(b.footer);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const issue = accent ? accentIssue(accent) : null;

  async function save() {
    setBusy(true);
    setMessage(null);
    const result = await saveBranding({ data: { name, subtitle, accent, footer } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    await router.invalidate({sync:true});
    showToast("Tampilan web tersimpan.");
  }

  return (
    <BentoGrid layout="split" className="settings-website">
      <div className="settings-website-column flex min-w-0 flex-col gap-2">
      <Section title="Nama & warna">
        <div className="space-y-2">
          <FormGrid className="website-identity-fields">
          <Field label="Nama web">
            <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Subjudul web">
            <Input value={subtitle} maxLength={100} placeholder="Monitoring part AC" onChange={(e) => setSubtitle(e.target.value)} />
          </Field>
          <div className="website-accent-grid min-w-0 col-span-full">
            <div className="min-w-0">
              <span className="mb-1 block text-[13px] font-medium text-ink">Warna aksen</span>
              <div className="website-color-controls grid min-w-0 items-center gap-1.5">
                <input type="color" aria-label="Pilih warna aksen" className="h-9 w-full min-w-0 cursor-pointer rounded-lg border border-field bg-card p-1 md:h-8"
                  value={/^#[0-9a-f]{6}$/i.test(accent)?accent:DEFAULT_ACCENT} onChange={e=>setAccent(e.target.value)}/>
                <Input aria-label="Kode warna aksen" placeholder={DEFAULT_ACCENT} value={accent} maxLength={7} onChange={e=>setAccent(e.target.value.trim())} className="min-w-0 font-mono"/>
                {accent?<Button variant="secondary" className="min-w-0 px-2" aria-label="Pakai warna bawaan" onClick={()=>setAccent("")}>Bawaan</Button>:null}
              </div>
              {accent&&/^#[0-9a-f]{6}$/i.test(accent)?<p className={`mt-1 text-[11px] leading-snug ${issue?"text-danger":"text-ok"}`}>Kontras putih {contrastRatio(accent,"#ffffff").toFixed(1)}:1 · latar {contrastRatio(accent,PAGE_BG).toFixed(1)}:1 (min. 4,5)</p>:null}
            </div>
            <div className="min-w-0">
              <span className="mb-1 block text-[13px] font-medium text-ink">Pratinjau header</span>
              <div className="website-header-preview flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-white" style={{background:accent&&!issue?accent:"var(--color-steel)"}}>
                <span className="shrink-0"><BrandLogo logo={b.logo} name={name||"Nama web"} size="sm"/></span>
                <span className="min-w-0 flex-1 leading-tight"><span className="block truncate" title={name}>{name||"Nama web"}</span><span className="block truncate text-[11px] font-normal text-white/80" title={subtitle}>{subtitle||"Subjudul web"}</span></span>
              </div>
            </div>
          </div>
          <div className="website-footer-field min-w-0 col-span-full"><Field label="Teks footer website">
            <Input value={footer} maxLength={200} onChange={(e) => setFooter(e.target.value)} />
          </Field></div>
          </FormGrid>
          {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
          <FormActions>
            <Button variant="primary" className="px-3" aria-label="Simpan tampilan web" loading={busy} disabled={Boolean(issue) || !name.trim() || !subtitle.trim()} onClick={() => void save()}>
              Simpan tampilan
            </Button>
          </FormActions>
        </div>
      </Section>
        <Section title="Logo dan ikon website"><div className="divide-y divide-line"><AssetEditor kind="logo" current={b.logo} /><AssetEditor kind="favicon" current={b.favicon} /><IconNameEditor name={b.shortName}/></div></Section>
        <EmailPreview />
      </div>
      <div className="settings-website-column flex min-w-0 flex-col gap-2">
        <LoadingBrandEditor title={b.loadingTitle} subtitle={b.loadingSubtitle}/>
        <SessionSecurity data={data}/>
        <DeviceLimits/>
      </div>
    </BentoGrid>
  );
}

function LoadingBrandEditor({title,subtitle}:{title:string;subtitle:string}){
  const router=useRouter();
  const [draftTitle,setTitle]=useState(title),[draftSubtitle,setSubtitle]=useState(subtitle);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState<string|null>(null);
  async function save(){
    if(busy||!draftTitle.trim())return;
    setBusy(true);setMessage(null);
    try{
      await saveLoadingBranding({data:{title:draftTitle,subtitle:draftSubtitle}});
      await router.invalidate({sync:true});
      showToast("Loading screen tersimpan.");
    }catch(err){setMessage(failText(err));}finally{setBusy(false);}
  }
  return <Section title="Loading Screen">
    <div className="space-y-2">
      <div className="website-loading-grid grid min-w-0 items-start gap-2">
        <div className="min-w-0 space-y-2">
          <Field label="Judul loading"><Input value={draftTitle} maxLength={40} onChange={e=>setTitle(e.target.value)}/></Field>
          <Field label="Subjudul loading"><Input value={draftSubtitle} maxLength={100} placeholder="Opsional" onChange={e=>setSubtitle(e.target.value)}/></Field>
        </div>
        <div className="website-loading-preview min-w-0 rounded-lg border border-line bg-bg px-2.5 py-2 text-steel" title={`${draftTitle.trim()} · ${draftSubtitle.trim()}`}>
          <p className="mb-1 text-[11px] text-muted">Pratinjau</p>
          <div className="min-w-0 overflow-y-auto overscroll-contain"><LoadingMark title={draftTitle.trim()||"Judul loading"} subtitle={draftSubtitle.trim()} preview/></div>
        </div>
      </div>
      {message?<Alert tone="danger" title="Belum tersimpan">{message}</Alert>:null}
      <FormActions><Button variant="primary" loading={busy} disabled={!draftTitle.trim()||(draftTitle.trim()===title&&draftSubtitle.trim()===subtitle)} onClick={()=>void save()}>Simpan loading screen</Button></FormActions>
    </div>
  </Section>;
}

function IconNameEditor({name}:{name:string}){
  const router=useRouter();
  const [draft,setDraft]=useState(name),[busy,setBusy]=useState(false),[message,setMessage]=useState<string|null>(null);
  async function save(){
    if(busy||!draft.trim())return;
    setBusy(true);setMessage(null);
    try{
      await saveIconName({data:{shortName:draft}});
      await router.invalidate({sync:true});
      showToast("Nama ikon HP tersimpan.");
    }catch(err){setMessage(failText(err));}finally{setBusy(false);}
  }
  return <div className="space-y-1.5 pt-2">
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
      <Field label="Nama ikon HP"><Input maxLength={12} value={draft} onChange={e=>setDraft(e.target.value)}/></Field>
      <Button variant="secondary" loading={busy} disabled={!draft.trim()||draft.trim()===name} onClick={()=>void save()}>Simpan</Button>
    </div>
    <p className="text-xs text-muted">Nama saat dipasang di layar utama HP (maks. 12 karakter).</p>
    {message?<Alert tone="danger" title="Belum tersimpan">{message}</Alert>:null}
  </div>;
}

function AssetEditor({ kind, current }: { kind: "logo" | "favicon"; current: string | null }) {
  const router = useRouter();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const label = kind === "logo" ? "Logo" : "Favicon";
  const shown = draft ?? current ?? `/api/brand/${kind}`;

  async function pick(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    try {
      setDraft(await fitImage(file, kind === "logo" ? 512 : 64));
    } catch {
      setMessage("Gambar tidak bisa dipakai. Pilih PNG, JPG, atau WebP.");
    }
  }

  async function save(dataUrl: string | null) {
    setBusy(true);
    setMessage(null);
    const result = await saveAsset({ data: { kind, dataUrl } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setDraft(null);
    await router.invalidate({sync:true});
    showToast(`${label} tersimpan.`);
  }

  return (
    <div className="asset-editor py-2 first:pt-0 last:pb-0">
      <div className="website-asset-row grid min-w-0 items-center gap-1.5">
      <div className="shrink-0">
        {kind === "logo" ? (
          <BrandLogo logo={shown} name={label} size="lg" />
        ) : (
          <span className="inline-flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border border-black/10 bg-white p-1.5">
            <img src={shown} alt={`${label} sekarang`} className="h-full w-auto max-h-full max-w-full object-contain" />
          </span>
        )}
      </div>
      <div className="min-w-0"><p className="text-[13px] font-semibold text-ink">{label}</p><p className="text-xs text-muted">{kind==="logo"?"PNG/JPG/WebP · maks. 256 KB":"PNG persegi · maks. 64 KB"}</p></div>
      <div className="website-asset-actions grid min-w-0 items-center gap-1.5">
        <label className={buttonClass("secondary")+" min-w-0 cursor-pointer justify-center px-2"}>
          Pilih {label.toLowerCase()}
          <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={`Pilih file ${label.toLowerCase()}`} className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {draft ? (
          <Button variant="primary" className="min-w-0 px-2" aria-label={`Simpan ${label.toLowerCase()}`} loading={busy} onClick={() => void save(draft)}>
            Simpan {label.toLowerCase()}
          </Button>
        ) : current ? (
          <Button variant="secondary" className="min-w-0 px-2" aria-label={`Pakai ${label.toLowerCase()} bawaan`} loading={busy} onClick={() => void save(null)}>
            Pakai bawaan
          </Button>
        ) : null}
      </div></div>
      {message ? <Alert tone="danger" title={`${label} belum berubah`} className="mt-2">{message}</Alert> : null}
    </div>
  );
}

function EmailPreview() {
  const [mail, setMail] = useState<{ subject: string; html: string } | null>(null);
  useEffect(() => {
    let alive = true;
    previewResetEmail()
      .then((m) => alive && setMail(m))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return (
    <Section title="Pratinjau email reset">
      {mail ? (
        <details className="group">
          <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-[13px] font-semibold text-steel [&::-webkit-details-marker]:hidden"><span className="min-w-0 line-clamp-2 break-words" title={mail.subject.replace(/\s*\[[0-9A-Fa-f-]{8,}\]\s*$/, "")}>Subjek: {mail.subject.replace(/\s*\[[0-9A-Fa-f-]{8,}\]\s*$/, "")}</span><span className="shrink-0 text-xs font-medium text-muted group-open:hidden">Lihat</span><span className="hidden shrink-0 text-xs font-medium text-muted group-open:inline">Tutup</span></summary>
          <iframe title="Pratinjau email reset" srcDoc={mail.html} sandbox="" className="mt-1.5 h-64 w-full rounded-xl border border-line bg-white" />
        </details>
      ) : (
        <p className="text-sm text-muted">Memuat…</p>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ Users */

type Access = "site" | "viewer_all" | "superadmin";
type SiteGrant = "" | "admin" | "viewer";

const ACCESS_OPTIONS: { value: Access; label: string }[] = [
  { value: "site", label: "Per site" },
  { value: "viewer_all", label: "Semua site" },
  { value: "superadmin", label: "Super admin" },
];

function roleSummary(u: SettingsUser, sites: Data["sites"]): string {
  if (u.globalRole === "superadmin") return "Super admin";
  if (u.globalRole === "viewer_all") return "Lihat semua site";
  if (!u.grants.length) return "Belum ada akses";
  return u.grants.map((g) => `${sites.find((s) => s.kode === g.site)?.nama ?? g.site}: ${g.role === "admin" ? "Admin site" : "Lihat saja"}`).join(", ");
}

function UsersTab({ data }: { data: Data }) {
  const [query, setQuery] = useState("");
  const [site, setSite] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<SettingsUser | "new" | null>(null);
  const [detail, setDetail] = useState<SettingsUser | null>(null);
  const [page, setPage] = useState(1);
  const {gridRef,perPage,setPerPage,sizes} = useCardPagination([10,20,50],setPage);
  const users = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.users.filter((u) => {
      if (q && !`${u.name} ${u.email}`.toLowerCase().includes(q)) return false;
      if (status === "aktif" && !u.aktif) return false;
      if (status === "nonaktif" && u.aktif) return false;
      if (site && u.globalRole === null && !u.grants.some((g) => g.site === site)) return false;
      if (role === "superadmin" && u.globalRole !== "superadmin") return false;
      if (role === "viewer_all" && u.globalRole !== "viewer_all") return false;
      if ((role === "admin" || role === "viewer") && !u.grants.some((g) => g.role === role && (!site || g.site === site))) return false;
      return true;
    });
  }, [data.users, query, site, role, status]);
  const pageCount = Math.max(1, Math.ceil(users.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * perPage;
  const visibleUsers = users.slice(start, start + perPage);
  const resetPage = () => setPage(1);

  return (
    <Section
      title="Pengguna"
      note="Peran per site."
    >
      <Toolbar
        className="mb-1.5 rounded-2xl border border-line bg-soft/50 p-2.5 sm:p-3"
        search={
          <label className="relative block min-w-0">
            <span className="sr-only">Cari pengguna</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input className="w-full pl-9" placeholder="Cari nama atau email" value={query} onChange={(e) => { setQuery(e.target.value); resetPage(); }} />
          </label>
        }
        filters={<>
        <SelectField className="min-w-0 flex-1" label="Site" hideLabel value={site} onChange={(value) => { setSite(value); resetPage(); }} options={[{ value: "", label: "Semua site" }, ...data.sites.map((s) => ({ value: s.kode, label: s.nama }))]} />
        <SelectField
          className="min-w-0 flex-1"
          label="Peran"
          hideLabel
          value={role}
          onChange={(value) => { setRole(value); resetPage(); }}
          options={[
            { value: "", label: "Semua peran" },
            { value: "superadmin", label: "Super admin" },
            { value: "admin", label: "Admin site" },
            { value: "viewer", label: "Lihat saja" },
            { value: "viewer_all", label: "Lihat saja semua site" },
          ]}
        />
        <SelectField
          className="min-w-0 flex-1"
          label="Status akun"
          hideLabel
          value={status}
          onChange={(value) => { setStatus(value); resetPage(); }}
          options={[
            { value: "", label: "Semua status" },
            { value: "aktif", label: "Aktif" },
            { value: "nonaktif", label: "Nonaktif" },
          ]}
        />
        </>}
        actions={<>
          {query||site||role||status?<Button variant="secondary" aria-label="Atur ulang filter pengguna" title="Atur ulang filter" onClick={()=>{setQuery("");setSite("");setRole("");setStatus("");resetPage();}}><RotateCcw className="size-4 shrink-0"/>Atur ulang</Button>:null}
          <Button variant="primary" className="px-3" aria-label="Tambah pengguna" title="Tambah pengguna" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Tambah pengguna
          </Button>
        </>}
      />

      <p className="mb-1.5 text-xs tabular-nums text-muted">{users.length.toLocaleString("id-ID")} pengguna</p>
      {users.length ? (
        <ul ref={gridRef} className="settings-collection">
          {visibleUsers.map((u) => (
            <li key={u.id} className="min-w-0">
              <Card className="relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl p-0 transition-colors ui-interactive focus-within:border-steel sm:p-0">
                <button type="button" aria-haspopup="dialog" aria-label={`Lihat detail pengguna ${u.name}`} onClick={() => setDetail(u)}
                  className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
                <ChevronRight className="pointer-events-none absolute right-2 top-2.5 z-[1] size-4 text-muted" aria-hidden="true" />
                <div className="pointer-events-none relative z-[1] flex min-w-0 items-start gap-2 px-2.5 pr-7 pt-2.5 sm:px-3 sm:pt-3">
                  <UserAvatar name={u.username ?? u.name} image={u.image} size="sm"/>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold leading-snug text-ink" title={u.name}>
                      {u.name} {u.id === data.me ? <span className="text-xs font-normal text-muted">(Anda)</span> : null}
                    </p>
                    <p className="truncate text-xs font-semibold text-steel" title={u.username || "belum diatur"}>@{u.username || "belum diatur"}</p>
                    <p className="truncate text-xs leading-snug text-muted" title={u.email}>{u.email}</p>
                  </div>
                  {u.aktif ? <Badge tone={(!u.globalRole&&!u.grants.some(g=>data.sites.some(s=>s.kode===g.site&&s.aktif)))||u.mustChangePassword?"warning":"ok"} className="shrink-0 whitespace-nowrap" title="Status akun, bukan kehadiran atau izin site">Akun aktif</Badge> : <Badge tone="history" className="shrink-0 whitespace-nowrap">Akun nonaktif</Badge>}
                </div>
                <dl className="pointer-events-none relative z-[1] mx-2.5 mt-1.5 grid grid-cols-2 gap-1.5 sm:mx-3">
                  <div className="fact-tile col-span-2">
                    <dt>Akses</dt>
                    <dd className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5" title={roleSummary(u, data.sites)}>
                      {u.globalRole ? <RoleBadge role={u.globalRole} /> : u.grants.length ? u.grants.slice(0,1).map((g) => (
                        <span key={g.site} className="inline-flex min-w-0 items-center gap-1.5">
                          <span className="max-w-28 truncate text-xs font-semibold text-ink" title={data.sites.find((site) => site.kode === g.site)?.nama ?? g.site}>{data.sites.find((site) => site.kode === g.site)?.nama ?? g.site}</span>
                          <RoleBadge role={g.role} />
                        </span>
                      )) : <Badge tone="warning" className="whitespace-nowrap">Belum ada akses</Badge>}
                      {u.grants.length>1&&!u.globalRole?<span className="shrink-0 text-[11px] text-muted">+{u.grants.length-1} site</span>:null}
                    </dd>
                  </div>
                  <div className="fact-tile"><dt className="truncate" title="Sesi login yang belum kedaluwarsa; bukan pengguna sedang online">Sesi login</dt><dd>{u.sessions} sesi</dd>
                  </div>
                  <div className="fact-tile"><dt className="truncate">Label chat</dt><dd>{u.badgeIds.length} label</dd>
                  </div>
                </dl>
                {(u.mustChangePassword || u.badgeIds.length > 0) ? (
                  <div className="pointer-events-none relative z-[1] mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5 px-2.5">
                    {u.mustChangePassword ? <Badge tone="warning" className="whitespace-nowrap" title="Wajib ganti kata sandi">Ganti sandi</Badge> : null}
                    {u.badgeIds.map((id) => { const badge = data.customBadges.find((b) => b.id === id); return badge ? <ChatCustomBadgeChip key={id} badge={badge} /> : null; })}
                  </div>
                ) : null}
                <div className="settings-card-spacer h-2 shrink-0" aria-hidden="true" />
              </Card>
            </li>
          ))}
        </ul>
      ) : <div className="rounded-2xl border border-dashed border-line bg-card p-2.5 text-center text-sm text-muted sm:p-3">0 pengguna sesuai filter.</div>}
      {(pageCount>1 || users.length>sizes[0] || perPage!==sizes[0]) ? <div className="mt-1.5 flex min-w-0 flex-col gap-1.5 rounded-2xl border border-line bg-card p-2.5 sm:flex-row sm:p-3 sm:items-center sm:justify-between">
        <p className="text-xs tabular-nums text-muted">{users.length ? start + 1 : 0}–{Math.min(start + perPage, users.length)} dari {users.length} pengguna</p>
        <PageControls page={currentPage} pageCount={pageCount} perPage={perPage}
          onPage={setPage} onPerPage={(value) => { setPerPage(value); setPage(1); }}
          sizes={sizes} noun="Pengguna" />
      </div> : null}
      <Modal open={detail !== null} title={detail ? `Detail pengguna · ${detail.name}` : "Detail pengguna"}
        description={detail ? detail.email : undefined} onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-2">
            <dl className="summary-facts-grid gap-1.5 text-sm">
              {([
                ["Nama", detail.name],
                ["Username", detail.username ? `@${detail.username}` : "Belum diatur"],
                ["Email", detail.email],
                ["Status akun", detail.aktif ? "Aktif" : "Nonaktif"],
                ["Akses", roleSummary(detail, data.sites)],
                ["Sesi login belum kedaluwarsa", `${detail.sessions} sesi`],
                ["Label chat", `${detail.badgeIds.length} label`],
                ["Kata sandi", detail.mustChangePassword ? "Wajib ganti sebelum akses data" : detail.hasPassword?"Sudah diatur":"Belum diatur"],
              ] as [string, string][]).map(([label, value]) => (
                <div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="fact-tile">
                  <dt className="truncate">{label}</dt>
                  <dd className="detail-value" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd>
                </div>
              ))}
            </dl>
            <DialogFooter>
              <RowAction kind="edit" aria-haspopup="dialog" aria-label={`Ubah pengguna ${detail.name}`}
                onClick={() => { const user = detail; setDetail(null); setEditing(user); }} />
            </DialogFooter>
          </div>
        ) : null}
      </Modal>
      {editing ? <UserModal key={editing === "new" ? "new" : editing.id} data={data} user={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </Section>
  );
}


function UserModal({ data, user, onClose }: { data: Data; user: SettingsUser | null; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? user?.email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/^[^a-z]+/, "user").slice(0, 30) ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [aktif, setAktif] = useState<"ya" | "tidak">(user?.aktif === false ? "tidak" : "ya");
  const [access, setAccess] = useState<Access>(user?.globalRole ?? "site");
  const [grants, setGrants] = useState<Record<string, SiteGrant>>(() => Object.fromEntries((user?.grants ?? []).map((g) => [g.site, g.role])));
  const [badgeIds, setBadgeIds] = useState<number[]>(user?.badgeIds ?? []);
  const [badgeCatalog, setBadgeCatalog] = useState<ChatCustomBadge[]>(data.customBadges);
  const [newBadgeLabel, setNewBadgeLabel] = useState("");
  const [newBadgeTone, setNewBadgeTone] = useState<ChatCustomBadge["tone"]>("steel");
  const [badgeBusy, setBadgeBusy] = useState(false);
  const [pendingBadgeDelete, setPendingBadgeDelete] = useState<ChatCustomBadge | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "save" | "reset" | "revoke">(null);
  const [dialog, setDialog] = useState<null | "email" | "delete">(null);
  const lastSuperAdmin = user?.globalRole === "superadmin" && user.aktif && data.users.filter((u) => u.globalRole === "superadmin" && u.aktif).length <= 1;
  const deleteBlock = !user ? null : user.id === data.me ? "Tidak bisa menghapus akun sendiri." : lastSuperAdmin ? "Super admin terakhir tidak bisa dihapus." : null;

  const grantList = Object.entries(grants)
    .filter(([, role]) => role)
    .map(([site, role]) => ({ site, role: role as "admin" | "viewer" }));
  const globalRole = access === "site" ? null : access;
  const aksesChanged = aktif !== (user?.aktif === false ? "tidak" : "ya") || access !== (user?.globalRole ?? "site") || JSON.stringify(grants)!==JSON.stringify(Object.fromEntries((user?.grants??[]).map(g=>[g.site,g.role]))) || JSON.stringify(badgeIds)!==JSON.stringify(user?.badgeIds??[]);
  const losing =
    user &&
    ((user.aktif && aktif === "tidak") ||
      (user.globalRole !== null && globalRole !== user.globalRole) ||
      user.grants.some((g) => grants[g.site] !== g.role));

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      if (!user) {
        const result = await createUser({ data: { name, username, email, globalRole, grants: grantList, badgeIds } });
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        await router.invalidate({sync:true});
        if (result.tempPassword) setSecret(result.tempPassword);
        else {
          showToast("User dibuat.");
          onClose();
        }
        return;
      }
      const result = await updateUser({ data: { id: user.id, name, username, globalRole, aktif: aktif === "ya", grants: grantList, badgeIds } });
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      await router.invalidate({sync:true});
      showToast("Akses tersimpan. Berlaku di permintaan berikutnya.");
      onClose();
    } catch (err) {
      setMessage(failText(err));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  async function createBadgeInline() {
    if (!newBadgeLabel.trim() || badgeBusy) return;
    setBadgeBusy(true); setMessage(null);
    try {
      const result = await createChatBadge({ data: { label: newBadgeLabel.trim(), tone: newBadgeTone } });
      if (!result.ok) { setMessage(result.message); return; }
      const latest = await getSettings();
      setBadgeCatalog(latest.customBadges);
      const created = latest.customBadges.find((b) => b.label.toLocaleLowerCase("id-ID") === newBadgeLabel.trim().toLocaleLowerCase("id-ID"));
      if (created && badgeIds.length < 2) setBadgeIds((current) => current.includes(created.id) ? current : [...current, created.id]);
      setNewBadgeLabel(""); await router.invalidate({sync:true}); showToast("Label chat kustom berhasil dibuat.");
    } catch (err) { setMessage(failText(err)); } finally { setBadgeBusy(false); }
  }

  async function deleteBadgeInline() {
    if (!pendingBadgeDelete || badgeBusy) return;
    setBadgeBusy(true); setMessage(null);
    try {
      const result = await deleteChatBadge({ data: { id: pendingBadgeDelete.id } });
      if (!result.ok) { setMessage(result.message); return; }
      setBadgeIds((current) => current.filter((id) => id !== pendingBadgeDelete.id));
      setBadgeCatalog((current) => current.filter((b) => b.id !== pendingBadgeDelete.id));
      setPendingBadgeDelete(null); await router.invalidate({sync:true}); showToast("Label chat dihapus dari semua pengguna.");
    } catch (err) { setMessage(failText(err)); } finally { setBadgeBusy(false); }
  }

  async function reset(via: "temp" | "email") {
    if (!user) return;
    setBusy(true);
    setMessage(null);
    const result = await resetUserPassword({ data: { id: user.id, via } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setBusy(false);
    setConfirm(null);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    await router.invalidate({sync:true});
    if (result.tempPassword) setSecret(result.tempPassword);
    else showToast("Tautan reset dikirim ke email user.");
  }

  async function revoke() {
    if (!user) return;
    setBusy(true);
    await revokeUserSessions({ data: { id: user.id } }).catch(() => undefined);
    setBusy(false);
    setConfirm(null);
    await router.invalidate({sync:true});
    showToast("Semua sesi user dicabut.");
  }

  if (secret) {
    return (
      <Modal open title="Kata sandi sementara" onClose={onClose}>
        <div className="space-y-2">
          <Alert tone="warning" title="Ditampilkan sekali saja">
            Berikan ke {email || user?.email} lewat jalur aman. Setelah ditutup, kata sandi ini tidak bisa dilihat lagi. User wajib menggantinya saat masuk.
          </Alert>
          <code className="block min-w-0 rounded-xl border border-field bg-soft/50 px-2.5 py-1.5 font-mono text-base break-all" data-testid="temp-password">
            {secret}
          </code>
          <FormActions>
            <Button
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(secret).then(() => showToast("Disalin."));
              }}
            >
              <Copy className="mr-1 h-4 w-4" aria-hidden="true" />
              Salin
            </Button>
            <Button variant="primary" onClick={onClose}>
              Selesai
            </Button>
          </FormActions>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open title={user ? `Ubah ${user.email}` : "Tambah pengguna"} dirty={name!==(user?.name??"")||username!==(user?.username??user?.email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g,"_").replace(/^[^a-z]+/,"user").slice(0,30)??"")||email!==(user?.email??"")||aksesChanged} onClose={onClose} size="lg">
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (losing) setConfirm("save");
          else void save();
        }}
      >
        <SectionCard title="Identitas" description="Nama, email, nama Chat.">
          <FormGrid>
            <Field label="Nama lengkap">
              <Input required value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Email">
              <Input required type="email" value={email} disabled={Boolean(user)} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <div className="min-w-0 sm:col-span-2">
              <Field label="Nama di chat">
                <Input required autoComplete="off" pattern="[a-z][a-z0-9_]{2,29}" minLength={3} maxLength={30} value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} placeholder="contoh: fadil_amm"/>
                <p className="mt-1 text-[11px] text-muted">Unik, 3–30 karakter (@nama).</p>
              </Field>
            </div>
          </FormGrid>
        </SectionCard>
        {user ? (
          <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <div className="min-w-0">
              <Label htmlFor="user-active-status" className="font-semibold">Status akun</Label>
              <p className="mt-0.5 text-xs text-muted">{aktif === "ya" ? "Login diizinkan, data hanya sesuai izin dan setelah ganti sandi wajib." : "Login ditolak; sesi dicabut setelah disimpan."}</p>
            </div>
            <Switch id="user-active-status" aria-label="Aktifkan akun" checked={aktif === "ya"} onCheckedChange={(checked) => setAktif(checked ? "ya" : "tidak")} />
          </div>
        ) : null}
        <SectionCard title="Akses" description="Tanpa izin site aktif, akun tidak dapat membaca data. Akun aktif bukan berarti online.">
          <SegmentedControl label="Jenis akses" value={access} onChange={setAccess} options={ACCESS_OPTIONS} />
        {access === "site" ? (
          <ul className="mt-1.5 divide-y divide-line rounded-xl border border-line" aria-label="Akses per site">
            {data.sites.map((s) => (
              <li key={s.kode} className="grid items-center gap-1.5 px-2.5 py-1.5 sm:grid-cols-[minmax(0,1fr)_14rem]">
                <span className="min-w-0 truncate text-sm" title={s.nama}>
                  {s.nama} {s.aktif ? null : <span className="text-xs text-muted">(nonaktif)</span>}
                </span>
                <SelectField
                  label={`Akses ${s.nama}`}
                  hideLabel
                  value={grants[s.kode] ?? ""}
                  onChange={(v) => setGrants({ ...grants, [s.kode]: v as SiteGrant })}
                  options={[
                    { value: "", label: "Tidak ada akses" },
                    { value: "viewer", label: "Lihat saja" },
                    { value: "admin", label: "Admin site" },
                  ]}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-pretty text-muted">
            {access === "superadmin"
              ? "Semua site, ubah data, dan Pengaturan."
              : "Lihat semua site, termasuk yang baru. Tanpa ubah data atau Pengaturan."}
          </p>
        )}
        </SectionCard>
        <SectionCard title="Label chat" description="Maks. 2 label.">
          <div className="space-y-2">
          {badgeCatalog.length ? <div className="flex max-h-40 flex-wrap content-start gap-1.5 overflow-y-auto">{badgeCatalog.map((badge) => {
            const selected = badgeIds.includes(badge.id);
            return <div key={badge.id} className={`inline-flex items-center gap-1 rounded-xl border px-1.5 py-1 ${selected ? "border-steel bg-steel/10" : "border-line bg-card"}`}>
              <button type="button" disabled={!selected && badgeIds.length >= 2} aria-pressed={selected}
                onClick={() => setBadgeIds((prev) => prev.includes(badge.id) ? prev.filter((id) => id !== badge.id) : [...prev, badge.id])}
                className="inline-flex min-h-9 items-center gap-1 rounded-md px-1.5 disabled:opacity-40">
                <span className={`h-3 w-3 rounded-sm border ${selected ? "border-steel bg-steel" : "border-line bg-card"}`}/><ChatCustomBadgeChip badge={badge}/>
              </button>
              <button type="button" disabled={badgeBusy} aria-label={`Hapus label chat ${badge.label} dari sistem`}
                onClick={() => setPendingBadgeDelete(badge)} className="flex h-9 w-9 items-center justify-center rounded-md text-danger hover:bg-danger-bg"><Trash2 className="h-3.5 w-3.5"/></button>
            </div>;
          })}</div> : <p className="text-xs text-muted">Belum ada label — buat di bawah.</p>}
          <div className="grid min-w-0 gap-1.5 border-t border-line pt-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end [&>*]:min-w-0">
            <Field label="Nama label chat baru"><Input value={newBadgeLabel} maxLength={20} onChange={(e) => setNewBadgeLabel(e.target.value)} placeholder="Contoh: Mekanik AC"/></Field>
            <SelectField label="Warna label chat" value={newBadgeTone} onChange={(v) => setNewBadgeTone(v as ChatCustomBadge["tone"])} options={CHAT_BADGE_TONES}/>
            <Button type="button" variant="secondary" className="w-full sm:w-auto" aria-label="Buat label chat kustom" disabled={badgeBusy || !newBadgeLabel.trim()} onClick={() => void createBadgeInline()}><Plus className="h-4 w-4 shrink-0"/>Buat</Button>
          </div>
          <p className="text-[11px] tabular-nums text-muted">{badgeIds.length}/2 dipilih</p>
          </div>
        </SectionCard>
        {!user ? <p className="text-sm text-muted">Kata sandi sementara tampil sekali.</p> : null}

        {user ? (
          <SectionCard title="Keamanan" description={`${user.hasPassword ? "Punya kata sandi." : "Belum punya kata sandi."} ${user.sessions} sesi aktif.`}>
            <div className="flex min-w-0 flex-wrap gap-2 [&_button]:w-auto [&_button]:justify-center [&_button]:px-3">
              <Button variant="secondary" aria-label="Atur ulang kata sandi sementara" title="Atur ulang kata sandi sementara" disabled={busy} onClick={() => setConfirm("reset")}>
                Atur ulang kata sandi
              </Button>
              {data.branding.emailReset ? (
                <Button variant="secondary" aria-label="Kirim tautan reset ke email" title="Kirim tautan reset ke email" disabled={busy} onClick={() => void reset("email")}>
                  Kirim tautan reset
                </Button>
              ) : null}
              <Button variant="dangerSoft" disabled={busy} onClick={() => setConfirm("revoke")}>
                Paksa keluar
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setDialog("email")}>
                Ubah email
              </Button>
            </div>
          </SectionCard>
        ) : null}
        {user ? (
          <SectionCard title="Hapus" description={deleteBlock ?? "Akun/sesi/akses dihapus; Log tetap."}>
            <Button variant="dangerSoft" className="w-auto px-3" aria-label="Hapus pengguna" disabled={busy || deleteBlock !== null} onClick={() => setDialog("delete")}>
              Hapus pengguna
            </Button>
          </SectionCard>
        ) : null}
        {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
        <FormActions>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" className="px-3" aria-label={user ? "Simpan pengguna" : "Buat pengguna"} loading={busy}>
            {user ? "Simpan pengguna" : "Buat pengguna"}
          </Button>
        </FormActions>
      </form>
      {user ? <ChangeEmailDialog user={user} open={dialog === "email"} onOpenChange={(o) => setDialog(o ? "email" : null)} onDone={onClose} /> : null}
      {user ? <DeleteUserDialog user={user} open={dialog === "delete"} onOpenChange={(o) => setDialog(o ? "delete" : null)} onDone={onClose} /> : null}
      <ConfirmDialog
        open={pendingBadgeDelete !== null}
        title={`Hapus label chat "${pendingBadgeDelete?.label}"?`}
        description="Dihapus dari semua pengguna; akses tetap."
        confirmLabel="Hapus label chat" busy={badgeBusy}
        onOpenChange={(open) => { if (!open) setPendingBadgeDelete(null); }}
        onConfirm={() => { void deleteBadgeInline(); }}
      />
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === "reset" ? "Atur ulang kata sandi?" : confirm === "revoke" ? "Paksa keluar?" : aktif === "tidak" && user?.aktif ? "Nonaktifkan pengguna?" : "Cabut sebagian akses?"}
        description={
          confirm === "reset"
            ? "Kata sandi lama langsung tidak berlaku dan semua sesi dicabut. Kata sandi sementara ditampilkan sekali."
            : confirm === "revoke"
              ? "Semua perangkat pengguna ini keluar sekarang."
              : "Pengguna langsung kehilangan akses yang dicabut. Perubahan dicatat di Log."
        }
        confirmLabel={confirm === "reset" ? "Atur ulang kata sandi" : confirm === "revoke" ? "Paksa keluar" : "Simpan pengguna"}
        loadingText="Menyimpan…"
        busy={busy}
        onOpenChange={(open) => !open && setConfirm(null)}
        onConfirm={() => {
          if (confirm === "reset") void reset("temp");
          else if (confirm === "revoke") void revoke();
          else void save();
        }}
      />
    </Modal>
  );
}

function ChangeEmailDialog({ user, open, onOpenChange, onDone }: { user: SettingsUser; open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!open) {
      setEmail("");
      setMessage(null);
    }
  }, [open]);
  const next = email.trim().toLowerCase();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next) && next !== user.email.toLowerCase();

  async function run() {
    if (!valid) return;
    setBusy(true);
    setMessage(null);
    const result = await changeUserEmail({ data: { id: user.id, email: next } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    onOpenChange(false);
    await router.invalidate({sync:true});
    showToast(`Email diganti ke ${result.email}. Semua sesi user ini keluar.`);
    onDone();
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ubah email {user.name}?</AlertDialogTitle>
          <AlertDialogDescription>
          Sekarang: <strong className="font-mono">{user.email}</strong>. Semua sesi keluar; kata sandi tetap.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogBody><form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <Field label="Email baru">
            <Input type="email" value={email} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
          <DialogFooter>
            <AlertDialogCancel className={`${buttonClass("secondary")} min-h-9 w-full min-w-0 md:min-h-8`} disabled={busy}>
              Batal
            </AlertDialogCancel>
            <Button type="submit" variant="primary" loading={busy} disabled={!valid} className="min-h-9 w-full min-w-0 md:min-h-8">
              Ubah email
            </Button>
          </DialogFooter>
        </form></AlertDialogBody>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteUserDialog({ user, open, onOpenChange, onDone }: { user: SettingsUser; open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!open) {
      setTyped("");
      setMessage(null);
    }
  }, [open]);
  const match = typed.trim().toLowerCase() === user.email.toLowerCase();

  async function run() {
    if (!match) return;
    setBusy(true);
    setMessage(null);
    const result = await deleteUser({ data: { id: user.id, konfirmasiEmail: typed } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    onOpenChange(false);
    await router.invalidate({sync:true});
    showToast(`User ${result.email} dihapus.`);
    onDone();
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus user {user.name}?</AlertDialogTitle>
          <AlertDialogDescription>
          <strong className="font-mono">{user.email}</strong> dihapus permanen ({user.sessions} sesi, {user.grants.length} site); Log tetap.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogBody><form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <Field label={`Ketik email user (${user.email}) untuk konfirmasi`}>
            <Input value={typed} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setTyped(e.target.value)} className="font-mono" />
          </Field>
          {message ? <Alert tone="danger" title="Gagal hapus">{message}</Alert> : null}
          <DialogFooter>
            <AlertDialogCancel className={`${buttonClass("secondary")} min-h-9 w-full min-w-0 md:min-h-8`} disabled={busy}>
              Batal
            </AlertDialogCancel>
            <Button type="submit" variant="danger" aria-label="Hapus pengguna permanen" loading={busy} loadingText="Menghapus…" disabled={!match} className="min-h-9 w-full min-w-0 md:min-h-8">
              Hapus
            </Button>
          </DialogFooter>
        </form></AlertDialogBody>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ------------------------------------------------------------------ Sites */

function SitesTab({ data }: { data: Data }) {
  const [editing, setEditing] = useState<Data["sites"][number] | "new" | null>(null);
  const [detail, setDetail] = useState<Data["sites"][number] | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const {gridRef,perPage,setPerPage,sizes} = useCardPagination([10,20,50],setPage);
  const sites = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("id-ID");
    return data.sites.filter((item) => !needle || `${item.nama} ${item.kode} ${item.lokasi ?? ""}`.toLocaleLowerCase("id-ID").includes(needle));
  }, [data.sites, query]);
  const pageCount = Math.max(1, Math.ceil(sites.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * perPage;
  const visibleSites = sites.slice(start, start + perPage);
  return (
    <Section
      title="Site"
      note="Setiap site memiliki data sendiri. Super admin mengelola semua site; jumlah pengguna di kartu adalah izin site eksplisit."
    >
      <Toolbar
        className="mb-1.5 rounded-2xl border border-line bg-soft/50 p-2.5 sm:p-3"
        search={
          <label className="relative block min-w-0">
            <span className="sr-only">Cari site</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input className="w-full pl-9" placeholder="Nama, kode, lokasi" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
          </label>
        }
        actions={<>
          {query?<Button variant="secondary" aria-label="Hapus pencarian site" onClick={()=>{setQuery("");setPage(1);}}><RotateCcw className="size-4"/>Atur ulang</Button>:null}
          <Button variant="primary" className="px-3" aria-label="Tambah site" title="Tambah site" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Tambah site
          </Button>
        </>}
      />

      <p className="mb-1.5 text-xs tabular-nums text-muted">{sites.length} site</p>
      {sites.length ? (
        <ul ref={gridRef} className="settings-collection">
          {visibleSites.map((s) => (
            <li key={s.id} className="min-w-0">
              <Card className="relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl p-0 transition-colors ui-interactive focus-within:border-steel sm:p-0">
                <button type="button" aria-haspopup="dialog" aria-label={`Lihat detail site ${s.nama}`} onClick={() => setDetail(s)}
                  className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
                <ChevronRight className="pointer-events-none absolute right-2 top-2.5 z-[1] size-4 text-muted" aria-hidden="true" />
                <div className="pointer-events-none relative z-[1] flex min-w-0 items-start gap-2 px-2.5 pr-7 pt-2.5 sm:px-3 sm:pt-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold leading-snug text-ink" title={s.nama}>{s.nama}</p>
                    <p className="truncate text-xs text-muted" title={[s.kode, s.lokasi].filter(Boolean).join(" · ")}>
                      {s.kode}{s.lokasi ? ` · ${s.lokasi}` : ""}
                    </p>
                  </div>
                  {s.aktif ? <Badge tone="ok" className="shrink-0 whitespace-nowrap">Aktif</Badge> : <Badge tone="history" className="shrink-0 whitespace-nowrap">Nonaktif</Badge>}
                </div>
                <div className="settings-facts pointer-events-none relative z-[1] mx-2.5 mt-1.5 grid grid-cols-3 items-stretch gap-1.5 sm:mx-3">
                  <div className="fact-tile">
                    <p className="whitespace-nowrap text-[13px] font-semibold leading-snug tabular-nums text-ink">{s.units.toLocaleString("id-ID")}</p>
                    <p className="text-[11px] leading-tight text-muted">unit</p>
                  </div>
                  <div className="fact-tile">
                    <p className="whitespace-nowrap text-[13px] font-semibold leading-snug tabular-nums text-ink">{s.users.toLocaleString("id-ID")}</p>
                    <p className="text-[11px] leading-tight text-muted">izin site</p>
                  </div>
                  <div className="fact-tile">
                    <p className="whitespace-nowrap text-[13px] font-semibold leading-snug tabular-nums text-ink">{s.events.toLocaleString("id-ID")}</p>
                    <p className="text-[11px] leading-tight text-muted">catatan riwayat</p>
                  </div>
                </div>
                <div className="settings-card-spacer h-2 shrink-0" aria-hidden="true" />
              </Card>
            </li>
          ))}
        </ul>
      ) : <div className="rounded-2xl border border-dashed border-line bg-card p-2.5 text-center text-sm text-muted sm:p-3">0 site sesuai filter.</div>}
      {(pageCount>1 || sites.length>sizes[0] || perPage!==sizes[0]) ? <div className="mt-1.5 flex min-w-0 flex-col gap-1.5 rounded-2xl border border-line bg-card p-2.5 sm:flex-row sm:p-3 sm:items-center sm:justify-between">
        <p className="text-xs tabular-nums text-muted">{sites.length ? start + 1 : 0}–{Math.min(start + perPage, sites.length)} dari {sites.length} site</p>
        <PageControls page={currentPage} pageCount={pageCount} perPage={perPage}
          onPage={setPage} onPerPage={(value) => { setPerPage(value); setPage(1); }}
          sizes={sizes} noun="Site" />
      </div> : null}
      <Modal open={detail !== null} title={detail ? `Detail site · ${detail.nama}` : "Detail site"}
        description={detail ? [detail.kode, detail.lokasi].filter(Boolean).join(" · ") : undefined} onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-2">
            <dl className="summary-facts-grid gap-1.5 text-sm">
              {([
                ["Nama site", detail.nama],
                ["Kode", detail.kode],
                ["Lokasi", detail.lokasi || "-"],
                ["Status site", detail.aktif ? "Aktif" : "Nonaktif"],
                ["Unit", `${detail.units.toLocaleString("id-ID")} unit`],
                ["Izin site eksplisit", `${detail.users} pengguna`],
                ["Riwayat total", `${detail.events.toLocaleString("id-ID")} catatan`],
                ["Ganti part", `${detail.replacements.toLocaleString("id-ID")} catatan`],
                ["Update HM", `${detail.hmUpdates.toLocaleString("id-ID")} catatan`],
              ] as [string, string][]).map(([label, value]) => (
                <div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="fact-tile">
                  <dt className="truncate">{label}</dt>
                  <dd className="detail-value" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd>
                </div>
              ))}
            </dl>
            <DialogFooter>
              <RowAction kind="edit" aria-haspopup="dialog" aria-label={`Ubah site ${detail.nama}`}
                onClick={() => { const site = detail; setDetail(null); setEditing(site); }} />
            </DialogFooter>
          </div>
        ) : null}
      </Modal>
      {editing ? <SiteModal key={editing === "new" ? "new" : editing.id} data={data} site={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </Section>
  );
}

function SiteModal({ data, site, onClose }: { data: Data; site: Data["sites"][number] | null; onClose: () => void }) {
  const router = useRouter();
  const [kode, setKode] = useState(site?.kode ?? "");
  const [nama, setNama] = useState(site?.nama ?? "");
  const [lokasi, setLokasi] = useState(site?.lokasi ?? "");
  const [aktif, setAktif] = useState<"ya" | "tidak">(site?.aktif === false ? "tidak" : "ya");
  const [copyFrom, setCopyFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function save() {
    if(busy)return;
    setBusy(true);
    setMessage(null);
    const savedSite={kode:kode.trim().toLowerCase(),nama:nama.trim()};
    const result = await saveSite({ data: { id: site?.id ?? null, ...savedSite, lokasi, aktif: aktif === "ya", copyFrom: copyFrom || null } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setConfirm(false);
    if (!result.ok) {
      setBusy(false);
      setMessage(result.message);
      return;
    }
    // Server committed. Do not close or unlock submit before the picker has
    // the new site's identity. If the view is stale, retry reads only.
    const synced=await refreshSiteNavigation(router,{site:savedSite,active:aktif==="ya",previousCode:site?.kode});
    if(!synced){window.location.reload();return;}
    showToast("Site tersimpan.");
    setBusy(false);
    onClose();
  }

  return (
    <Modal open title={site ? `Ubah ${site.nama}` : "Tambah site"} dirty={kode!==(site?.kode??"")||nama!==(site?.nama??"")||lokasi!==(site?.lokasi??"")||aktif!==(site?.aktif===false?"tidak":"ya")||copyFrom!==""} onClose={onClose}>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (site?.aktif && aktif === "tidak") setConfirm(true);
          else void save();
        }}
      >
        <SectionCard title="Identitas site" description="Kode, nama, dan lokasi site.">
          <FormGrid>
            <Field label="Kode site">
              <Input required value={kode} pattern="[a-z0-9][a-z0-9\-]{1,19}" maxLength={20} onChange={(e) => setKode(e.target.value.toLowerCase())} className="font-mono" />
            </Field>
            <Field label="Nama site">
              <Input required value={nama} maxLength={60} onChange={(e) => setNama(e.target.value)} />
            </Field>
            <div className="min-w-0 sm:col-span-2">
              <Field label="Lokasi">
                <Input value={lokasi} maxLength={80} onChange={(e) => setLokasi(e.target.value)} />
              </Field>
            </div>
          </FormGrid>
        </SectionCard>
        {site ? (
          <div>
            <span className="mb-1.5 block text-sm text-muted">Status</span>
            <SegmentedControl label="Status site" value={aktif} onChange={setAktif} options={[{ value: "ya", label: "Aktif" }, { value: "tidak", label: "Nonaktif" }]} />
          </div>
        ) : (
          <div className="space-y-1">
            <SelectField
              label="Salin master dari (opsional)"
              value={copyFrom}
              onChange={setCopyFrom}
              options={[{ value: "", label: "Mulai tanpa salinan" }, ...data.sites.map((s) => ({ value: s.kode, label: s.nama }))]}
            />
            <p className="text-xs text-muted">Salinan awal saja. Perubahan berikutnya tetap terpisah per site.</p>
          </div>
        )}
        {site ? (
          <SectionCard title="Hapus" description={data.sites.length <= 1 ? "Site terakhir tidak bisa dihapus." : "Site + data dihapus permanen."}>
            <Button variant="dangerSoft" className="w-auto px-3" aria-label="Hapus site" disabled={data.sites.length <= 1} onClick={() => setDeleting(true)}>
              Hapus site
            </Button>
          </SectionCard>
        ) : null}
        {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
        <FormActions>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" className="px-3" loading={busy}>
            {site ? "Simpan site" : "Buat site"}
          </Button>
        </FormActions>
      </form>
      {site ? <DeleteSiteDialog site={site} open={deleting} onOpenChange={setDeleting} onDeleted={onClose} /> : null}
      <ConfirmDialog
        open={confirm}
        title="Nonaktifkan site?"
        description="Hilang dari pemilih; data tetap tersimpan."
        confirmLabel="Nonaktifkan"
        loadingText="Menyimpan…"
        busy={busy}
        onOpenChange={setConfirm}
        onConfirm={() => void save()}
      />
    </Modal>
  );
}

/** Hapus site: shows what goes, and stays disabled until the exact site code is typed. */
function DeleteSiteDialog({ site, open, onOpenChange, onDeleted }: { site: Data["sites"][number]; open: boolean; onOpenChange: (open: boolean) => void; onDeleted: () => void }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const match = typed === site.kode;

  useEffect(() => {
    if (!open) {
      setTyped("");
      setMessage(null);
    }
  }, [open]);

  async function run() {
    if (!match||busy) return;
    setBusy(true);
    setMessage(null);
    const result = await deleteSite({ data: { id: site.id, konfirmasiKode: typed } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    if (!result.ok) {
      setBusy(false);
      setMessage(result.message);
      return;
    }
    if(!await refreshSiteNavigation(router,{site:{kode:site.kode,nama:site.nama},active:false})){window.location.reload();return;}
    setBusy(false);
    onOpenChange(false);
    showToast(`${result.nama} dihapus beserta datanya (${result.counts.units.toLocaleString("id-ID")} unit, ${result.counts.events.toLocaleString("id-ID")} riwayat).`);
    onDeleted();
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus site {site.nama}?</AlertDialogTitle>
          <AlertDialogDescription>
          Data terhapus permanen: <strong className="tabular-nums">{site.units.toLocaleString("id-ID")} unit</strong> dan{" "}
          <strong className="tabular-nums">{site.events.toLocaleString("id-ID")} riwayat</strong> , master, dan akses {site.users} user; Log tetap.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogBody><form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <Field label={`Ketik kode site (${site.kode}) untuk konfirmasi`}>
            <Input value={typed} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setTyped(e.target.value)} className="font-mono" />
          </Field>
          {message ? <Alert tone="danger" title="Gagal hapus">{message}</Alert> : null}
          <DialogFooter>
            <AlertDialogCancel className={`${buttonClass("secondary")} min-h-9 w-full min-w-0 md:min-h-8`} disabled={busy}>
              Batal
            </AlertDialogCancel>
            <Button type="submit" variant="danger" aria-label="Hapus site permanen" loading={busy} loadingText="Menghapus…" disabled={!match} className="min-h-9 w-full min-w-0 md:min-h-8">
              Hapus
            </Button>
          </DialogFooter>
        </form></AlertDialogBody>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ------------------------------------------------------------------ Audit */

const AKSI = ["tambah", "ubah", "hapus", "ubah_email", "catat", "impor", "ubah_akses", "nonaktifkan", "aktifkan", "reset_sandi", "paksa_logout", "ganti_sandi", "login_berhasil", "login_gagal", "logout", "auto_logout"];
const AKSI_LABEL: Record<string, string> = {
  tambah: "Tambah", ubah: "Ubah", hapus: "Hapus", ubah_email: "Ubah email", catat: "Catat",
  impor: "Impor", ubah_akses: "Ubah akses", nonaktifkan: "Nonaktifkan", aktifkan: "Aktifkan",
  reset_sandi: "Atur ulang kata sandi", paksa_logout: "Keluarkan paksa", ganti_sandi: "Ganti kata sandi",
  login_berhasil: "Masuk berhasil", login_gagal: "Masuk gagal", logout: "Keluar",
  auto_logout: "Keluar otomatis setelah tidak aktif",
};
const aksiLabel = (aksi: string) => AKSI_LABEL[aksi] ?? aksi.replaceAll("_", " ");

type AuditRow = Awaited<ReturnType<typeof listAudit>>["rows"][number];

function AuditTab({ data }: { data: Data }) {
  const [user, setUser] = useState("");
  const [site, setSite] = useState("");
  const [aksi, setAksi] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [query,setQuery]=useState("");
  const [entity,setEntity]=useState("");
  const [error,setError]=useState("");
  const [selected,setSelected]=useState<AuditRow|null>(null);
  const [exporting,setExporting]=useState(false);
  const [filterOpen,setFilterOpen]=useState(false);
  const [draft,setDraft]=useState({user:"",site:"",aksi:"",entity:"",from:"",to:""});
  const entityLabel=(value:string)=>value==="kerusakan"?"Jenis pekerjaan":value;
  const logLabels=[user?("Pengguna: "+(data.users.find(u=>u.id===user)?.email??user)):"",site?("Site: "+(data.sites.find(s=>s.kode===site)?.nama??site)):"",aksi?("Aksi: "+aksiLabel(aksi)):"",entity?("Entitas: "+entityLabel(entity)):"",from?("Dari: "+from):"",to?("Sampai: "+to):""].filter(Boolean);
  const activeCount=logLabels.length;
  const invalidDates=Boolean(draft.from&&draft.to&&draft.from>draft.to);
  function resetFilters(){setUser("");setSite("");setAksi("");setFrom("");setTo("");setEntity("");setQuery("");}
  function openFilters(){setDraft({user,site,aksi,entity,from,to});setFilterOpen(true);}

  const filters = { user: user || undefined, site: site || undefined, aksi: aksi || undefined, from: from || undefined, to: to || undefined };

  async function load(before?: number) {
    setBusy(true);
    setError("");
    try{
      const result=await listAudit({data:{...filters,before}});
      setRows(old=>before?[...old,...result.rows]:result.rows);
      setMore(result.rows.length===50);
      setLoaded(true);
    }catch{setError("Log gagal dimuat. Coba lagi.");}finally{setBusy(false);}
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, site, aksi, from, to]);

  const entities=[...new Set(rows.map(r=>r.entitas))].sort();
  const visible=rows.filter(r=>(!entity||r.entitas===entity)&&[r.ringkasan,r.user_email,r.site,r.entitas,r.entitas_id,r.aksi].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function parse(raw:string|null):Record<string,unknown>{
    if(!raw)return {};
    try{const v=JSON.parse(raw);return v&&typeof v==="object"&&!Array.isArray(v)?v:{nilai:v};}catch{return {nilai:raw};}
  }
  const before=parse(selected?.before??null),after=parse(selected?.after??null);
  const changes=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]));
  const display=(v:unknown)=>v===undefined?"—":typeof v==="string"?v:JSON.stringify(v,null,2);
  async function exportLog(){
    setExporting(true);setError("");
    try{
      const X=await import("xlsx");const book=X.utils.book_new();
      const sheet=X.utils.aoa_to_sheet([["WAKTU WITA","USER","SITE","AKSI","ENTITAS","ID ENTITAS","RINGKASAN"],...visible.map(r=>[r.at,r.user_email,r.site,r.aksi,r.entitas,r.entitas_id,r.ringkasan])]);
      X.utils.book_append_sheet(book,sheet,"AUDIT LOG");X.writeFile(book,"audit-log.xlsx");
    }catch{setError("Unduh log gagal.");}finally{setExporting(false);}
  }
  return (
    <Section title="Log" note="WITA · 365 hari.">
      <div className="mb-1.5 space-y-1.5 rounded-2xl border border-line bg-soft/50 p-2.5 sm:p-3">
        <Toolbar className="lg:"
          search={<div className="relative min-w-0"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"/><Input className="pl-9" aria-label="Cari log" value={query} placeholder="Cari aktivitas" onChange={e=>setQuery(e.target.value)}/></div>}
          actions={<>
            <Button type="button" variant="secondary" aria-pressed={activeCount>0} className={activeCount?"border-steel bg-soft font-semibold":""} onClick={openFilters} title={logLabels.join(" · ")||"Filter log"} aria-label="Filter log"><PageIcon className="size-4 shrink-0"/><span className="min-w-0 max-w-[12rem] truncate">{filterTriggerLabel(logLabels,"Filter")}</span></Button>
            <Button type="button" variant="secondary" aria-label="Atur ulang filter log" disabled={!activeCount&&!query} onClick={resetFilters}><RotateCcw className="size-4 shrink-0"/> Atur ulang</Button>
            <Button type="button" variant="secondary" aria-label="Unduh log Excel" title="Unduh log Excel" loading={exporting} disabled={!visible.length||busy} onClick={()=>void exportLog()}><Download className="size-4 shrink-0"/> Unduh Excel</Button>
          </>}
        />

      </div>
      <Modal open={filterOpen} title="Filter log" description="Pilih, lalu terapkan." onClose={()=>setFilterOpen(false)}>
        <div className="min-w-0 space-y-2">
          <FormGrid>
            <SelectField label="Pengguna" value={draft.user} onChange={v=>setDraft(d=>({...d,user:v}))} options={[{value:"",label:"Semua pengguna"},...data.users.map(u=>({value:u.id,label:u.email}))]}/>
            <SelectField label="Site" value={draft.site} onChange={v=>setDraft(d=>({...d,site:v}))} options={[{value:"",label:"Semua site"},...data.sites.map(s=>({value:s.kode,label:s.nama}))]}/>
            <SelectField label="Aksi" value={draft.aksi} onChange={v=>setDraft(d=>({...d,aksi:v}))} options={[{value:"",label:"Semua aksi"},...AKSI.map(a=>({value:a,label:aksiLabel(a)}))]}/>
            <SelectField label="Entitas" value={draft.entity} onChange={v=>setDraft(d=>({...d,entity:v}))} options={[{value:"",label:"Semua entitas"},...[...new Set([...entities,...(draft.entity?[draft.entity]:[])])].map(v=>({value:v,label:entityLabel(v)}))]}/>
            <DatePicker label="Dari tanggal" clearable value={draft.from} onChange={v=>setDraft(d=>({...d,from:v}))}/>
            <DatePicker label="Sampai tanggal" clearable value={draft.to} onChange={v=>setDraft(d=>({...d,to:v}))}/>
          </FormGrid>
          {invalidDates?<p role="alert" className="text-xs text-danger">Tanggal akhir sebelum awal.</p>:null}
          <FormActions><Button type="button" variant="secondary" aria-label="Atur ulang filter log" onClick={()=>setDraft({user:"",site:"",aksi:"",entity:"",from:"",to:""})}>Atur ulang</Button><Button type="button" variant="primary" disabled={invalidDates} onClick={()=>{setUser(draft.user);setSite(draft.site);setAksi(draft.aksi);setEntity(draft.entity);setFrom(draft.from);setTo(draft.to);setFilterOpen(false);}}>Terapkan</Button></FormActions>
        </div>
      </Modal>
      <p className="mb-2 text-xs tabular-nums text-muted" aria-live="polite">{!loaded&&busy?"Memuat log…":`${visible.length.toLocaleString("id-ID")} dari ${rows.length.toLocaleString("id-ID")} log dimuat`}</p>
      {error?<Alert tone="danger" title={error}><Button variant="secondary" onClick={()=>void load()}>Coba lagi</Button></Alert>:null}
      <ul className="compact-record-grid compact-record-grid--log gap-1.5" aria-label="Log aktivitas, terbaru di atas" aria-busy={busy}>
        {visible.map((r) => (
          <li key={r.id} className="min-w-0">
            <ListRow
              badge={r.before || r.after ? <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" /> : undefined}
              title={<span className="line-clamp-2" title={r.ringkasan}>{r.ringkasan}</span>}
              meta={<><span className="font-semibold tabular-nums text-ink">{r.at} WITA</span> · {r.user_email ?? "-"}{r.site ? ` · ${r.site}` : " · semua site"} · {aksiLabel(r.aksi)}</>}
              onOpen={r.before || r.after ? ()=>setSelected(r) : undefined} openLabel="Lihat detail log"
            />
          </li>
        ))}
        {!loaded && busy ? Array.from({length:5},(_,i)=><li key={i} role="status" aria-label="Memuat log" className="space-y-2 rounded-2xl border border-line bg-card p-2.5"><div className="h-4 w-2/3 max-w-full animate-pulse rounded bg-line/70 motion-reduce:animate-none"/><div className="h-3 w-1/2 max-w-full animate-pulse rounded bg-line/70 motion-reduce:animate-none"/></li>) : null}
        {loaded && !visible.length && !busy ? <li className="col-span-full rounded-2xl border border-line bg-card p-2.5"><EmptyState compact message="0 log sesuai filter." /></li> : null}
      </ul>
      <Modal open={selected!==null} size="lg" title="Detail perubahan" description={selected?.ringkasan} onClose={()=>setSelected(null)}>
        <div className="min-w-0 space-y-2"><p className="text-xs text-muted">{selected?.at} · {selected?.user_email} · {selected?.site??"semua site"} · {selected?entityLabel(selected.entitas):""} #{selected?.entitas_id}</p>
        {changes.map(k=><div key={k} className="rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><p className="mb-1 text-xs font-semibold">{k}</p><div className="grid gap-2 sm:grid-cols-2"><div className="min-w-0"><p className="text-xs text-muted">Sebelum</p><pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-all rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs">{display(before[k])}</pre></div><div className="min-w-0"><p className="text-xs text-muted">Sesudah</p><pre className="whitespace-pre-wrap break-all text-xs">{display(after[k])}</pre></div></div></div>)}
        {!changes.length?<p className="text-xs text-muted">0 perubahan tercatat.</p>:null}</div>
      </Modal>
      {more ? (
        <div className="mt-1.5 flex min-w-0 flex-col gap-1.5 rounded-2xl border border-line bg-card p-2.5 sm:flex-row sm:items-center sm:justify-between sm:p-3">
          <p className="text-xs tabular-nums text-muted">{visible.length.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} log dimuat</p>
          <Button variant="secondary" className="w-auto px-3" aria-label="Muat log lebih lama" loading={busy} onClick={() => void load(rows[rows.length - 1]?.id)}>
            Muat log lebih lama
          </Button>
        </div>
      ) : null}
    </Section>
  );
}

function SessionSecurity({data}:{data:Data}){
 const [policy,setPolicy]=useState(data.sessionSecurity);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const router=useRouter();
 useEffect(()=>setPolicy(data.sessionSecurity),[data.sessionSecurity]);
 return <Section title="Keamanan sesi" note="Semua site, maks. 24 jam.">
 <div className="space-y-2">
 <label className="flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-sm font-medium"><span className="min-w-0 break-words">Keluar otomatis setelah tidak aktif</span><Switch aria-label="Keluar otomatis setelah tidak aktif" checked={policy.enabled} onCheckedChange={enabled=>setPolicy(p=>({...p,enabled}))}/></label>
 <FormGrid className="website-session-fields">
 {([{key:"admin_minutes",label:"Admin",options:[15,30,60,120]},{key:"viewer_minutes",label:"Lihat saja",options:[30,60,120]},{key:"warning_minutes",label:"Peringatan",options:[1,2,5]}] as const).map(item=><SelectField key={item.key} label={item.label} disabled={!policy.enabled&&item.key!=="warning_minutes"} value={String(policy[item.key])} onChange={v=>setPolicy(p=>({...p,[item.key]:Number(v)}))} options={[...new Set([...item.options,policy[item.key]])].sort((a,b)=>a-b).map(n=>({value:String(n),label:`${n} menit`}))}/>)}
 </FormGrid>
 <p className="text-xs leading-relaxed text-muted">Keluar otomatis tercatat di Log.</p>
 {message?<p role="status" className="text-xs text-muted">{message}</p>:null}
 <FormActions><Button type="button" loading={busy} variant="primary" aria-label="Simpan pengaturan sesi" onClick={async()=>{setBusy(true);setMessage("");try{await saveSessionSecurity({data:policy});setMessage("Pengaturan disimpan.");await router.invalidate({sync:true});}catch{setMessage("Pengaturan gagal disimpan.");}finally{setBusy(false);}}}>Simpan pengaturan sesi</Button></FormActions>
 </div></Section>;
}
