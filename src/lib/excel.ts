import { isRealIsoDate, type EventRec, type PartRow } from "@/lib/engine";
import { displaySisaHm } from "@/lib/part-display";
import { STATUS_LABEL } from "@/lib/status-label";
import { parseWholeHm, WHOLE_HM_MESSAGE } from "@/lib/strict-numbers";
import { psActualMilestone, psIntervalAt, type PsRecord } from "@/lib/ps-planning";

/** SheetJS is ~400 kB; load it only when someone imports or exports Excel. */
async function loadXlsx() {
  return import("xlsx");
}

export type ImportRow = {
  excelRow?: number;
  excelSheet?: "Replace Part" | "Catat HM";
  jenis: "GANTI KOMPONEN" | "UPDATE HM";
  cn: string;
  tanggal: string;
  hm: number | null;
  komponen: string | null;
  problem: string | null;
  mechanicName?: string | null;
  note?: string | null;
};

const INPUT_HEADERS = ["JENIS", "CN_UNIT", "TANGGAL", "HM", "KOMPONEN", "PROBLEM", "NAMA_MEKANIK", "NOTE"] as const;

const REPLACE_HEADERS = ["JENIS","CN_UNIT","TANGGAL","HM","KOMPONEN","JENIS_PEKERJAAN","KATEGORI_PEKERJAAN","NAMA_MEKANIK","NOTE"] as const;
const HM_HEADERS = ["JENIS","CN_UNIT","TANGGAL","HM","JENIS_PEKERJAAN","KATEGORI_PEKERJAAN","NAMA_MEKANIK","NOTE"] as const;
const PS_HEADERS = ["CN_UNIT","SUMBER","STATUS","PS_TARGET","TARGET_HM","TANGGAL_RENCANA","MEKANIK_RENCANA","PS_AKTUAL","TARGET_HM_AKTUAL","HM_AKTUAL","TANGGAL_AKTUAL","MEKANIK_AKTUAL","ID_CATATAN_SUMBER","VERIFIKASI_UTC","DIVERIFIKASI_OLEH","NOTE","ALASAN_PS_SUSULAN","ALASAN_DIKEMBALIKAN"] as const;

export type PsExport = {available:boolean;records:readonly PsRecord[]};
type SheetUtils = Pick<typeof import("xlsx"),"utils">;
type ExportCell = string | number;
function appendRows(XLSX:SheetUtils,book:ReturnType<SheetUtils["utils"]["book_new"]>,name:string,headers:readonly string[],rows:Record<string,ExportCell>[]) {
  const sheet=XLSX.utils.aoa_to_sheet([Array.from(headers),...rows.map(row=>headers.map(h=>row[h]??""))]);
  sheet["!cols"]=headers.map(h=>({wch:h==="NOTE"||h.startsWith("ALASAN_")?42:h.includes("MEKANIK")||h.includes("PEKERJAAN")||h==="KOMPONEN"?32:Math.max(16,h.length+3)}));
  if(sheet["!ref"])sheet["!autofilter"]={ref:sheet["!ref"]};
  XLSX.utils.book_append_sheet(book,sheet,name);
}
const psName=(nominal:number)=>nominal===0?"Awal unit":psIntervalAt(nominal)!=null?"PS "+psIntervalAt(nominal):"";

/** Exactly two importable activity sheets, plus a read-only Planning Service report. */
export function buildActivityWorkbook(XLSX:SheetUtils,events:readonly EventRec[],siteKode:string,ps?:PsExport) {
  const book=XLSX.utils.book_new();
  const sorted=[...events].sort((a,b)=>a.tanggal.localeCompare(b.tanggal)||a.id-b.id);
  const activity=(event:EventRec)=>({
    JENIS:event.jenis,CN_UNIT:event.cn,TANGGAL:event.tanggal,HM:blank(event.hm),
    KOMPONEN:event.komponen??"",JENIS_PEKERJAAN:event.problem??"",
    KATEGORI_PEKERJAAN:event.workCategory?.label??"",NAMA_MEKANIK:event.mechanicName??"",NOTE:event.note??"",
  });
  appendRows(XLSX,book,"Replace Part",REPLACE_HEADERS,sorted.filter(e=>e.jenis==="GANTI KOMPONEN").map(activity));
  appendRows(XLSX,book,"Catat HM",HM_HEADERS,sorted.filter(e=>e.jenis==="UPDATE HM").map(activity));
  // The PS sheet never infers a completed job from an HM reading. A baseline,
  // pending realisation and verified work retain distinct statuses and targets.
  const records=ps?.available?[...ps.records].sort((a,b)=>a.cn.localeCompare(b.cn)||a.milestone-b.milestone||a.id-b.id):[];
  appendRows(XLSX,book,"Riwayat PS",PS_HEADERS,records.map(r=>{
    const hasActual=r.actualDate!=null&&r.actualHm!=null;
    return {
      CN_UNIT:r.cn,SUMBER:r.kind==="baseline"?"Acuan PS":"Planning Service",
      STATUS:r.kind==="baseline"?"Acuan":r.state==="verified"?"Terverifikasi":r.state==="pending"?"Perlu verifikasi":"Rencana",
      PS_TARGET:psName(r.milestone),TARGET_HM:r.milestone,TANGGAL_RENCANA:blank(r.plannedDate),MEKANIK_RENCANA:r.assignedName,
      PS_AKTUAL:hasActual?psName(psActualMilestone(r)):"",TARGET_HM_AKTUAL:hasActual?psActualMilestone(r):"",
      HM_AKTUAL:blank(r.actualHm),TANGGAL_AKTUAL:blank(r.actualDate),MEKANIK_AKTUAL:r.actualMechanicName,
      ID_CATATAN_SUMBER:blank(r.sourceEventId),VERIFIKASI_UTC:blank(r.verifiedAt),DIVERIFIKASI_OLEH:blank(r.verifiedByName),
      NOTE:r.note,ALASAN_PS_SUSULAN:r.catchUpReason??"",ALASAN_DIKEMBALIKAN:r.returnReason??"",
    };
  }));
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([
    ["SITE",siteKode],["JENIS_FILE","AKTIVITAS"],["FORMAT","SPLIT_V2"],
    ["RIWAYAT_PS",ps?.available?"Tersedia":"Planning Service belum tersedia"],
    ["KETERANGAN_PS","Riwayat PS bersumber dari Planning Service; sheet ini hanya laporan, tidak diimpor ulang sebagai aktivitas."],
    ["KETERANGAN_AKTIVITAS","Impor hanya Replace Part dan Catat HM. PS yang dicatat langsung tetap ada di jenis dan kategori pekerjaan masing-masing sheet."],
  ]),"META");
  return book;
}

const MONITORING_HEADERS = ["NO","CN_UNIT","EQ_MODEL","EQ_TYPE","SITE","KATEGORI","SECTION","HM_TERAKHIR","TGL_HM_TERAKHIR","KOMPONEN","SPO_HM","TGL_GANTI","HM_GANTI","PROBLEM","NAMA_MEKANIK","LIFETIME_AKTUAL","LIFETIME_ESTIMASI","HM_PLAN_NEXT","HM_SISA","AVG_HM_HARI","AVG_SUMBER","SISA_HARI","TGL_DASAR","TGL_PLAN_NEXT","STATUS","CEK","AKTIF","KET","LIFETIME_RIWAYAT","STATUS_TINDAKAN","STATUS_UNIT","TANGGAL_GANTI_BERIKUTNYA","HM_GANTI_BERIKUTNYA","VALIDASI_INTERVAL","ACUAN_TARGET_HM"] as const;

function blank(value: number | string | null | undefined): string | number {
  if (value == null || value === "") return "";
  return value;
}

function round1(value: number | null): number | "" {
  if (value == null || Number.isNaN(value)) return "";
  return Math.round(value * 10) / 10;
}

/** File-name part from the configured web name, e.g. "Monitor AC Tambang" -> "monitor-ac-tambang". */
export function fileSlug(name: string): string {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "data";
}

export async function downloadWorkbook(parts: PartRow[], events: EventRec[], today: string, siteKode = "", brandName = "", report: "monitoring" | "activity" = "monitoring", ps?:PsExport) {
  const XLSX = await loadXlsx();
  if(report==="activity"){
    XLSX.writeFile(buildActivityWorkbook(XLSX,events,siteKode,ps),`${fileSlug(brandName)}-${siteKode ? `${siteKode}-` : ""}riwayat-aktivitas-${today}.xlsx`);
    return;
  }
  const monitoring = parts.map((part, index) => {
    const operational=part.aktif&&part.unitStatus==="Aktif";
    return ({
    NO: index + 1,
    CN_UNIT: part.cn,
    EQ_MODEL: part.model,
    EQ_TYPE: part.eqType,
    SITE: part.site,
    KATEGORI: part.kategori,
    SECTION: part.section,
    HM_TERAKHIR: part.aktif?part.hmTerakhir:"",
    TGL_HM_TERAKHIR: part.aktif&&part.hmTerakhir!=null?part.tglHm:"",
    KOMPONEN: part.komponen,
    SPO_HM: blank(part.spoHm),
    TGL_GANTI: part.tglGanti,
    HM_GANTI: part.hmGanti,
    PROBLEM: part.problem,
    NAMA_MEKANIK: part.mechanicName ?? "",
    LIFETIME_AKTUAL: part.aktif?part.aktual:"",
    LIFETIME_ESTIMASI: operational?part.estimasi:"",
    HM_PLAN_NEXT: operational?blank(part.hmPlanNext):"",
    // Bertanda negatif bila lewat target, sama seperti kartu (engine tetap clamp untuk status/plan).
    HM_SISA: operational?blank(displaySisaHm(part, today)):"",
    AVG_HM_HARI: operational?round1(part.avg):"",
    AVG_SUMBER: operational?part.avgSumber:"",
    SISA_HARI: operational?round1(part.sisaHari):"",
    TGL_DASAR: operational?part.tglDasar:"",
    TGL_PLAN_NEXT: operational?part.tglPlan??"":"",
    STATUS: operational?part.status??"":"",
    CEK: part.cek,
    AKTIF: part.aktif ? "TRUE" : "FALSE",
    KET: part.ket,
    LIFETIME_RIWAYAT: blank(part.lifetimeRiwayat),
    // Preserve legacy STATUS codes for existing Excel formulas; clarify human-readable status separately.
    STATUS_TINDAKAN: !part.aktif ? (part.ket==="Tanggal perlu dicek"?part.ket:"Sudah diganti") : !operational?"Unit nonaktif":part.status ? STATUS_LABEL[part.status] : "Data belum lengkap",
    STATUS_UNIT: part.unitStatus??"",
    TANGGAL_GANTI_BERIKUTNYA: part.lifetimeReplacementDate??"",
    HM_GANTI_BERIKUTNYA: part.lifetimeReplacementHm??"",
    VALIDASI_INTERVAL: part.lifetimeIssue??part.hmQualityIssue??"",
    ACUAN_TARGET_HM: "Master saat ini",
  });});
  const book = XLSX.utils.book_new();
  const headers = MONITORING_HEADERS;
  const rows = monitoring;
  const sheet = XLSX.utils.aoa_to_sheet([Array.from(headers)]);
  if (rows.length) XLSX.utils.sheet_add_json(sheet, rows, { header: Array.from(headers), skipHeader: true, origin: "A2" });
  sheet["!cols"] = headers.map((header) => ({ wch: header === "STATUS_TINDAKAN" ? 26 : header === "NAMA_MEKANIK" ? 32 : header === "KOMPONEN" || header === "PROBLEM" || header === "KET" ? 30 : Math.max(16, header.length + 3) }));
  if (sheet["!ref"]) sheet["!autofilter"] = { ref: sheet["!ref"] };
  XLSX.utils.book_append_sheet(book, sheet, "MONITORING");
  if(siteKode)XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([["SITE",siteKode],["JENIS_FILE","MONITORING"]]),"META");
  XLSX.writeFile(book, `${fileSlug(brandName)}-${siteKode ? `${siteKode}-` : ""}laporan-monitoring-${today}.xlsx`);
}

/** Blank import template: examples belong to PETUNJUK, never to INPUT. */
export async function downloadActivityTemplate() {
  const XLSX = await loadXlsx();
  const book = XLSX.utils.book_new();
  const input = XLSX.utils.aoa_to_sheet([Array.from(INPUT_HEADERS)]);
  input["!cols"] = [ { wch: 22 }, { wch: 20 }, { wch: 17 }, { wch: 15 }, { wch: 28 }, { wch: 36 }, { wch: 27 }, { wch: 42 } ];
  XLSX.utils.book_append_sheet(book, input, "INPUT");
  const guide = XLSX.utils.aoa_to_sheet([
    ["PANDUAN TEMPLATE IMPORT AKTIVITAS MEKTEK"],
    ["1. Isi hanya sheet INPUT. Jangan mengubah nama kolom."],
    ["2. JENIS harus UPDATE HM atau GANTI KOMPONEN."],
    ["3. CN_UNIT harus sudah terdaftar pada site yang dipilih."],
    ["4. TANGGAL gunakan YYYY-MM-DD; HM harus berupa bilangan bulat (0–10.000.000). Teks ribuan harus memakai titik dengan pengelompokan tepat, contoh 1.000. Desimal ditolak."],
    ["HM kosong hanya untuk GANTI KOMPONEN sebagai riwayat belum lengkap. Umur dan jadwal terkait belum dapat dihitung."],
    ["Nama mekanik diisi untuk GANTI KOMPONEN. UPDATE HM boleh diisi PROBLEM, NAMA_MEKANIK (jika ada pekerjaan), NOTE; KOMPONEN tetap kosong."],
    ["Jenis pekerjaan mengikuti master site. Alias PS1–PS4, GOH, PI diterima bila cocok unik."],
    ["5. Baris contoh di bawah hanya panduan dan TIDAK akan diimpor."],
    [],
    Array.from(INPUT_HEADERS),
    ["UPDATE HM", "DT001", "2026-11-19", 15200, "", "PI", "BUDI", "Inspeksi AC tanpa ganti part"],
    ["GANTI KOMPONEN", "DT001", "2026-11-19", 15200, "COMPRESSOR", "RUSAK", "BUDI"],
  ]);
  guide["!cols"] = [ { wch: 58 }, { wch: 21 }, { wch: 18 }, { wch: 14 }, { wch: 28 }, { wch: 30 }, { wch: 25 } ];
  XLSX.utils.book_append_sheet(book, guide, "PETUNJUK");
  XLSX.writeFile(book, "MEKTEK-Template-Import-Aktivitas.xlsx");
}

function norm(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");
}

/**
 * Excel cell → real YYYY-MM-DD, or null. Accepts Excel serial numbers, ISO text
 * and day-first text (31/12/2026, 31-12-2026, 31.12.2026). Impossible dates
 * (2025-02-31, month 13) come back null so the row is rejected, not imported.
 */
export function excelDate(value: unknown): string | null {
  let iso: string | null = null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    iso = `${y}-${m}-${d}`;
  } else if (typeof value === "number" && Number.isFinite(value)) {
    if (value < 1 || value > 2958465) return null;
    const utc = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    iso = utc.toISOString().slice(0, 10);
  } else {
    const text = String(value ?? "").trim();
    if (!text) return null;
    const isoText = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[ T])/);
    const local = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (isoText) iso = `${isoText[1]}-${isoText[2].padStart(2, "0")}-${isoText[3].padStart(2, "0")}`;
    else if (local) iso = `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}`;
  }
  return iso && isRealIsoDate(iso) ? iso : null;
}

function headerIndex(cells: unknown[]): number {
  const names = cells.map(norm);
  const hasJenis = names.includes("JENIS");
  const hasCn = names.includes("CN_UNIT") || names.includes("CN");
  return hasJenis && hasCn ? 0 : -1;
}

function pick(names: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const index = names.indexOf(alias);
    if (index >= 0) return index;
  }
  return -1;
}

export type ActivityParseResult = { rows: ImportRow[]; error?: string; problems?: string[]; invalidCount?: number; sourceSite?: string };

export async function parseImport(buffer: ArrayBuffer): Promise<ActivityParseResult> {
  const XLSX = await loadXlsx();
  const book = XLSX.read(buffer, { type: "array", cellDates: false });
  return parseBook(XLSX, book);
}

type XlsxModule = Pick<typeof import("xlsx"), "utils" | "read">;

export function parseBook(XLSX: XlsxModule, book: ReturnType<XlsxModule["read"]>): ActivityParseResult {
  const metaName=book.SheetNames.find(name=>norm(name)==="META");
  const meta=metaName?XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[metaName],{header:1,defval:"",raw:true}):[];
  const sourceSite=String(meta.find(r=>norm(r[0])==="SITE")?.[1]??"").trim().toLowerCase()||undefined;
  const sourceKind=norm(meta.find(r=>norm(r[0])==="JENIS_FILE")?.[1]);
  if(sourceSite&&!/^[a-z0-9][a-z0-9-]{1,19}$/.test(sourceSite))return {rows:[],error:"Kode site pada META tidak valid."};
  if(sourceKind&&sourceKind!=="AKTIVITAS")return {rows:[],error:"File bukan riwayat aktivitas. Gunakan template INPUT."};
  const legacy=book.SheetNames.find(name=>norm(name)==="INPUT") ?? book.SheetNames.find(name=>norm(name)==="RIWAYAT_AKTIVITAS");
  const split=book.SheetNames.filter(name=>["REPLACE_PART","CATAT_HM"].includes(norm(name)));
  if(legacy&&split.length)return {rows:[],error:"File berisi format aktivitas lama dan baru. Gunakan salah satu agar tidak ada data ganda.",sourceSite};
  if(new Set(split.map(norm)).size!==split.length)return {rows:[],error:"Nama sheet aktivitas ganda.",sourceSite};
  const first=legacy??book.SheetNames.find(name=>!["META","PETUNJUK","RIWAYAT_PS"].includes(norm(name)));
  const sheets=split.length?split:first?[first]:[];
  if (!sheets.length) return { rows: [], error: "Tidak ada sheet aktivitas yang bisa diimpor. Riwayat PS hanya laporan.",sourceSite };
  const rows: ImportRow[] = [];
  const problems: string[] = [];
  let scanned=0;
  for(const sheetName of sheets){
    const excelSheet=split.length?(norm(sheetName)==="REPLACE_PART"?"Replace Part":"Catat HM"):undefined;
    const expectedKind=excelSheet==="Replace Part"?"GANTI KOMPONEN":excelSheet==="Catat HM"?"UPDATE HM":undefined;
    const prefix=excelSheet?excelSheet+" · ":"";
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheetName], { header: 1, raw: true, defval: "" });
    let headerAt = -1;
    for (let i = 0; i < Math.min(matrix.length, 20); i += 1) {
      if (headerIndex(matrix[i] ?? []) === 0) {
        headerAt = i;
        break;
      }
    }
    if (headerAt < 0) {
      return { rows: [], error: prefix+"Tidak ketemu kolom JENIS dan CN_UNIT. Pakai template aktivitas.",sourceSite };
    }
    const names = (matrix[headerAt] ?? []).map(norm);
    const jenisCol = pick(names, ["JENIS"]);
    const cnCol = pick(names, ["CN_UNIT", "CN"]);
    const dateCol = pick(names, ["TANGGAL", "TGL", "TGL_GANTI"]);
    const hmCol = pick(names, ["HM", "HM_GANTI", "HM_UNIT"]);
    const partCol = pick(names, ["KOMPONEN", "COMPONENT", "KOMPONEN_ID"]);
    const problemCol = pick(names, ["JENIS_PEKERJAAN", "PROBLEM"]);
    const mechanicCol = pick(names, ["NAMA_MEKANIK", "MEKANIK", "MECHANIC", "MECHANIC_NAME"]);
    const noteCol=pick(names,["NOTE","CATATAN"]);
    if (dateCol < 0 || hmCol < 0) return { rows: [], error: prefix+"Kolom TANGGAL atau HM tidak ada.",sourceSite };

    scanned+=matrix.length-headerAt-1;
    if (scanned > 12000) return { rows: [], error: "File memiliki terlalu banyak baris. Maksimal 8.000 data aktivitas per file (hapus baris kosong yang berlebihan).",sourceSite };
    matrix.slice(headerAt + 1).forEach((line, index) => {
      if (!line || line.every((cell) => String(cell ?? "").trim() === "")) return;
      const excelRow = headerAt + 2 + index;
      const hmRaw = line[hmCol];
      const dateRaw = line[dateCol];
      const cn = String(line[cnCol] ?? "").trim();
      const tanggal = excelDate(dateRaw);
      const komponen = partCol >= 0 ? String(line[partCol] ?? "").trim() : "";
      const problem = problemCol >= 0 ? String(line[problemCol] ?? "").trim() : "";
      const mechanicName = mechanicCol >= 0 ? String(line[mechanicCol] ?? "").trim() : "";
      const note=noteCol>=0?String(line[noteCol]??"").trim():"";
      const jenisText = String(line[jenisCol] ?? "").trim().toUpperCase();
      const dateGiven = String(dateRaw ?? "").trim() !== "";
      const where = `${prefix}Baris ${excelRow}${cn ? ` (${cn})` : ""}`;
      const parsedHm=parseWholeHm(hmRaw,true); // Strict Indonesian thousands notation only for workbook text.
      if(parsedHm.kind==="invalid"){
        problems.push(`${where}: ${WHOLE_HM_MESSAGE}`);
        return;
      }
      const hm=parsedHm.value;
      let jenis: ImportRow["jenis"] | null = null;
      if (["UPDATE HM","CATAT HM"].includes(jenisText)) jenis = "UPDATE HM";
      else if (["GANTI KOMPONEN","GANTI PART"].includes(jenisText)) jenis = "GANTI KOMPONEN";
      else if (!jenisText && komponen) jenis = "GANTI KOMPONEN";
      else if (!jenisText && cn) jenis = "UPDATE HM";
      if (!jenis) return void problems.push(`${where}: JENIS harus GANTI KOMPONEN atau UPDATE HM.`);
      if(expectedKind&&jenis!==expectedKind)return void problems.push(`${where}: jenis aktivitas tidak sesuai dengan nama sheet.`);
      if (!cn) return void problems.push(`${where}: CN unit kosong.`);
      if (cn.length>40 || [komponen,problem,mechanicName].some(value=>value.length>120)) return void problems.push(`${where}: teks melebihi batas panjang kolom (CN 40, part/pekerjaan/mekanik 120 karakter).`);
      if (!tanggal) return void problems.push(`${where}: tanggal ${dateGiven ? "tidak valid" : "kosong"}.`);
      if(note.length>1000)return void problems.push(`${where}: NOTE maksimal 1000 karakter.`);
      if(jenis==="UPDATE HM"&&komponen)return void problems.push(`${where}: KOMPONEN harus kosong untuk UPDATE HM.`);
      if (jenis === "UPDATE HM" && hm == null) return void problems.push(`${where}: angka HM wajib untuk UPDATE HM.`);
      rows.push({
        excelRow,
        ...(excelSheet?{excelSheet}:{}),
        jenis,
        cn,
        tanggal,
        hm,
        komponen: jenis === "GANTI KOMPONEN" ? komponen || null : null,
        problem: problem || null,
        mechanicName: jenis==="UPDATE HM"&&!problem?null:mechanicName || null,
        ...(note?{note}:{}),
      });
    });
  }
  if (rows.length + problems.length > 8000) return { rows: [], error: "Maksimal 8000 baris sekali impor.", sourceSite };
  if (problems.length) {
    const more = problems.length > 5 ? ` +${problems.length - 5} masalah lain.` : "";
    return { rows, error: `${problems.length} baris tidak bisa dibaca. ${problems.slice(0, 5).join(" ")}${more}`, problems: problems.slice(0, 200), invalidCount:problems.length, sourceSite };
  }
  if (!rows.length) return { rows: [], error: "Tidak ada baris yang bisa dibaca." };
  return { rows, ...(sourceSite?{sourceSite}:{}) };
}
