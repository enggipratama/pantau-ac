/** Workbook for site-scoped master data. Identifiers remain stable on re-import. */
import type { WorkBook } from "xlsx";
import { todayInWita } from "./engine.ts";

type Status = "Aktif" | "Nonaktif";
export type MasterUpload = {
  units: Array<{ cn: string; model: string; eqType: string; kategori: string; section: string; status: Status | null; avgOverride: number | null }>;
  components: Array<{ nama: string; spoHm: number | null; brand: string; status: Status | null }>;
  problems: Array<{ nama: string; workCategoryName?:string }>;
  categories: Array<{ nama: string; avgHmHari: number | null }>;
};
export const emptyMasterUpload = (): MasterUpload => ({ units: [], components: [], problems: [], categories: [] });

const SCHEMAS = {
  UNIT: ["CN_UNIT", "EQ_MODEL", "EQ_TYPE", "KATEGORI", "SECTION", "STATUS", "AVG_HM_HARI"],
  KOMPONEN: ["NAMA_KOMPONEN", "SPO_HM", "BRAND", "STATUS"],
  JENIS_PEKERJAAN: ["NAMA_JENIS_PEKERJAAN","KATEGORI_PEKERJAAN"],
  KATEGORI: ["NAMA_KATEGORI", "AVG_HM_HARI"],
} as const;
type Sheet = keyof typeof SCHEMAS;
export type MasterSheet = Sheet;
const SHEET_ALIASES: Record<Sheet, string[]> = {
  UNIT: ["UNIT","MASTER_UNIT"],
  KOMPONEN: ["KOMPONEN","PART","MASTER_KOMPONEN"],
  JENIS_PEKERJAAN: ["JENIS_PEKERJAAN","KERUSAKAN","PROBLEM","MASTER_KERUSAKAN"],
  KATEGORI: ["KATEGORI","MASTER_KATEGORI"],
};
const norm = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/\s+/g, "_");
const plain = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");
const canonicalHeader = (v: unknown, name: Sheet) => {
  const h = norm(v);
  if (name === "JENIS_PEKERJAAN" && ["NAMA_KERUSAKAN","NAMA_PROBLEM","PROBLEM","JENIS_PEKERJAAN"].includes(h)) return "NAMA_JENIS_PEKERJAAN";
  return h;
};
const numeric = (v: unknown, min: number, max: number, integer = false): number | null => {
  const text = String(v ?? "").trim();
  if (!text) return null;
  let n: number;
  if (typeof v === "number") n = v;
  else if (integer && /^\d{1,3}(?:\.\d{3})+$/.test(text)) n = Number(text.replace(/\./g, ""));
  else if (/^\d+(?:[.,]\d+)?$/.test(text)) n = Number(text.replace(",", "."));
  else return NaN;
  return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : NaN;
};
const parseStatus = (v: unknown): Status | null | undefined => {
  const s = plain(v).toLowerCase();
  return !s ? null : s === "aktif" ? "Aktif" : s === "nonaktif" ? "Nonaktif" : undefined;
};

/** One workbook can contain all four groups or only the currently filtered tab. */
export async function buildMasterWorkbook(data: MasterUpload, site: string, sheetOnly?: Sheet, scope = "Semua data") {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  const rows: Record<Sheet, unknown[][]> = {
    UNIT: data.units.map(v => [v.cn, v.model, v.eqType, v.kategori, v.section, v.status ?? "", v.avgOverride ?? ""]),
    KOMPONEN: data.components.map(v => [v.nama, v.spoHm ?? "", v.brand, v.status ?? ""]),
    JENIS_PEKERJAAN: data.problems.map(v => [v.nama,v.workCategoryName??""]),
    KATEGORI: data.categories.map(v => [v.nama, v.avgHmHari ?? ""]),
  };
  for (const name of (sheetOnly ? [sheetOnly] : Object.keys(SCHEMAS) as Sheet[])) {
    const sheet = XLSX.utils.aoa_to_sheet([Array.from(SCHEMAS[name]), ...rows[name]]);
    sheet["!cols"] = SCHEMAS[name].map(header => ({ wch: header.startsWith("NAMA_") || header === "EQ_MODEL" ? 32 : Math.max(18, header.length + 3) }));
    if (sheet["!ref"]) sheet["!autofilter"] = { ref: sheet["!ref"] };
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  const meta = XLSX.utils.aoa_to_sheet([["SITE", site], ["JENIS_FILE","MASTER"], ["CAKUPAN",scope], ["TANGGAL",todayInWita()]]);
  meta["!cols"] = [{ wch: 20 }, { wch: 60 }];
  XLSX.utils.book_append_sheet(book, meta, "META");
  return book;
}

export async function downloadMasterWorkbook(data: MasterUpload, site: string, sheetOnly?: Sheet, scope?: string) {
  const XLSX = await import("xlsx");
  const book = await buildMasterWorkbook(data, site, sheetOnly, scope);
  XLSX.writeFile(book, `MEKTEK-Master-${site.replace(/[^a-z0-9-]/gi, "-").slice(0, 24)}-${sheetOnly ? sheetOnly.toLowerCase().replace(/_/g, "-") + "-" : ""}${todayInWita()}.xlsx`);
}

export async function downloadMasterTemplate() {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  for (const [name, headers] of Object.entries(SCHEMAS)) {
    const sheet = XLSX.utils.aoa_to_sheet([Array.from(headers)]);
    sheet["!cols"] = headers.map(header => ({ wch: header.startsWith("NAMA_") || header === "EQ_MODEL" ? 32 : Math.max(18, header.length + 3) }));
    if (sheet["!ref"]) sheet["!autofilter"] = { ref: sheet["!ref"] };
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  const notes = XLSX.utils.aoa_to_sheet([
    ["MEKTEK — TEMPLATE IMPORT MASTER DATA"],
    ["1. Isi sheet UNIT, KOMPONEN, JENIS_PEKERJAAN, atau KATEGORI. Boleh hanya satu sheet."],
    ["2. Pertahankan CN_UNIT/nama master sebagai identitas. Nama baru menambah data, bukan mengganti identitas lama."],
    ["3. Pilih Tambah & perbarui untuk mengubah data yang ada. Pilih Tambah saja untuk melewati data yang ada."],
    ["4. Kolom kosong mempertahankan data lama. Untuk menghapus nilai yang sudah terisi, gunakan Ubah pada aplikasi."],
    ["5. STATUS: Aktif atau Nonaktif. AVG_HM_HARI: 0–24. SPO_HM: bilangan bulat 0–1.000.000."],
    ["6. Kategori wajib untuk unit baru (nama terdaftar atau EQ_TYPE yang cocok unik). Kolom kosong pada unit lama tetap dipertahankan. HM/hari kategori 0 = acuan belum tersedia."],
    ["7. Tinjau perubahan sebelum menyimpan. Maksimal 2.000 baris, tidak ada penghapusan otomatis."],
    ["8. Pastikan site tujuan benar. File ekspor dari site lain ditolak."],
    [],
    ["SHEET", "CONTOH KOLOM", "CONTOH NILAI"],
    ["UNIT", "CN_UNIT / EQ_MODEL / EQ_TYPE / KATEGORI / SECTION / STATUS / AVG_HM_HARI", "DT001 / FMX440 / DUMP TRUCK / DUMP TRUCK / PPS / Aktif / 12"],
    ["KOMPONEN", "NAMA_KOMPONEN / SPO_HM / BRAND / STATUS", "COMPRESSOR / 8000 / DENSO / Aktif"],
    ["JENIS_PEKERJAAN", "NAMA_JENIS_PEKERJAAN / KATEGORI_PEKERJAAN", "PS 250 / PS 250 (kategori wajib untuk pekerjaan baru, tersedia di site)"],
    ["KATEGORI", "NAMA_KATEGORI / AVG_HM_HARI", "DUMP TRUCK / 12"],
  ]);
  notes["!cols"] = [{ wch: 98 }, { wch: 85 }, { wch: 75 }];
  XLSX.utils.book_append_sheet(book, notes, "PETUNJUK");
  XLSX.writeFile(book, "MEKTEK-Template-Import-Master.xlsx");
}

export async function parseMasterWorkbook(buffer: ArrayBuffer): Promise<{ data: MasterUpload; errors: string[]; count: number; sourceSite: string | null }> {
  const XLSX = await import("xlsx");
  const book: WorkBook = XLSX.read(buffer, { type: "array" });
  const data = emptyMasterUpload(), errors: string[] = [];
  let count = 0;
  const metaName = book.SheetNames.find(s => norm(s) === "META");
  const meta = metaName ? XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[metaName], { header: 1, defval: "", raw: true }) : [];
  const sourceSite = plain(meta.find(row => norm(row[0]) === "SITE")?.[1]).toLowerCase() || null;
  if (sourceSite && !/^[a-z0-9][a-z0-9-]{1,19}$/.test(sourceSite)) errors.push("Kode site pada sheet META tidak valid.");
  const sourceKind = norm(meta.find(row => norm(row[0]) === "JENIS_FILE")?.[1]);
  if (sourceKind && sourceKind !== "MASTER") errors.push("File bukan data master. Gunakan menu impor yang sesuai.");
  for (const name of Object.keys(SCHEMAS) as Sheet[]) {
    const sheetNames = book.SheetNames.filter(s => SHEET_ALIASES[name].includes(norm(s)));
    if (!sheetNames.length) continue;
    if (sheetNames.length > 1) { errors.push(`Sheet ${name}: terdapat beberapa sheet untuk jenis data yang sama.`); continue; }
    const sheetName = sheetNames[0];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheetName], { header: 1, defval: "", raw: true });
    const expected = SCHEMAS[name] as readonly string[];
    const actual = (matrix[0] ?? []).map(v => canonicalHeader(v,name));
    const recognized = actual.filter(h => expected.includes(h));
    if (!recognized.includes(expected[0]) || (name!=="JENIS_PEKERJAAN" && expected.length > 1 && recognized.length < 2)) {
      errors.push(`Sheet ${sheetName}: kolom wajib ${expected[0]} dan setidaknya satu kolom data yang akan diubah.`);
      continue;
    }
    if (new Set(recognized).size !== recognized.length) { errors.push(`Sheet ${sheetName}: terdapat kolom master ganda.`); continue; }
    const get = (row: unknown[], key: string) => row[actual.indexOf(key)];
    for (let i = 1; i < matrix.length; i++) {
      const row = matrix[i] ?? [];
      if (row.every(cell => !plain(cell))) continue;
      count++;
      if (count > 2000) return { data: emptyMasterUpload(), errors: ["Maksimal 2.000 baris Master Data per file. Pecah Excel menjadi beberapa file."], count, sourceSite };
      const at = `${sheetName} baris ${i + 1}`;
      if (name === "UNIT") {
        const cn = plain(get(row,"CN_UNIT")).toUpperCase();
        const model = plain(get(row,"EQ_MODEL")), eqType = plain(get(row,"EQ_TYPE")), kategori = plain(get(row,"KATEGORI")), section = plain(get(row,"SECTION"));
        const status = parseStatus(get(row,"STATUS")), avgOverride = numeric(get(row,"AVG_HM_HARI"),0,24);
        if (!cn || cn.length > 40 || [model,eqType,kategori,section].some(s => s.length > 120) || status === undefined || Number.isNaN(avgOverride)) {
          errors.push(`${at}: CN_UNIT wajib, status Aktif/Nonaktif, dan AVG_HM_HARI 0–24.`); continue;
        }
        data.units.push({ cn,model,eqType,kategori,section,status,avgOverride });
      } else if (name === "KOMPONEN") {
        const nama = plain(get(row,"NAMA_KOMPONEN")), spoHm = numeric(get(row,"SPO_HM"),0,1_000_000,true), brand = plain(get(row,"BRAND")), status = parseStatus(get(row,"STATUS"));
        if (!nama || nama.length > 120 || brand.length > 120 || Number.isNaN(spoHm) || status === undefined) {
          errors.push(`${at}: nama part wajib, SPO_HM harus bilangan bulat 0–1.000.000, status Aktif/Nonaktif.`); continue;
        }
        data.components.push({ nama,spoHm,brand,status });
      } else if (name === "JENIS_PEKERJAAN") {
        const nama = plain(get(row,"NAMA_JENIS_PEKERJAAN"));
        if (!nama || nama.length > 120) { errors.push(`${at}: nama jenis pekerjaan wajib (maks. 120 karakter).`); continue; }
        const workCategoryName=plain(get(row,"KATEGORI_PEKERJAAN"));
        if(workCategoryName.length>80){errors.push(`${at}: nama kategori pekerjaan maksimal 80 karakter.`);continue;}
        data.problems.push({ nama,...(workCategoryName?{workCategoryName}:{}) });
      } else {
        const nama = plain(get(row,"NAMA_KATEGORI")), avgHmHari = numeric(get(row,"AVG_HM_HARI"),0,24);
        if (!nama || nama.length > 120 || Number.isNaN(avgHmHari)) { errors.push(`${at}: nama wajib dan AVG_HM_HARI 0–24.`); continue; }
        data.categories.push({ nama,avgHmHari });
      }
    }
  }
  if (!count) errors.push("Tidak ada data. Isi sheet UNIT, KOMPONEN, JENIS_PEKERJAAN, atau KATEGORI.");
  return { data, errors, count, sourceSite };
}
