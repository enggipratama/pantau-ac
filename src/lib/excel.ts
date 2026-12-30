import { isRealIsoDate, type EventRec, type PartRow } from "@/lib/engine";
import { displaySisaHm } from "@/lib/part-display";
import { STATUS_LABEL } from "@/lib/status-label";
import { parseWholeHm, WHOLE_HM_MESSAGE } from "@/lib/strict-numbers";

/** SheetJS is ~400 kB; load it only when someone imports or exports Excel. */
async function loadXlsx() {
  return import("xlsx");
}

export type ImportRow = {
  excelRow?: number;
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

const MONITORING_HEADERS = ["NO","CN_UNIT","EQ_MODEL","EQ_TYPE","SITE","KATEGORI","SECTION","HM_TERAKHIR","TGL_HM_TERAKHIR","KOMPONEN","SPO_HM","TGL_GANTI","HM_GANTI","PROBLEM","NAMA_MEKANIK","LIFETIME_AKTUAL","LIFETIME_ESTIMASI","HM_PLAN_NEXT","HM_SISA","AVG_HM_HARI","AVG_SUMBER","SISA_HARI","TGL_DASAR","TGL_PLAN_NEXT","STATUS","CEK","AKTIF","KET","LIFETIME_RIWAYAT","STATUS_TINDAKAN"] as const;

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

export async function downloadWorkbook(parts: PartRow[], events: EventRec[], today: string, siteKode = "", brandName = "", report: "monitoring" | "activity" = "monitoring") {
  const XLSX = await loadXlsx();
  const monitoring = parts.map((part, index) => ({
    NO: index + 1,
    CN_UNIT: part.cn,
    EQ_MODEL: part.model,
    EQ_TYPE: part.eqType,
    SITE: part.site,
    KATEGORI: part.kategori,
    SECTION: part.section,
    HM_TERAKHIR: part.hmTerakhir,
    TGL_HM_TERAKHIR: part.tglHm,
    KOMPONEN: part.komponen,
    SPO_HM: blank(part.spoHm),
    TGL_GANTI: part.tglGanti,
    HM_GANTI: part.hmGanti,
    PROBLEM: part.problem,
    NAMA_MEKANIK: part.mechanicName ?? "",
    LIFETIME_AKTUAL: part.aktual,
    LIFETIME_ESTIMASI: part.estimasi,
    HM_PLAN_NEXT: blank(part.hmPlanNext),
    // Bertanda negatif bila lewat target, sama seperti kartu (engine tetap clamp untuk status/plan).
    HM_SISA: blank(displaySisaHm(part, today)),
    AVG_HM_HARI: round1(part.avg),
    AVG_SUMBER: part.avgSumber,
    SISA_HARI: round1(part.sisaHari),
    TGL_DASAR: part.tglDasar,
    TGL_PLAN_NEXT: part.tglPlan ?? "",
    STATUS: part.status ?? "",
    CEK: part.cek,
    AKTIF: part.aktif ? "TRUE" : "FALSE",
    KET: part.ket,
    LIFETIME_RIWAYAT: blank(part.lifetimeRiwayat),
    // Preserve legacy STATUS codes for existing Excel formulas; clarify human-readable status separately.
    STATUS_TINDAKAN: !part.aktif ? "Sudah diganti" : part.status ? STATUS_LABEL[part.status] : "Data belum lengkap",
  }));
  const input = [...events]
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.id - b.id)
    .map((event) => ({
      JENIS: event.jenis,
      CN_UNIT: event.cn,
      TANGGAL: event.tanggal,
    HM: blank(event.hm),
      KOMPONEN: event.komponen ?? "",
      PROBLEM: event.problem ?? "",
      NAMA_MEKANIK: event.mechanicName ?? "",
      NOTE: event.note ?? "",
    }));
  const book = XLSX.utils.book_new();
  const headers = report === "monitoring" ? MONITORING_HEADERS : INPUT_HEADERS;
  const rows = report === "monitoring" ? monitoring : input;
  const sheet = XLSX.utils.aoa_to_sheet([Array.from(headers)]);
  if (rows.length) XLSX.utils.sheet_add_json(sheet, rows, { header: Array.from(headers), skipHeader: true, origin: "A2" });
  sheet["!cols"] = headers.map((header) => ({ wch: header === "STATUS_TINDAKAN" ? 26 : header === "NOTE" ? 42 : header === "NAMA_MEKANIK" ? 32 : header === "KOMPONEN" || header === "PROBLEM" || header === "KET" ? 30 : Math.max(16, header.length + 3) }));
  if (sheet["!ref"]) sheet["!autofilter"] = { ref: sheet["!ref"] };
  XLSX.utils.book_append_sheet(book, sheet, report === "monitoring" ? "MONITORING" : "RIWAYAT_AKTIVITAS");
  if(siteKode)XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([["SITE",siteKode],["JENIS_FILE",report==="monitoring"?"MONITORING":"AKTIVITAS"]]),"META");
  XLSX.writeFile(book, `${fileSlug(brandName)}-${siteKode ? `${siteKode}-` : ""}${report === "monitoring" ? "laporan-monitoring" : "riwayat-aktivitas"}-${today}.xlsx`);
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
  const sheetName = book.SheetNames.find(name=>norm(name)==="INPUT") ?? book.SheetNames.find(name=>norm(name)==="RIWAYAT_AKTIVITAS") ?? book.SheetNames[0];
  if (!sheetName) return { rows: [], error: "File Excel tidak punya sheet." };
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheetName], { header: 1, raw: true, defval: "" });
  let headerAt = -1;
  for (let i = 0; i < Math.min(matrix.length, 20); i += 1) {
    if (headerIndex(matrix[i] ?? []) === 0) {
      headerAt = i;
      break;
    }
  }
  if (headerAt < 0) {
    return { rows: [], error: "Tidak ketemu kolom JENIS dan CN_UNIT. Pakai sheet INPUT." };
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
  if (dateCol < 0 || hmCol < 0) return { rows: [], error: "Kolom TANGGAL atau HM tidak ada." };

  if (matrix.length - headerAt - 1 > 12000) return { rows: [], error: "File memiliki terlalu banyak baris. Maksimal 8.000 data aktivitas per file (hapus baris kosong yang berlebihan)." };
  const rows: ImportRow[] = [];
  const problems: string[] = [];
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
    const where = `Baris ${excelRow}${cn ? ` (${cn})` : ""}`;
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
    if (!cn) return void problems.push(`${where}: CN unit kosong.`);
    if (cn.length>40 || [komponen,problem,mechanicName].some(value=>value.length>120)) return void problems.push(`${where}: teks melebihi batas panjang kolom (CN 40, part/pekerjaan/mekanik 120 karakter).`);
    if (!tanggal) return void problems.push(`${where}: tanggal ${dateGiven ? "tidak valid" : "kosong"}.`);
    if(note.length>1000)return void problems.push(`${where}: NOTE maksimal 1000 karakter.`);
    if(jenis==="UPDATE HM"&&komponen)return void problems.push(`${where}: KOMPONEN harus kosong untuk UPDATE HM.`);
    if (jenis === "UPDATE HM" && hm == null) return void problems.push(`${where}: angka HM wajib untuk UPDATE HM.`);
    rows.push({
      excelRow,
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
  if (rows.length + problems.length > 8000) return { rows: [], error: "Maksimal 8000 baris sekali impor.", sourceSite };
  if (problems.length) {
    const more = problems.length > 5 ? ` +${problems.length - 5} masalah lain.` : "";
    return { rows, error: `${problems.length} baris tidak bisa dibaca. ${problems.slice(0, 5).join(" ")}${more}`, problems: problems.slice(0, 200), invalidCount:problems.length, sourceSite };
  }
  if (!rows.length) return { rows: [], error: "Tidak ada baris yang bisa dibaca." };
  return { rows, ...(sourceSite?{sourceSite}:{}) };
}
