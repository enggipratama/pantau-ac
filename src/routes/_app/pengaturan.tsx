import { DeviceLimits } from "@/components/device-sessions";
import { getGithubBackups, dispatchGithubBackup, getGithubBackupDetail, getGithubRestoreTests, dispatchGithubRestoreTest, getDatabaseStatus } from "@/lib/github-backup-api";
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
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DialogFooter } from "@/components/ui/dialog";
import { btnSecondary, buttonClass } from "@/lib/button-style";
import { DatePicker } from "@/components/date-picker";
import { ForbiddenPage } from "@/components/error-pages";
import { BrandLogo } from "@/components/logo-menu";
import { fitImage } from "@/lib/fit-image";
import { SelectField } from "@/components/select-field";
import { CardActions, ChipRow, Field, FormActions, FormGrid, ListRow, Modal, SectionCard, Toolbar } from "@/components/ui";
import { Badge, RoleBadge } from "@/components/ui/badge";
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
    { id: "backup" as const, title: "Cadangan", desc: "Salinan data & uji pemulihan", icon: DatabaseBackup },
  ];
  return (
    <div className="min-w-0 space-y-2">
      <PageHeader icon={PageIcon} title="Pengaturan"
        description={<>Tampilan, akun, site, dan log.</>}
        actions={<>
          <RoleBadge role="superadmin" />
        </>} />
      <Tabs value={tab} onValueChange={(value) => void navigate({ search: { tab: value as typeof tab } })}>
        <TabsList aria-label="Bagian pengaturan" className="grid w-full min-w-0 grid-cols-6 gap-1.5 overflow-visible border-0 bg-transparent p-0 sm:grid-cols-5 [&>*]:col-span-2 [&>*:nth-child(n+4)]:col-span-3 sm:[&>*]:col-span-1 sm:[&>*:nth-child(n+4)]:col-span-1">
          {tabs.map((item, index) => {
            const Icon = item.icon;
            return (
              <TabsTrigger key={item.id} value={item.id} title={`${item.title} · ${item.desc}`}
                className={`flex h-full min-h-9 min-w-0 items-center justify-start gap-1.5 rounded-2xl border border-line bg-card px-2 py-1.5 text-left data-[active]:border-steel data-[active]:bg-soft/50 data-[active]:ring-1 data-[active]:ring-steel/30`}>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-soft text-steel"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><span className="block break-words text-xs font-semibold leading-snug">{item.title}</span><span className="block break-words text-[11px] leading-tight text-muted">{item.desc}</span></span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
      {tab === "website" ? <><WebsiteTab data={data} /><SessionSecurity data={data}/><DeviceLimits/></> : null}
      {tab === "user" ? <UsersTab data={data} /> : null}
      {tab === "site" ? <SitesTab data={data} /> : null}
      {tab === "log" ? <AuditTab data={data} /> : null}
      {tab === "backup" ? <BackupTab maintenance={data.maintenance} maintenanceNote={data.maintenanceNote} /> : null}
    </div>
  );
}

function BackupStatusBadge({status,restore=false}:{status:"normal"|"maintenance"|"queued"|"running"|"success"|"failure"|"cancelled"|"skipped"|"expired"|"available"|"online"|"offline"|"unconfigured";restore?:boolean}) {
  const styles = {
    normal: {tone:"ok",label:"Website normal",Icon:CheckCircle2},
    maintenance: {tone:"warning",label:"Pemeliharaan aktif",Icon:Wrench},
    queued: {tone:"neutral",label:"Menunggu",Icon:Clock},
    running: {tone:"warning",label:"Berjalan",Icon:LoaderCircle},
    success: {tone:"ok",label:restore?"Lulus":"Berhasil",Icon:CheckCircle2},
    failure: {tone:"danger",label:"Gagal",Icon:CircleX},
    cancelled: {tone:"neutral",label:"Dibatalkan",Icon:Ban},
    skipped: {tone:"neutral",label:"Dilewati",Icon:MinusCircle},
    expired: {tone:"warning",label:"Kedaluwarsa",Icon:Clock},
    available: {tone:"ok",label:"Tersedia",Icon:ShieldCheck},
    online: {tone:"ok",label:"Online",Icon:CheckCircle2},
    offline: {tone:"danger",label:"Offline",Icon:CircleX},
    unconfigured: {tone:"neutral",label:"Belum terhubung",Icon:MinusCircle},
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
    try{await saveMaintenance({data:{enabled,note}});await router.invalidate();showToast(enabled?"Pemeliharaan aktif.":"Pemeliharaan berakhir.");}catch{setMessage("Status pemeliharaan gagal diubah. Muat ulang untuk memeriksa.");}finally{setMaintenanceBusy(false);}
  }
  const url = "https://github.com/enggipratama/pantau-ac/actions/workflows/production-database-backup.yml";
  const [data,setData]=useState<Awaited<ReturnType<typeof getGithubBackups>> | null>(null);
  const [restore,setRestore]=useState<Awaited<ReturnType<typeof getGithubRestoreTests>>|null>(null);
  const [dbStatus,setDbStatus]=useState<Awaited<ReturnType<typeof getDatabaseStatus>>|null>(null);
  const [busy,setBusy]=useState(false);
  const [sending,setSending]=useState(false);
  const [testing,setTesting]=useState(false);
  const [submitted,setSubmitted]=useState<{at:number;previous:number[]}|null>(null);
  const isPreview=typeof window!=="undefined"&&window.location.hostname==="dev.mektek.site";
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
  const canTest=detailId!==null&&runs.some(r=>r.id===detailId&&r.conclusion==="success")&&Boolean(detail?.artifacts?.some(a=>!a.expired&&a.name.endsWith(".dump.enc")));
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
  return <Section title="Cadangan" note="Salinan data utama, tersimpan 30 hari">
    <div className="mb-2 flex flex-col gap-2 rounded-xl border border-line bg-soft/50 p-2.5 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-2"><span className="rounded-lg bg-soft p-2 text-steel"><Wrench className="h-5 w-5"/></span><div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold">Mode pemeliharaan</h3><BackupStatusBadge status={maintenance?"maintenance":"normal"}/></div><p className="mt-1 text-xs text-muted">Semua site dibatasi. Super admin tetap bisa masuk.</p></div></div><Button className="w-full sm:w-48 min-w-0 shrink-0 justify-center px-3" aria-label={maintenance?"Akhiri pemeliharaan":"Aktifkan pemeliharaan"} title={maintenance?"Akhiri pemeliharaan":"Aktifkan pemeliharaan"} variant={maintenance?"primary":"dangerSoft"} disabled={maintenanceBusy} onClick={()=>setConfirm({kind:"maintenance",enabled:!maintenance})}><Wrench className="h-4 w-4 shrink-0"/>{maintenance?"Akhiri pemeliharaan":"Aktifkan pemeliharaan"}</Button></div>
    <div className="mb-2 space-y-2 rounded-xl border border-line p-2.5"><Label htmlFor="maintenance-note">Catatan pemeliharaan</Label><textarea id="maintenance-note" className="min-h-12 min-w-0 w-full resize-y rounded-lg border border-field bg-card p-2 text-sm" maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Contoh: Pembaruan sistem. Estimasi selesai pukul 22.00 WITA."/><div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><p className="min-w-0 text-xs tabular-nums text-muted">Tampil saat pemeliharaan. {note.length}/500</p>{maintenance&&<Button className="w-full sm:w-auto shrink-0 px-3" aria-label="Simpan catatan pemeliharaan" variant="secondary" loading={maintenanceBusy} disabled={note.trim()===maintenanceNote} onClick={()=>void toggleMaintenance(true)}>Simpan catatan pemeliharaan</Button>}</div></div>

    <div className="mb-2 rounded-xl border border-line p-2.5">
      <h3 className="flex items-center gap-2 text-sm font-bold"><DatabaseBackup className="h-4 w-4 text-steel"/>Tempat data: utama &amp; cadangan</h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">Kartu bertanda “Sedang dipakai” adalah data yang dipakai website sekarang. Salinan cadangan diperbarui tiap hari pukul 03.00 WITA dan otomatis dipakai bila data utama bermasalah.</p>
      {dbStatus?<><div className="mt-2 grid grid-cols-1 items-stretch gap-2 sm:grid-cols-2">{dbStatus.databases.map(db=><div key={db.role} className={`flex h-full min-w-0 flex-col gap-1 rounded-lg border bg-card px-3 py-2.5 ${db.active?"border-steel ring-1 ring-steel/30":"border-line opacity-90"}`}>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><p className="min-w-0 break-words text-sm font-bold">{db.role==="Utama"?"Data utama":"Salinan cadangan"}</p><span className="flex shrink-0 flex-wrap items-center gap-1.5">{db.active?<Badge tone="steel" className="whitespace-nowrap">Sedang dipakai</Badge>:<Badge tone="neutral" className="whitespace-nowrap">Tidak dipakai</Badge>}<BackupStatusBadge status={db.state}/></span></div>
        <p className="text-xs text-muted">{db.active?"Website membaca dan menulis data di sini sekarang.":db.role==="Utama"?"Data utama sedang tidak dipakai website.":"Siaga: otomatis dipakai bila data utama bermasalah."}</p>
        {db.role==="Cadangan"?<p className="text-xs text-muted">Terakhir diperbarui: {success[0]?date(success[0].updated_at):"belum ada cadangan berhasil"}</p>:<p className="text-xs text-muted">Dicadangkan otomatis tiap hari pukul 03.00 WITA.</p>}
      </div>)}</div>{dbStatus.active==="standby"?<p role="alert" className="mt-2 rounded-lg border border-line bg-soft/50 px-3 py-2 text-xs font-semibold">Mode cadangan aktif: website sedang memakai salinan cadangan. Isinya per pembaruan terakhir{dbStatus.stickyStandby?"; catatan baru tersimpan di salinan cadangan dan perlu digabungkan kembali ke data utama oleh pengelola.":"."}</p>:null}</>:<p role="status" className="mt-2 text-xs text-muted">{busy?"Memuat status tempat data…":"Status tempat data belum dapat dimuat."}</p>}
    </div>
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-4">
      {[["Cadangan berhasil",data&&!data.error?`${success.length.toLocaleString("id-ID")} kali`:busy?"Memuat…":"—","text-ok"],["Cadangan gagal",data&&!data.error?`${failed.length.toLocaleString("id-ID")} kali`:busy?"Memuat…":"—",failed.length?"text-danger":"text-muted"],["Cadangan berhasil terakhir",success[0]?date(success[0].updated_at):busy?"Memuat…":"Belum ada","text-ink"],["Jadwal cadangan","Tiap hari 03.00 WITA","text-steel"]].map(([label,value,tone])=><div key={label} className="flex min-w-0 flex-col gap-0.5 bg-card px-3 py-2.5"><p className="text-[11px] leading-tight text-muted">{label}</p><p title={value} className={`break-words text-[15px] font-bold leading-snug tabular-nums ${tone}`}>{value}</p></div>)}
    </div>
    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3 [&>*]:min-w-0 [&>*]:w-full [&>*]:justify-center">
      <Button className="min-w-0 justify-center px-3" variant="secondary" disabled={busy} onClick={()=>void load()}><RotateCcw className="h-4 w-4 shrink-0"/>Muat ulang</Button>
      <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")+" min-w-0 justify-center gap-1.5 px-3"}><ExternalLink className="h-4 w-4 shrink-0"/>Lihat riwayat pencadangan</a>
      <Button className="min-w-0 justify-center px-3" aria-label="Cadangkan sekarang" title="Cadangkan sekarang" variant="primary" disabled={sending||running||!data?.configured||!!data.error} loading={sending} onClick={()=>setConfirm({kind:"backup"})}><DatabaseBackup className="h-4 w-4 shrink-0"/>Cadangkan sekarang</Button>
    </div>
    {running?<p role="status" className="mt-2 text-xs text-muted">Pencadangan sedang menunggu atau berjalan. Tombol aktif kembali setelah selesai.</p>:null}
    {isPreview?<p className="mt-2 text-xs text-muted">Ini lingkungan uji. Pencadangan tetap mengambil data utama, dan uji pemulihan memakai tempat data sementara.</p>:null}
    {message?<p role="status" className="mt-2 text-xs text-muted">{message}</p>:null}
    {error||data?.error?<p role="alert" className="mt-2 text-xs text-danger">{error||data?.error}</p>:null}
    <div className="mt-2 rounded-xl border border-line p-2.5">
      <h3 className="flex items-center gap-2 text-sm font-bold"><ShieldCheck className="h-4 w-4 text-steel"/>Uji pemulihan</h3>
      <p className="mt-1 text-xs text-muted">Senin 05.00 WITA · Database sementara.</p>
      {submitted?<div role="status" className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-line p-2"><BackupStatusBadge status="queued"/><p className="text-xs text-muted">Permintaan diterima. Menunggu riwayat diperbarui.</p></div>:null}
      {restore?.error?<p role="alert" className="mt-2 text-xs text-danger">{restore.error}</p>:null}
      {restore?.runs[0]?.status==="completed"&&restore.runs[0].conclusion!=="success"?<p role="alert" className="mt-2 text-xs font-semibold text-danger">Uji pemulihan terakhir tidak berhasil. Periksa detailnya.</p>:null}
      {runs[0]?.status==="completed"&&runs[0].conclusion!=="success"?<p role="alert" className="mt-2 text-xs font-semibold text-danger">Pencadangan terakhir tidak berhasil. Periksa detailnya.</p>:null}
      <div className="mt-2 divide-y divide-line">
      {restore?.runs.slice(0,5).map(r=><div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-1.5 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
        <span title={date(r.created_at)} className="min-w-0 break-words text-xs font-semibold leading-snug tabular-nums">{date(r.created_at)}</span>
        <BackupStatusBadge status={r.status==="completed"?(r.conclusion==="success"?"success":r.conclusion==="cancelled"?"cancelled":r.conclusion==="skipped"?"skipped":"failure"):r.status==="in_progress"?"running":"queued"} restore/>
        <p className="text-xs text-muted">{r.event==="schedule"?"Otomatis":r.event==="workflow_dispatch"?"Manual":r.event}</p>
        <a className="inline-flex min-h-8 items-center justify-end whitespace-nowrap text-xs font-semibold text-steel" href={`https://github.com/enggipratama/pantau-ac/actions/runs/${r.id}`} target="_blank" rel="noopener noreferrer">Lihat detail</a>
      </div>)}
      {!restore?.runs.length&&!restore?.error?<p className="py-2 text-xs text-muted">{busy?"Memuat…":"Belum ada hasil uji pemulihan."}</p>:null}
      </div>
    </div>
    <h3 className="mt-2 text-sm font-bold">Riwayat cadangan</h3>
    <p className="mb-2 text-xs text-muted">100 pencadangan terakhir. Ketuk satu baris untuk detailnya.</p>
    <div className="divide-y divide-line rounded-xl border border-line">
      {runs.slice((current-1)*perPage,current*perPage).map(r=><button type="button" key={r.id} aria-haspopup="dialog" aria-label={`Lihat detail cadangan ${date(r.created_at)}`} onClick={()=>{setDetail(null);setDetailError("");setDetailId(r.id);}} className="grid min-h-11 w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2 text-left transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-steel">
        <span title={date(r.created_at)} className="min-w-0 break-words text-xs font-semibold leading-snug tabular-nums">{date(r.created_at)}</span>
        <span className="flex items-center gap-1"><BackupStatusBadge status={r.status==="completed"?(r.conclusion==="success"?"success":r.conclusion==="cancelled"?"cancelled":r.conclusion==="skipped"?"skipped":"failure"):r.status==="in_progress"?"running":"queued"}/><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true"/></span>
        <span className="text-xs text-muted">{r.event==="schedule"?"Otomatis":r.event==="workflow_dispatch"?"Manual":r.event}{r.status==="completed"?" · "+Math.max(0,Math.round((Date.parse(r.updated_at)-Date.parse(r.run_started_at||r.created_at))/1000))+" detik":""}</span>
      </button>)}
      {!runs.length?<p className="p-2.5 text-xs text-muted">{busy?"Memuat…":error||data?.error?"Riwayat belum tersedia.":"Belum ada riwayat cadangan."}</p>:null}
    </div>
    <div className="mt-2 flex min-w-0 flex-col gap-2 rounded-2xl border border-line bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs tabular-nums text-muted" aria-live="polite">{!data&&busy?"Memuat riwayat cadangan…":`${runs.length.toLocaleString("id-ID")} riwayat cadangan dimuat`}</p><PageControls page={current} pageCount={pages} perPage={perPage} sizes={[10,20,50]} noun="Cadangan" onPage={setPage} onPerPage={n=>{setPerPage(n);setPage(1);}}/></div>
    <div className="mt-2 rounded-xl border border-line p-2.5">
      <h3 className="flex items-center gap-2 text-sm font-bold"><AlertTriangle className="h-4 w-4 text-steel"/>Pemulihan bencana</h3>
      <p className="my-2 text-xs text-muted">Pemulihan data utama dilakukan lewat prosedur darurat terpisah oleh pengelola.</p>
      <Button aria-label="Panduan pemulihan data" variant="secondary" className="w-full justify-center px-3 sm:w-auto" onClick={()=>setRecoveryOpen(true)}>Panduan pemulihan data</Button>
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
        ].map(([title,desc],i)=><div key={title} className="flex items-start gap-2 rounded-xl border border-line p-2.5"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-soft text-xs font-bold text-steel">{i+1}</span><div className="min-w-0"><h3 className="text-xs font-semibold">{title}</h3><p className="mt-0.5 text-xs leading-relaxed text-muted">{desc}</p></div></div>)}
        <Alert tone="warning" title="Panduan saja">Tidak mengubah data atau sambungan website.</Alert>
      </div>
    </Modal>
    <Modal open={detailId!==null} title="Detail cadangan" onClose={()=>setDetailId(null)}>
      {detailError?<p role="alert" className="text-xs text-danger">{detailError}</p>:!detail?<div role="status" className="space-y-2 py-2"><div className="h-4 w-32 animate-pulse rounded bg-soft"/><div className="h-14 animate-pulse rounded-lg bg-soft"/><p className="text-xs text-muted">Memuat detail cadangan…</p></div>:<div className="space-y-2">
        <h3 className="text-sm font-semibold">Arsip terenkripsi</h3>
        {detail.artifacts===null?<p className="text-xs text-muted">Informasi arsip tidak tersedia.</p>:detail.artifacts.length===0?<p className="text-xs text-muted">Tidak ada arsip tersedia.</p>:detail.artifacts.map(a=><div key={a.id} className="rounded-lg border border-line p-2"><p className="text-xs font-medium leading-relaxed [overflow-wrap:anywhere]">{a.name}</p><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted">{(a.size/1048576).toFixed(2)} MiB</p><BackupStatusBadge status={a.expired?"expired":"available"}/></div></div>)}
        <h3 className="text-sm font-semibold">Langkah gagal</h3>
        {detail.failures===null?<p className="text-xs text-muted">Informasi langkah tidak tersedia.</p>:detail.failures.length?detail.failures.map((v,i)=><p key={i} className="text-xs text-danger">{v}</p>):<p className="text-xs text-muted">Tidak ada langkah gagal yang tercatat.</p>}
      </div>}
      <FormActions >
      <a aria-label="Lihat detail dan unduh arsip cadangan" title="Lihat detail dan unduh arsip cadangan" className={buttonClass("secondary")+" min-w-0 justify-center gap-2"} href={`https://github.com/enggipratama/pantau-ac/actions/runs/${detailId}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4 shrink-0"/>Log dan unduh arsip</a>
      {canTest&&detailId!==null?<Button className="min-w-0" aria-label="Uji pemulihan arsip ini" title="Uji pemulihan arsip ini" variant="primary" disabled={testing||!!submitted||restore?.runs.some(r=>r.status!=="completed")} onClick={()=>{setConfirm({kind:"restore",id:detailId});setDetailId(null);}}><ShieldCheck className="h-4 w-4 shrink-0"/>Uji pemulihan arsip</Button>:null}
      </FormActions>
    </Modal>
    <ConfirmDialog open={confirm!==null} onOpenChange={open=>{if(!open)setConfirm(null);}}
      title={confirm?.kind==="maintenance"?(confirm.enabled?"Aktifkan pemeliharaan?":"Akhiri pemeliharaan?"):confirm?.kind==="restore"?"Uji pemulihan arsip?":"Jalankan pencadangan?"}
      description={confirm?.kind==="maintenance"?(confirm.enabled?"Akses dan input seluruh site dihentikan untuk pengguna selain super admin.":"Akses seluruh pengguna akan dibuka kembali."):confirm?.kind==="restore"?"Arsip dipulihkan ke tempat data sementara. Data utama tidak berubah.":"Data utama akan dicadangkan dan arsipnya dikunci dengan enkripsi. Data operasional tidak diubah."}
      confirmLabel={confirm?.kind==="maintenance"?(confirm.enabled?"Aktifkan pemeliharaan":"Akhiri pemeliharaan"):confirm?.kind==="restore"?"Uji pemulihan":"Cadangkan sekarang"}
      tone={confirm?.kind==="maintenance"&&confirm.enabled?"danger":"primary"} busy={maintenanceBusy||sending||testing} loadingText="Memproses…"
      onConfirm={()=>{if(!confirm)return;const action=confirm;void (async()=>{try{if(action.kind==="maintenance")await toggleMaintenance(action.enabled);else if(action.kind==="backup")await dispatch();else await testRestore(action.id);}finally{setConfirm(null);}})();}}/>
    <p className="mt-2 text-xs text-muted">Jadwal otomatis bisa terlambat beberapa menit.</p>
  </Section>;
}

function Section({ title, note, children, action }: { title: string; note?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <SectionCard title={title} description={note} actions={action}>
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
  const [shortName, setShortName] = useState(b.shortName);
  const [subtitle, setSubtitle] = useState(b.subtitle);
  const [accent, setAccent] = useState(b.accent ?? "");
  const [footer, setFooter] = useState(b.footer);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const issue = accent ? accentIssue(accent) : null;

  async function save() {
    setBusy(true);
    setMessage(null);
    const result = await saveBranding({ data: { name, shortName, subtitle, accent, footer } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    await router.invalidate();
    showToast("Tampilan web tersimpan.");
  }

  return (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] items-stretch gap-2 md:grid-cols-2 [&>*]:h-full">
      <Section title="Nama & warna" note="Langsung berlaku, tanpa deploy.">
        <div className="space-y-2">
          <FormGrid>
          <Field label="Nama web">
            <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Nama ikon HP">
            <Input value={shortName} maxLength={12} onChange={(e) => setShortName(e.target.value)} />
            <p className="mt-1 text-xs text-muted">Maks. 12 karakter, untuk layar utama.</p>
          </Field>
          <div className="min-w-0 sm:col-span-2"><Field label="Subjudul">
            <Input value={subtitle} maxLength={100} placeholder="Monitoring part AC" onChange={(e) => setSubtitle(e.target.value)} />
            <p className="mt-1 text-xs text-muted">Di bawah nama web, maks. 100 karakter.</p>
          </Field></div>
          <div className="min-w-0 sm:col-span-2">
            <span className="mb-1 block text-[13px] font-medium text-ink">Warna aksen</span>
            <div className="flex min-w-0 items-center gap-2">
              <input
                type="color"
                aria-label="Pilih warna aksen"
                className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-field bg-card p-1 md:h-8"
                value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : DEFAULT_ACCENT}
                onChange={(e) => setAccent(e.target.value)}
              />
              <Input aria-label="Kode warna aksen" placeholder={DEFAULT_ACCENT} value={accent} maxLength={7} onChange={(e) => setAccent(e.target.value.trim())} className="font-mono" />
              {accent ? (
                <Button variant="ghost" className="shrink-0 px-2.5" aria-label="Pakai warna bawaan" onClick={() => setAccent("")}>
                  Pakai bawaan
                </Button>
              ) : null}
            </div>
            {accent && /^#[0-9a-f]{6}$/i.test(accent) ? (
              <p className={`mt-1.5 text-xs ${issue ? "text-danger" : "text-ok"}`}>
                Kontras teks putih {contrastRatio(accent, "#ffffff").toFixed(2)}:1, latar {contrastRatio(accent, PAGE_BG).toFixed(2)}:1 (minimal 4.5:1).
              </p>
            ) : null}
            <div className="mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-white sm:col-span-2" style={{ background: accent && !issue ? accent : "var(--color-steel)" }}>
              <BrandLogo logo={b.logo} name={name || "Nama web"} size="sm" />
              <span className="min-w-0 leading-tight [overflow-wrap:anywhere]"><span className="block">{name || "Nama web"}</span><span className="mt-0.5 block text-xs font-normal text-white/80">{subtitle || "Subjudul web"}</span></span>
            </div>
          </div>
          <div className="min-w-0 sm:col-span-2"><Field label="Teks bawah">
            <Input value={footer} maxLength={200} onChange={(e) => setFooter(e.target.value)} />
          </Field></div>
          </FormGrid>
          {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
          <FormActions>
            <Button variant="primary" className="px-3" aria-label="Simpan tampilan web" loading={busy} disabled={Boolean(issue) || !name.trim() || !shortName.trim() || !subtitle.trim()} onClick={() => void save()}>
              Simpan tampilan
            </Button>
          </FormActions>
        </div>
      </Section>
      <div className="flex h-full min-w-0 flex-col gap-2 [&>*]:flex-1">
        <AssetEditor kind="logo" current={b.logo} />
        <AssetEditor kind="favicon" current={b.favicon} />
        <EmailPreview />
      </div>
    </div>
  );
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
    await router.invalidate();
    showToast(`${label} tersimpan.`);
  }

  return (
    <Section title={label} note={kind === "logo" ? "PNG/JPG/WebP, maks. 256 KB. Rasio asli dipertahankan." : "PNG persegi, maks. 64 KB."}>
      <div className="flex flex-wrap items-center gap-2">
        {kind === "logo" ? (
          <BrandLogo logo={shown} name={label} size="lg" />
        ) : (
          <span className="inline-flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border border-black/10 bg-white p-1.5">
            <img src={shown} alt={`${label} sekarang`} className="h-full w-auto max-h-full max-w-full object-contain" />
          </span>
        )}
      </div>
      {message ? <Alert tone="danger" title={`${label} belum berubah`} className="mt-2">{message}</Alert> : null}
      <CardActions className="-mx-3 -mb-3 mt-2 justify-start sm:-mx-3.5 sm:-mb-3.5 lg:justify-start [&>*]:!w-auto">
        <label className="inline-flex min-h-9 md:min-h-8 w-auto min-w-0 cursor-pointer items-center justify-center rounded-lg border border-steel bg-card px-3 text-[13px] font-semibold text-steel hover:bg-soft sm:min-h-9 sm:text-sm">
          Pilih {label.toLowerCase()}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {draft ? (
          <Button variant="primary" className="px-3" aria-label={`Simpan ${label.toLowerCase()}`} loading={busy} onClick={() => void save(draft)}>
            Simpan {label.toLowerCase()}
          </Button>
        ) : current ? (
          <Button variant="secondary" className="px-3" aria-label={`Pakai ${label.toLowerCase()} bawaan`} loading={busy} onClick={() => void save(null)}>
            Pakai bawaan
          </Button>
        ) : null}
      </CardActions>
    </Section>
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
    <Section title="Email reset" note="Pratinjau persis seperti terkirim.">
      {mail ? (
        <details className="group">
          <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-[13px] font-semibold text-steel [&::-webkit-details-marker]:hidden"><span className="min-w-0 break-words" title={mail.subject.replace(/\s*\[[0-9A-Fa-f-]{8,}\]\s*$/, "")}>Subjek: {mail.subject.replace(/\s*\[[0-9A-Fa-f-]{8,}\]\s*$/, "")}</span><span className="shrink-0 text-xs font-medium text-muted group-open:hidden">Lihat pratinjau</span><span className="hidden shrink-0 text-xs font-medium text-muted group-open:inline">Tutup pratinjau</span></summary>
          <iframe title="Pratinjau email reset" srcDoc={mail.html} sandbox="" className="mt-2 h-64 w-full rounded-lg border border-line bg-white" />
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
  const [perPage, setPerPage] = useState(10);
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
      note="Peran dan izin per site. Label chat: peran tertinggi."
    >
      <Toolbar
        className="mb-3 rounded-2xl border border-line bg-soft/50 p-2.5"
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
        actions={
          <Button variant="primary" className="px-3" aria-label="Tambah pengguna" title="Tambah pengguna" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Tambah pengguna
          </Button>
        }
      />
      {query || site || role || status ? (
        <ChipRow className="mb-2">
          {query ? <button type="button" className="inline-flex min-h-9 max-w-full items-center truncate rounded-lg border border-steel bg-soft px-2.5 text-xs font-semibold text-steel" aria-label={`Hapus filter cari ${query}`} onClick={() => { setQuery(""); resetPage(); }}>Cari: {query} ×</button> : null}
          {site ? <button type="button" className="inline-flex min-h-9 max-w-full items-center truncate rounded-lg border border-steel bg-soft px-2.5 text-xs font-semibold text-steel" aria-label="Hapus filter site" onClick={() => { setSite(""); resetPage(); }}>Site: {data.sites.find((s) => s.kode === site)?.nama ?? site} ×</button> : null}
          {role ? <button type="button" className="inline-flex min-h-9 max-w-full items-center truncate rounded-lg border border-steel bg-soft px-2.5 text-xs font-semibold text-steel" aria-label="Hapus filter peran" onClick={() => { setRole(""); resetPage(); }}>Peran: {role === "superadmin" ? "Super admin" : role === "admin" ? "Admin site" : role === "viewer" ? "Lihat saja" : "Lihat saja semua site"} ×</button> : null}
          {status ? <button type="button" className="inline-flex min-h-9 max-w-full items-center truncate rounded-lg border border-steel bg-soft px-2.5 text-xs font-semibold text-steel" aria-label="Hapus filter status" onClick={() => { setStatus(""); resetPage(); }}>Status akun: {status === "aktif" ? "Aktif" : "Nonaktif"} ×</button> : null}
          <button type="button" className={btnSecondary} onClick={() => { setQuery(""); setSite(""); setRole(""); setStatus(""); resetPage(); }}><RotateCcw className="size-4 shrink-0" /> Atur ulang</button>
        </ChipRow>
      ) : null}
      <p className="mb-2 text-xs tabular-nums text-muted">{users.length.toLocaleString("id-ID")} pengguna ditampilkan</p>
      {users.length ? (
        <ul className="grid min-w-0 grid-cols-1 items-stretch gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleUsers.map((u) => (
            <li key={u.id} className="min-w-0">
              <Card className="relative flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl p-0 transition-colors hover:border-steel/50 focus-within:border-steel sm:p-0">
                <button type="button" aria-haspopup="dialog" aria-label={`Lihat detail pengguna ${u.name}`} onClick={() => setDetail(u)}
                  className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
                <ChevronRight className="pointer-events-none absolute right-2 top-2.5 z-[1] size-4 text-muted" aria-hidden="true" />
                <div className="pointer-events-none relative z-[1] flex min-w-0 items-start gap-2 px-2.5 pr-7 pt-2">
                  <UserAvatar name={u.username ?? u.name} image={u.image} size="sm"/>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold leading-snug text-ink" title={u.name}>
                      {u.name} {u.id === data.me ? <span className="text-xs font-normal text-muted">(Anda)</span> : null}
                    </p>
                    <p className="truncate text-xs font-semibold text-steel" title={u.username || "belum diatur"}>@{u.username || "belum diatur"}</p>
                    <p className="break-all text-xs leading-snug text-muted" title={u.email}>{u.email}</p>
                  </div>
                  {u.aktif ? <Badge tone="ok" className="shrink-0 whitespace-nowrap">Aktif</Badge> : <Badge tone="danger" className="shrink-0 whitespace-nowrap">Nonaktif</Badge>}
                </div>
                <dl className="pointer-events-none relative z-[1] mx-2.5 mt-1.5 grid grid-cols-2 gap-1.5">
                  <div className="col-span-2 min-w-0 rounded-lg bg-soft/50 px-2.5 py-1.5">
                    <dt className="text-[11px] text-muted">Akses</dt>
                    <dd className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5" title={roleSummary(u, data.sites)}>
                      {u.globalRole ? <RoleBadge role={u.globalRole} /> : u.grants.length ? u.grants.map((g) => (
                        <span key={g.site} className="inline-flex min-w-0 items-center gap-1.5">
                          <span className="max-w-28 truncate text-xs font-semibold text-ink" title={data.sites.find((site) => site.kode === g.site)?.nama ?? g.site}>{data.sites.find((site) => site.kode === g.site)?.nama ?? g.site}</span>
                          <RoleBadge role={g.role} />
                        </span>
                      )) : <Badge tone="warning" className="whitespace-nowrap">Belum ada akses</Badge>}
                    </dd>
                  </div>
                  <div className="min-w-0 rounded-lg bg-soft/50 px-2.5 py-1.5">
                    <dt className="truncate text-[11px] text-muted">Sesi aktif</dt>
                    <dd className="mt-0.5 text-sm font-bold leading-snug tabular-nums text-ink">{u.sessions} sesi</dd>
                  </div>
                  <div className="min-w-0 rounded-lg bg-soft/50 px-2.5 py-1.5">
                    <dt className="truncate text-[11px] text-muted">Label chat</dt>
                    <dd className="mt-0.5 text-sm font-bold leading-snug tabular-nums text-ink">{u.badgeIds.length} label</dd>
                  </div>
                </dl>
                {(u.mustChangePassword || u.badgeIds.length > 0) ? (
                  <div className="pointer-events-none relative z-[1] mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5 px-2.5">
                    {u.mustChangePassword ? <Badge tone="warning" className="whitespace-nowrap" title="Wajib ganti kata sandi">Ganti sandi</Badge> : null}
                    {u.badgeIds.map((id) => { const badge = data.customBadges.find((b) => b.id === id); return badge ? <ChatCustomBadgeChip key={id} badge={badge} /> : null; })}
                  </div>
                ) : null}
                <div className="mt-auto h-2 shrink-0" aria-hidden="true" />
              </Card>
            </li>
          ))}
        </ul>
      ) : <div className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-sm text-muted">Tidak ada pengguna yang cocok.</div>}
      <div className="mt-2 flex min-w-0 flex-col gap-1.5 rounded-2xl border border-line bg-card px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs tabular-nums text-muted">{users.length ? start + 1 : 0}–{Math.min(start + perPage, users.length)} dari {users.length} pengguna</p>
        <PageControls page={currentPage} pageCount={pageCount} perPage={perPage}
          onPage={setPage} onPerPage={(value) => { setPerPage(value); setPage(1); }}
          sizes={[10, 20, 50]} noun="Pengguna" />
      </div>
      <Modal open={detail !== null} title={detail ? `Detail pengguna · ${detail.name}` : "Detail pengguna"}
        description={detail ? detail.email : undefined} onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-2">
            <dl className="grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
              {([
                ["Nama", detail.name],
                ["Username", detail.username ? `@${detail.username}` : "Belum diatur"],
                ["Email", detail.email],
                ["Status akun", detail.aktif ? "Aktif" : "Nonaktif"],
                ["Akses", roleSummary(detail, data.sites)],
                ["Sesi aktif", `${detail.sessions} sesi`],
                ["Label chat", `${detail.badgeIds.length} label`],
                ["Kata sandi", detail.mustChangePassword ? "Wajib ganti" : "Normal"],
              ] as [string, string][]).map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-xl border border-line bg-soft/50 px-3 py-2">
                  <dt className="truncate text-[11px] text-muted">{label}</dt>
                  <dd className="mt-0.5 break-words font-semibold leading-snug" title={value}>{value}</dd>
                </div>
              ))}
            </dl>
            <div data-slot="dialog-footer" className="grid grid-cols-1 items-stretch gap-2 border-t border-line pt-2.5 [&_button]:w-full [&_button]:justify-center">
              <RowAction kind="edit" aria-haspopup="dialog" aria-label={`Ubah pengguna ${detail.name}`}
                onClick={() => { const user = detail; setDetail(null); setEditing(user); }} />
            </div>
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
        await router.invalidate();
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
      await router.invalidate();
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
      setNewBadgeLabel(""); await router.invalidate(); showToast("Label chat kustom berhasil dibuat.");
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
      setPendingBadgeDelete(null); await router.invalidate(); showToast("Label chat dihapus dari semua pengguna.");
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
    await router.invalidate();
    if (result.tempPassword) setSecret(result.tempPassword);
    else showToast("Tautan reset dikirim ke email user.");
  }

  async function revoke() {
    if (!user) return;
    setBusy(true);
    await revokeUserSessions({ data: { id: user.id } }).catch(() => undefined);
    setBusy(false);
    setConfirm(null);
    await router.invalidate();
    showToast("Semua sesi user dicabut.");
  }

  if (secret) {
    return (
      <Modal open title="Kata sandi sementara" onClose={onClose}>
        <div className="space-y-2">
          <Alert tone="warning" title="Ditampilkan sekali saja">
            Berikan ke {email || user?.email} lewat jalur aman. Setelah ditutup, kata sandi ini tidak bisa dilihat lagi. User wajib menggantinya saat masuk.
          </Alert>
          <code className="block min-w-0 rounded-lg border border-field bg-soft px-3 py-2.5 font-mono text-base break-all" data-testid="temp-password">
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
    <Modal open title={user ? `Ubah ${user.email}` : "Tambah pengguna"} onClose={onClose} size="lg">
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
              <Field label="Nama Chat">
                <Input required autoComplete="off" pattern="[a-z][a-z0-9_]{2,29}" minLength={3} maxLength={30} value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} placeholder="contoh: fadil_amm"/>
                <p className="mt-1 text-[11px] text-muted">Unik, 3–30 karakter, tampil sebagai @nama.</p>
              </Field>
            </div>
          </FormGrid>
        </SectionCard>
        {user ? (
          <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-soft/50 px-3 py-3">
            <div className="min-w-0">
              <Label htmlFor="user-active-status" className="font-semibold">Status akun</Label>
              <p className="mt-0.5 text-xs text-muted">{aktif === "ya" ? "Aktif, sesuai izin." : "Nonaktif setelah disimpan."}</p>
            </div>
            <Switch id="user-active-status" aria-label="Aktifkan akun" checked={aktif === "ya"} onCheckedChange={(checked) => setAktif(checked ? "ya" : "tidak")} />
          </div>
        ) : null}
        <SectionCard title="Akses" description="Jenis dan izin per site.">
          <SegmentedControl label="Jenis akses" value={access} onChange={setAccess} options={ACCESS_OPTIONS} />
        {access === "site" ? (
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line" aria-label="Akses per site">
            {data.sites.map((s) => (
              <li key={s.kode} className="grid items-center gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_14rem]">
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
        <SectionCard title="Label chat" description="Pilih maks. 2. Akses tetap terpisah.">
          <div className="space-y-2">
          {badgeCatalog.length ? <div className="flex max-h-40 flex-wrap content-start gap-1.5 overflow-y-auto">{badgeCatalog.map((badge) => {
            const selected = badgeIds.includes(badge.id);
            return <div key={badge.id} className={`inline-flex items-center gap-1 rounded-lg border px-1 py-1 ${selected ? "border-steel bg-steel/10" : "border-line bg-card"}`}>
              <button type="button" disabled={!selected && badgeIds.length >= 2} aria-pressed={selected}
                onClick={() => setBadgeIds((prev) => prev.includes(badge.id) ? prev.filter((id) => id !== badge.id) : [...prev, badge.id])}
                className="inline-flex min-h-9 items-center gap-1 rounded-md px-1.5 disabled:opacity-40">
                <span className={`h-3 w-3 rounded-sm border ${selected ? "border-steel bg-steel" : "border-line bg-card"}`}/><ChatCustomBadgeChip badge={badge}/>
              </button>
              <button type="button" disabled={badgeBusy} aria-label={`Hapus label chat ${badge.label} dari sistem`}
                onClick={() => setPendingBadgeDelete(badge)} className="flex h-9 w-9 items-center justify-center rounded-md text-danger hover:bg-danger-bg"><Trash2 className="h-3.5 w-3.5"/></button>
            </div>;
          })}</div> : <p className="text-xs text-muted">Belum ada label chat kustom. Buat label pertama di bawah.</p>}
          <div className="grid min-w-0 gap-2 border-t border-line pt-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end [&>*]:min-w-0">
            <Field label="Nama label chat baru"><Input value={newBadgeLabel} maxLength={20} onChange={(e) => setNewBadgeLabel(e.target.value)} placeholder="Contoh: Mekanik AC"/></Field>
            <SelectField label="Warna label chat" value={newBadgeTone} onChange={(v) => setNewBadgeTone(v as ChatCustomBadge["tone"])} options={CHAT_BADGE_TONES}/>
            <Button type="button" variant="secondary" className="w-full sm:w-auto" aria-label="Buat label chat kustom" disabled={badgeBusy || !newBadgeLabel.trim()} onClick={() => void createBadgeInline()}><Plus className="h-4 w-4 shrink-0"/>Buat</Button>
          </div>
          <p className="text-[11px] tabular-nums text-muted">{badgeIds.length}/2 dipilih</p>
          </div>
        </SectionCard>
        {!user ? <p className="text-sm text-muted">Kata sandi sementara akan ditampilkan sekali setelah pengguna dibuat.</p> : null}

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
          <SectionCard title="Hapus" description={deleteBlock ?? "Akun, sesi, dan akses dihapus. Log tetap tersimpan."}>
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
        description="Label chat kustom akan dihapus dari semua pengguna. Peran dan izin akses tidak berubah."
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
    await router.invalidate();
    showToast(`Email diganti ke ${result.email}. Semua sesi user ini keluar.`);
    onDone();
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ubah email {user.name}?</AlertDialogTitle>
          <AlertDialogDescription>
          Email sekarang: <strong className="font-mono">{user.email}</strong>. Email baru menjadi kunci login email/kata sandi. Semua sesi user ini keluar, tautan identitas eksternal dilepas, dan kata sandi tetap.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form
          className="space-y-2 pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <Field label="Email baru">
            <Input type="email" value={email} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
          <DialogFooter className="mt-0">
            <AlertDialogCancel className={`${buttonClass("secondary")} min-h-9 w-full min-w-0 md:min-h-8`} disabled={busy}>
              Batal
            </AlertDialogCancel>
            <Button type="submit" variant="primary" loading={busy} disabled={!valid} className="min-h-9 w-full min-w-0 md:min-h-8">
              Ubah email
            </Button>
          </DialogFooter>
        </form>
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
    await router.invalidate();
    showToast(`User ${result.email} dihapus.`);
    onDone();
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus user {user.name}?</AlertDialogTitle>
          <AlertDialogDescription>
          Akun <strong className="font-mono">{user.email}</strong> dihapus permanen: {user.sessions} sesi aktif, akun login, dan akses {user.grants.length} site. Data yang pernah dicatat dan riwayat di Log tetap tersimpan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form
          className="space-y-2 pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <Field label={`Ketik email user (${user.email}) untuk konfirmasi`}>
            <Input value={typed} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setTyped(e.target.value)} className="font-mono" />
          </Field>
          {message ? <Alert tone="danger" title="Belum terhapus">{message}</Alert> : null}
          <DialogFooter className="mt-0">
            <AlertDialogCancel className={`${buttonClass("secondary")} min-h-9 w-full min-w-0 md:min-h-8`} disabled={busy}>
              Batal
            </AlertDialogCancel>
            <Button type="submit" variant="danger" aria-label="Hapus pengguna permanen" loading={busy} loadingText="Menghapus…" disabled={!match} className="min-h-9 w-full min-w-0 md:min-h-8">
              Hapus
            </Button>
          </DialogFooter>
        </form>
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
  const [perPage, setPerPage] = useState(10);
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
      note="Kode unik, boleh diubah. Data ikut site."
    >
      <Toolbar
        className="mb-3 rounded-2xl border border-line bg-soft/50 p-2.5"
        search={
          <label className="relative block min-w-0">
            <span className="sr-only">Cari site</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input className="w-full pl-9" placeholder="Nama, kode, lokasi" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
          </label>
        }
        actions={
          <Button variant="primary" className="px-3" aria-label="Tambah site" title="Tambah site" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Tambah site
          </Button>
        }
      />
      {query ? (
        <ChipRow className="mb-2">
          <button type="button" className="inline-flex min-h-9 max-w-full items-center truncate rounded-lg border border-steel bg-soft px-2.5 text-xs font-semibold text-steel" aria-label={`Hapus filter cari ${query}`} onClick={() => { setQuery(""); setPage(1); }}>Cari: {query} ×</button>
          <button type="button" className={btnSecondary} onClick={() => { setQuery(""); setPage(1); }}><RotateCcw className="size-4 shrink-0" /> Atur ulang</button>
        </ChipRow>
      ) : null}
      <p className="mb-2 text-xs tabular-nums text-muted">{sites.length} site ditemukan</p>
      {sites.length ? (
        <ul className="grid min-w-0 grid-cols-1 items-stretch gap-2 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {visibleSites.map((s) => (
            <li key={s.id} className="min-w-0">
              <Card className="relative flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl p-0 transition-colors hover:border-steel/50 focus-within:border-steel sm:p-0">
                <button type="button" aria-haspopup="dialog" aria-label={`Lihat detail site ${s.nama}`} onClick={() => setDetail(s)}
                  className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
                <ChevronRight className="pointer-events-none absolute right-2 top-2.5 z-[1] size-4 text-muted" aria-hidden="true" />
                <div className="pointer-events-none relative z-[1] flex min-w-0 items-start gap-2 px-2.5 pr-7 pt-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[15px] font-semibold leading-snug text-ink" title={s.nama}>{s.nama}</p>
                    <p className="truncate text-xs text-muted" title={[s.kode, s.lokasi].filter(Boolean).join(" · ")}>
                      {s.kode}{s.lokasi ? ` · ${s.lokasi}` : ""}
                    </p>
                  </div>
                  {s.aktif ? <Badge tone="ok" className="shrink-0 whitespace-nowrap">Aktif</Badge> : <Badge tone="danger" className="shrink-0 whitespace-nowrap">Nonaktif</Badge>}
                </div>
                <div className="pointer-events-none relative z-[1] mx-3 mt-2 grid grid-cols-3 items-stretch gap-1.5">
                  <div className="min-w-0 rounded-lg bg-soft/50 px-2 py-1.5">
                    <p className="whitespace-nowrap text-[15px] font-bold leading-snug tabular-nums text-ink">{s.units.toLocaleString("id-ID")}</p>
                    <p className="text-[11px] leading-tight text-muted">unit</p>
                  </div>
                  <div className="min-w-0 rounded-lg bg-soft/50 px-2 py-1.5">
                    <p className="whitespace-nowrap text-[15px] font-bold leading-snug tabular-nums text-ink">{s.users.toLocaleString("id-ID")}</p>
                    <p className="text-[11px] leading-tight text-muted">pengguna</p>
                  </div>
                  <div className="min-w-0 rounded-lg bg-soft/50 px-2 py-1.5">
                    <p className="whitespace-nowrap text-[15px] font-bold leading-snug tabular-nums text-ink">{s.events.toLocaleString("id-ID")}</p>
                    <p className="text-[11px] leading-tight text-muted">catatan riwayat</p>
                  </div>
                </div>
                <div className="mt-auto h-2 shrink-0" aria-hidden="true" />
              </Card>
            </li>
          ))}
        </ul>
      ) : <div className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-sm text-muted">Tidak ada site yang cocok.</div>}
      <div className="mt-2 flex min-w-0 flex-col gap-1.5 rounded-2xl border border-line bg-card px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs tabular-nums text-muted">{sites.length ? start + 1 : 0}–{Math.min(start + perPage, sites.length)} dari {sites.length} site</p>
        <PageControls page={currentPage} pageCount={pageCount} perPage={perPage}
          onPage={setPage} onPerPage={(value) => { setPerPage(value); setPage(1); }}
          sizes={[10, 20, 50]} noun="Site" />
      </div>
      <Modal open={detail !== null} title={detail ? `Detail site · ${detail.nama}` : "Detail site"}
        description={detail ? [detail.kode, detail.lokasi].filter(Boolean).join(" · ") : undefined} onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-2">
            <dl className="grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
              {([
                ["Nama site", detail.nama],
                ["Kode", detail.kode],
                ["Lokasi", detail.lokasi || "-"],
                ["Status site", detail.aktif ? "Aktif" : "Nonaktif"],
                ["Unit", `${detail.units.toLocaleString("id-ID")} unit`],
                ["Pengguna", `${detail.users} pengguna`],
                ["Riwayat", `${detail.events.toLocaleString("id-ID")} catatan`],
              ] as [string, string][]).map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-xl border border-line bg-soft/50 px-3 py-2">
                  <dt className="truncate text-[11px] text-muted">{label}</dt>
                  <dd className="mt-0.5 break-words font-semibold leading-snug" title={value}>{value}</dd>
                </div>
              ))}
            </dl>
            <div data-slot="dialog-footer" className="grid grid-cols-1 items-stretch gap-2 border-t border-line pt-2.5 [&_button]:w-full [&_button]:justify-center">
              <RowAction kind="edit" aria-haspopup="dialog" aria-label={`Ubah site ${detail.nama}`}
                onClick={() => { const site = detail; setDetail(null); setEditing(site); }} />
            </div>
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
  const [copyFrom, setCopyFrom] = useState(site ? "" : (data.sites[0]?.kode ?? ""));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function save() {
    setBusy(true);
    setMessage(null);
    const result = await saveSite({ data: { id: site?.id ?? null, kode: kode.trim().toLowerCase(), nama, lokasi, aktif: aktif === "ya", copyFrom: copyFrom || null } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setBusy(false);
    setConfirm(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    await router.invalidate();
    showToast("Site tersimpan.");
    onClose();
  }

  return (
    <Modal open title={site ? `Ubah ${site.nama}` : "Tambah site"} onClose={onClose}>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (site?.aktif && aktif === "tidak") setConfirm(true);
          else void save();
        }}
      >
        <SectionCard title="Data site" description="Kode, nama, lokasi.">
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
          <SelectField
            label="Salin master dari"
            value={copyFrom}
            onChange={setCopyFrom}
            options={[{ value: "", label: "Mulai kosong" }, ...data.sites.map((s) => ({ value: s.kode, label: s.nama }))]}
          />
        )}
        {site ? (
          <SectionCard title="Hapus" description={data.sites.length <= 1 ? "Site terakhir tidak bisa dihapus." : "Site dan semua datanya dihapus permanen."}>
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
        description="Site hilang dari pemilih dan aksesnya ditolak (kecuali super admin). Data tetap tersimpan."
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
    if (!match) return;
    setBusy(true);
    setMessage(null);
    const result = await deleteSite({ data: { id: site.id, konfirmasiKode: typed } }).catch((err: unknown) => ({ ok: false as const, message: failText(err) }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    onOpenChange(false);
    await router.invalidate();
    showToast(`${result.nama} dihapus beserta datanya (${result.counts.units.toLocaleString("id-ID")} unit, ${result.counts.events.toLocaleString("id-ID")} riwayat).`);
    onDeleted();
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus site {site.nama}?</AlertDialogTitle>
          <AlertDialogDescription>
          Semua data site ini ikut terhapus permanen: <strong className="tabular-nums">{site.units.toLocaleString("id-ID")} unit</strong> dan{" "}
          <strong className="tabular-nums">{site.events.toLocaleString("id-ID")} riwayat</strong> (ganti part &amp; pembacaan HM), beserta master part, kerusakan, kategori, dan akses {site.users} user. Log aktivitas tetap disimpan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form
          className="space-y-2 pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <Field label={`Ketik kode site (${site.kode}) untuk konfirmasi`}>
            <Input value={typed} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setTyped(e.target.value)} className="font-mono" />
          </Field>
          {message ? <Alert tone="danger" title="Belum terhapus">{message}</Alert> : null}
          <DialogFooter className="mt-0">
            <AlertDialogCancel className={`${buttonClass("secondary")} min-h-9 w-full min-w-0 md:min-h-8`} disabled={busy}>
              Batal
            </AlertDialogCancel>
            <Button type="submit" variant="danger" aria-label="Hapus site permanen" loading={busy} loadingText="Menghapus…" disabled={!match} className="min-h-9 w-full min-w-0 md:min-h-8">
              Hapus
            </Button>
          </DialogFooter>
        </form>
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
  const activeCount=[user,site,aksi,entity,from,to].filter(Boolean).length;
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
    <Section title="Log" note="Aktivitas WITA, disimpan 365 hari.">
      <div className="mb-3 space-y-2 rounded-2xl border border-line bg-soft/50 p-2.5">
        <Toolbar className="lg:"
          search={<div className="relative min-w-0"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"/><Input className="pl-9" aria-label="Cari log" value={query} placeholder="Cari aktivitas" onChange={e=>setQuery(e.target.value)}/></div>}
          actions={<>
            <Button type="button" variant="secondary" aria-pressed={activeCount>0} className={activeCount?"border-steel bg-soft font-semibold":""} onClick={openFilters}><PageIcon className="size-4 shrink-0"/> Filter{activeCount?" ("+activeCount+")":""}</Button>
            <Button type="button" variant="secondary" aria-label="Atur ulang filter log" disabled={!activeCount&&!query} onClick={resetFilters}><RotateCcw className="size-4 shrink-0"/> Atur ulang</Button>
            <Button type="button" variant="secondary" aria-label="Unduh log Excel" title="Unduh log Excel" loading={exporting} disabled={!visible.length||busy} onClick={()=>void exportLog()}><Download className="size-4 shrink-0"/> Unduh Excel</Button>
          </>}
        />
        {activeCount>0?<ChipRow>{[
          user?["Pengguna: "+(data.users.find(u=>u.id===user)?.email??user),()=>setUser("")]:null,
          site?["Site: "+(data.sites.find(s=>s.kode===site)?.nama??site),()=>setSite("")]:null,
          aksi?["Aksi: "+aksiLabel(aksi),()=>setAksi("")]:null,
          entity?["Entitas: "+entity,()=>setEntity("")]:null,
          from?["Dari: "+from,()=>setFrom("")]:null,
          to?["Sampai: "+to,()=>setTo("")]:null
        ].filter((v):v is [string,()=>void]=>v!==null).map(([label,clear])=><button type="button" key={label} onClick={clear} aria-label={"Hapus filter "+label} title={label} className="inline-flex min-h-9 max-w-full items-center truncate whitespace-nowrap rounded-lg border border-steel bg-soft px-2.5 text-left text-xs font-semibold text-steel">{label} ×</button>)}</ChipRow>:null}
      </div>
      <Modal open={filterOpen} title="Filter log" description="Pilih, lalu terapkan." onClose={()=>setFilterOpen(false)}>
        <div className="min-w-0 space-y-2">
          <FormGrid>
            <SelectField label="Pengguna" value={draft.user} onChange={v=>setDraft(d=>({...d,user:v}))} options={[{value:"",label:"Semua pengguna"},...data.users.map(u=>({value:u.id,label:u.email}))]}/>
            <SelectField label="Site" value={draft.site} onChange={v=>setDraft(d=>({...d,site:v}))} options={[{value:"",label:"Semua site"},...data.sites.map(s=>({value:s.kode,label:s.nama}))]}/>
            <SelectField label="Aksi" value={draft.aksi} onChange={v=>setDraft(d=>({...d,aksi:v}))} options={[{value:"",label:"Semua aksi"},...AKSI.map(a=>({value:a,label:aksiLabel(a)}))]}/>
            <SelectField label="Entitas" value={draft.entity} onChange={v=>setDraft(d=>({...d,entity:v}))} options={[{value:"",label:"Semua entitas"},...[...new Set([...entities,...(draft.entity?[draft.entity]:[])])].map(v=>({value:v,label:v}))]}/>
            <DatePicker label="Dari tanggal" value={draft.from} onChange={v=>setDraft(d=>({...d,from:v}))}/>
            <DatePicker label="Sampai tanggal" value={draft.to} onChange={v=>setDraft(d=>({...d,to:v}))}/>
          </FormGrid>
          {invalidDates?<p role="alert" className="text-xs text-danger">Tanggal akhir tidak boleh sebelum tanggal awal.</p>:null}
          <FormActions><Button type="button" variant="secondary" aria-label="Atur ulang filter log" onClick={()=>setDraft({user:"",site:"",aksi:"",entity:"",from:"",to:""})}>Atur ulang</Button><Button type="button" variant="primary" disabled={invalidDates} onClick={()=>{setUser(draft.user);setSite(draft.site);setAksi(draft.aksi);setEntity(draft.entity);setFrom(draft.from);setTo(draft.to);setFilterOpen(false);}}>Terapkan</Button></FormActions>
        </div>
      </Modal>
      <p className="mb-2 text-xs tabular-nums text-muted" aria-live="polite">{!loaded&&busy?"Memuat log…":`${visible.length.toLocaleString("id-ID")} dari ${rows.length.toLocaleString("id-ID")} log dimuat`}</p>
      {error?<Alert tone="danger" title={error}><Button variant="secondary" onClick={()=>void load()}>Coba lagi</Button></Alert>:null}
      <ul className="grid min-w-0 grid-cols-1 items-stretch gap-1.5 rounded-2xl border border-line bg-soft/50 p-2" aria-label="Log aktivitas, terbaru di atas" aria-busy={busy}>
        {visible.map((r) => (
          <li key={r.id} className="min-w-0 [&>article]:h-full">
            <ListRow className="h-full"
              badge={r.before || r.after ? <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" /> : undefined}
              title={<span className="line-clamp-2" title={r.ringkasan}>{r.ringkasan}</span>}
              meta={<><span className="font-semibold tabular-nums text-ink">{r.at} WITA</span> · {r.user_email ?? "-"}{r.site ? ` · ${r.site}` : " · semua site"} · {aksiLabel(r.aksi)}</>}
              onOpen={r.before || r.after ? ()=>setSelected(r) : undefined} openLabel="Lihat detail log"
            />
          </li>
        ))}
        {!loaded && busy ? Array.from({length:5},(_,i)=><li key={i} role="status" aria-label="Memuat log" className="space-y-2 rounded-2xl border border-line bg-card p-2.5"><div className="h-4 w-2/3 max-w-full animate-pulse rounded bg-line/70 motion-reduce:animate-none"/><div className="h-3 w-1/2 max-w-full animate-pulse rounded bg-line/70 motion-reduce:animate-none"/></li>) : null}
        {loaded && !visible.length && !busy ? <li className="rounded-2xl border border-line bg-card p-2.5"><EmptyState compact message="Tidak ada log yang cocok. Ubah kata cari atau filter." /></li> : null}
      </ul>
      <Modal open={selected!==null} size="lg" title="Detail perubahan" description={selected?.ringkasan} onClose={()=>setSelected(null)}>
        <div className="min-w-0 space-y-2"><p className="text-xs text-muted">{selected?.at} · {selected?.user_email} · {selected?.site??"semua site"} · {selected?.entitas} #{selected?.entitas_id}</p>
        {changes.map(k=><div key={k} className="rounded-2xl border border-line bg-card p-2.5"><p className="mb-1 text-xs font-semibold">{k}</p><div className="grid gap-2 sm:grid-cols-2"><div className="min-w-0"><p className="text-xs text-muted">Sebelum</p><pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-all rounded-lg bg-soft p-2 text-xs">{display(before[k])}</pre></div><div className="min-w-0"><p className="text-xs text-muted">Sesudah</p><pre className="whitespace-pre-wrap break-all text-xs">{display(after[k])}</pre></div></div></div>)}
        {!changes.length?<p className="text-xs text-muted">Tidak ada perubahan nilai yang tercatat.</p>:null}</div>
      </Modal>
      {more ? (
        <div className="mt-2 flex min-w-0 flex-col gap-2 rounded-2xl border border-line bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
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
 <label className="flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-soft/50 px-3 py-2 text-sm font-medium"><span className="min-w-0 break-words">Keluar otomatis setelah tidak aktif</span><input type="checkbox" aria-label="Keluar otomatis setelah tidak aktif" className="h-5 w-5 shrink-0 accent-steel" checked={policy.enabled} onChange={e=>setPolicy(p=>({...p,enabled:e.target.checked}))}/></label>
 <FormGrid className="sm:grid-cols-3">
 {([{key:"admin_minutes",label:"Admin",options:[15,30,60,120]},{key:"viewer_minutes",label:"Lihat saja",options:[30,60,120]},{key:"warning_minutes",label:"Peringatan",options:[1,2,5]}] as const).map(item=><label key={item.key} className="space-y-1 text-xs font-medium"><span>{item.label}</span><select className="h-9 w-full min-w-0 rounded-lg border border-field bg-card px-2.5 text-[13px] font-medium md:h-8" disabled={!policy.enabled&&item.key!=="warning_minutes"} value={policy[item.key]} onChange={e=>setPolicy(p=>({...p,[item.key]:Number(e.target.value)}))}>{[...new Set([...item.options,policy[item.key]])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n} menit</option>)}</select></label>)}
 </FormGrid>
 <p className="text-xs leading-relaxed text-muted">Pengguna yang tidak aktif selama batas di atas akan dikeluarkan otomatis dan tercatat di Log sebagai “Keluar otomatis setelah tidak aktif”. Berlaku juga untuk sesi yang sedang berjalan.</p>
 {message?<p role="status" className="text-xs text-muted">{message}</p>:null}
 <FormActions><button type="button" disabled={busy} aria-label="Simpan pengaturan sesi" className={buttonClass("primary")} onClick={async()=>{setBusy(true);setMessage("");try{await saveSessionSecurity({data:policy});setMessage("Pengaturan disimpan.");await router.invalidate();}catch{setMessage("Pengaturan gagal disimpan.");}finally{setBusy(false);}}}>{busy?"Menyimpan…":"Simpan pengaturan sesi"}</button></FormActions>
 </div></Section>;
}
