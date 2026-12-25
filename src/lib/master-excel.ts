/** Workbook used by Data Master. Only UNIT, KOMPONEN, KERUSAKAN and KATEGORI are imported. */
import type { WorkBook } from "xlsx";

export type MasterUpload = {
  units: Array<{ cn: string; model: string; eqType: string; kategori: string; section: string; status: "Aktif" | "Nonaktif"; avgOverride: number | null }>;
  components: Array<{ nama: string; spoHm: number; brand: string; status: "Aktif" | "Nonaktif" }>;
  problems: Array<{ nama: string }>;
  categories: Array<{ nama: string; avgHmHari: number }>;
};
export const emptyMasterUpload = (): MasterUpload => ({ units: [], components: [], problems: [], categories: [] });

const SCHEMAS = {
  UNIT: ["CN_UNIT", "EQ_MODEL", "EQ_TYPE", "KATEGORI", "SECTION", "STATUS", "AVG_HM_HARI"],
  KOMPONEN: ["NAMA_KOMPONEN", "SPO_HM", "BRAND", "STATUS"],
  KERUSAKAN: ["NAMA_KERUSAKAN"],
  KATEGORI: ["NAMA_KATEGORI", "AVG_HM_HARI"],
} as const;
type Sheet = keyof typeof SCHEMAS;

/** Export all four master groups of the ACTIVE site in one workbook. Can be re-imported in add-only mode. */
export async function downloadMasterWorkbook(data: MasterUpload, site: string) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  const rows: Record<Sheet, unknown[][]> = {
    UNIT: data.units.map((v) => [v.cn, v.model, v.eqType, v.kategori, v.section, v.status, v.avgOverride ?? ""]),
    KOMPONEN: data.components.map((v) => [v.nama, v.spoHm, v.brand, v.status]),
    KERUSAKAN: data.problems.map((v) => [v.nama]),
    KATEGORI: data.categories.map((v) => [v.nama, v.avgHmHari]),
  };
  for (const name of Object.keys(SCHEMAS) as Sheet[]) {
    const sheet = XLSX.utils.aoa_to_sheet([Array.from(SCHEMAS[name]), ...rows[name]]);
    sheet["!cols"] = SCHEMAS[name].map((header) => ({ wch: header.startsWith("NAMA_") || header === "EQ_MODEL" ? 32 : Math.max(18, header.length + 3) }));
    if (sheet["!ref"]) sheet["!autofilter"] = { ref: sheet["!ref"] };
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  XLSX.writeFile(book, `MEKTEK-Master-${site.replace(/[^a-z0-9-]/gi, "-").slice(0, 24)}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export async function downloadMasterTemplate() {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  for (const [name, headers] of Object.entries(SCHEMAS)) {
    const sheet = XLSX.utils.aoa_to_sheet([Array.from(headers)]);
    sheet["!cols"] = headers.map((header) => ({ wch: header.startsWith("NAMA_") || header === "EQ_MODEL" ? 32 : Math.max(18, header.length + 3) }));
    if (sheet["!ref"]) sheet["!autofilter"] = { ref: sheet["!ref"] };
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  const notes = XLSX.utils.aoa_to_sheet([
    ["MEKTEK — TEMPLATE IMPORT MASTER DATA"],
    ["1. Isi sheet UNIT, KOMPONEN, KERUSAKAN dan/atau KATEGORI. Boleh isi satu sheet saja."],
    ["2. Jangan ubah nama kolom. Jangan masukkan data contoh ke sheet utama."],
    ["3. Unit dengan CN_UNIT yang sama dan master dengan nama yang sama akan dilewati (tidak ditimpa)."],
    ["4. Impor hanya berlaku untuk site yang dipilih dan memerlukan akses Admin Site atau Superadmin."],
    ["5. STATUS: Aktif atau Nonaktif. AVG_HM_HARI: angka 0–24. SPO_HM: bilangan bulat 0–1.000.000."],
    ["6. Jika KATEGORI kosong pada UNIT, kategori ditentukan otomatis berdasarkan EQ_TYPE."],
    ["7. Maksimal 2000 baris dalam satu file. Jika ada baris tidak valid, seluruh import dibatalkan."],
    [],
    ["SHEET", "CONTOH KOLOM", "CONTOH NILAI"],
    ["UNIT", "CN_UNIT / EQ_MODEL / EQ_TYPE / KATEGORI / SECTION / STATUS / AVG_HM_HARI", "DT001 / FMX440 / DUMP TRUCK / DUMP TRUCK / PPS / Aktif / 12"],
    ["KOMPONEN", "NAMA_KOMPONEN / SPO_HM / BRAND / STATUS", "COMPRESSOR / 8000 / DENSO / Aktif"],
    ["KERUSAKAN", "NAMA_KERUSAKAN", "RUSAK"],
    ["KATEGORI", "NAMA_KATEGORI / AVG_HM_HARI", "DUMP TRUCK / 12"],
  ]);
  notes["!cols"] = [{ wch: 98 }, { wch: 85 }, { wch: 75 }];
  XLSX.utils.book_append_sheet(book, notes, "PETUNJUK");
  XLSX.writeFile(book, "MEKTEK-Template-Import-Master.xlsx");
}
const norm = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/\s+/g, "_");
const plain = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");
const number = (v: unknown, min: number, max: number, integer = false): number | null => {
  if (v === "" || v == null) return null;
  const n = typeof v === "number" ? v : Number(String(v).trim().replace(",", "."));
  return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : NaN;
};

export async function parseMasterWorkbook(buffer: ArrayBuffer): Promise<{ data: MasterUpload; errors: string[]; count: number }> {
  const XLSX = await import("xlsx");
  const book: WorkBook = XLSX.read(buffer, { type: "array" });
  const data = emptyMasterUpload();
  const errors: string[] = [];
  let count = 0;
  for (const name of Object.keys(SCHEMAS) as Sheet[]) {
    const sheetName = book.SheetNames.find((s) => norm(s) === name);
    if (!sheetName) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheetName], { header: 1, defval: "", raw: true });
    const expected = SCHEMAS[name] as readonly string[];
    const actual = (matrix[0] ?? []).map(norm);
    if (expected.some((h) => !actual.includes(h))) {
      errors.push(`Sheet ${name}: kolom wajib tidak lengkap (harus ${expected.join(", ")}).`);
      continue;
    }
    const get = (row: unknown[], key: string) => row[actual.indexOf(key)];
    for (let i = 1; i < matrix.length; i++) {
      const row = matrix[i] ?? [];
      if (row.every((cell) => !plain(cell))) continue;
      const at = `${name} baris ${i + 1}`;
      count++;
      if (count > 2000) return { data: emptyMasterUpload(), errors: ["Maksimal 2.000 baris Master Data per file. Pecah Excel menjadi beberapa file."], count };
      if (name === "UNIT") {
        const cn = plain(get(row, "CN_UNIT")).toUpperCase();
        const model = plain(get(row, "EQ_MODEL"));
        const eqType = plain(get(row, "EQ_TYPE"));
        const kategori = plain(get(row, "KATEGORI"));
        const section = plain(get(row, "SECTION"));
        const status = plain(get(row, "STATUS")) || "Aktif";
        const avgOverride = number(get(row, "AVG_HM_HARI"), 0, 24);
        if (!cn || cn.length > 40 || model.length > 120 || eqType.length > 120 || kategori.length > 120 || section.length > 120 || !["Aktif","Nonaktif"].includes(status) || Number.isNaN(avgOverride)) {
          errors.push(`${at}: CN_UNIT wajib, status Aktif/Nonaktif, dan AVG_HM_HARI 0–24.`); continue;
        }
        data.units.push({ cn, model, eqType, kategori, section, status: status as "Aktif" | "Nonaktif", avgOverride });
      }
      if (name === "KOMPONEN") {
        const nama = plain(get(row, "NAMA_KOMPONEN"));
        const spoHm = number(get(row, "SPO_HM"), 0, 1_000_000, true);
        const brand = plain(get(row, "BRAND"));
        const status = plain(get(row, "STATUS")) || "Aktif";
        if (!nama || nama.length > 120 || brand.length > 120 || spoHm == null || Number.isNaN(spoHm) || !["Aktif","Nonaktif"].includes(status)) {
          errors.push(`${at}: nama dan SPO_HM wajib, status Aktif/Nonaktif.`); continue;
        }
        data.components.push({ nama, spoHm, brand, status: status as "Aktif" | "Nonaktif" });
      }
      if (name === "KERUSAKAN") {
        const nama = plain(get(row, "NAMA_KERUSAKAN"));
        if (!nama || nama.length > 120) { errors.push(`${at}: nama jenis pekerjaan wajib (maks. 120 karakter).`); continue; }
        data.problems.push({ nama });
      }
      if (name === "KATEGORI") {
        const nama = plain(get(row, "NAMA_KATEGORI"));
        const avgHmHari = number(get(row, "AVG_HM_HARI"), 0, 24);
        if (!nama || nama.length > 120 || avgHmHari == null || Number.isNaN(avgHmHari)) { errors.push(`${at}: nama dan AVG_HM_HARI (0–24) wajib.`); continue; }
        data.categories.push({ nama, avgHmHari });
      }
    }
  }
  if (!count) errors.push("Tidak ada data. Isi sheet UNIT, KOMPONEN, KERUSAKAN, atau KATEGORI.");
  return { data, errors, count };
}
