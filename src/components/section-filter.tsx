import { MultiPicker } from "@/components/multi-picker";
/** Label Section; site bukan pengganti Section. */
export function sectionOf(row: { section?: string | null; site?: string | null }): string {
  return row.section?.trim() || "Section belum diisi";
}

/**
 * Pilihan section unik terurut HANYA dari baris data site yang dipilih yang diteruskan
 * pemanggil (unit/part site itu). Bukan daftar general: section site lain
 * tidak boleh muncul di filter site ini (Enggi, 21 Des 2026).
 */
export function sectionOptions(rows: Iterable<{ section?: string | null; site?: string | null }>): string[] {
  return [...new Set([...rows].map(sectionOf))].sort((a, b) => a.localeCompare(b, "id"));
}

/** Kosong = semua section. Lebih dari satu = gabungan (PDL + PPS tampil dua-duanya). */
export function matchesSections(value: string, selected: readonly string[]): boolean {
  return selected.length === 0 || selected.includes(value);
}

export function sectionFilterLabel(selected: readonly string[]): string {
  if (selected.length === 0) return "Semua Section";
  return `Section: ${selected.join(", ")}`;
}

/**
 * Filter Section multi-pilih satu sistem untuk semua halaman (Enggi, 21 Des 2026):
 * checkbox di popup, bisa centang PDL + PPS sekaligus, popup tetap terbuka sampai
 * Selesai/klik luar. Ukuran trigger = standar tombol (fieldTriggerClass),
 * label lengkap, pilihan terpilih terbaca di trigger.
 */
export function SectionMultiPicker({
  value,
  options,
  onChange,
  label = "Section",
}: {
  value: string[];
  options: string[];
  onChange: (value: string[]) => void;
  label?: string;
}) {
  return <MultiPicker label={label} value={value} options={options.map(option=>({value:option,label:option}))} onChange={onChange} emptyLabel="Semua Section" searchPlaceholder="Cari Section" guidance="Centang Section. Kosong = semua." noResults="Section tidak ditemukan."/>;
}
