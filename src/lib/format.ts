const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function formatHm(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "-";
  return Math.round(value).toLocaleString("id-ID");
}

export function formatAvg(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "-";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toLocaleString("id-ID", { maximumFractionDigits: 1 });
}

export function formatDayCount(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "-";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toLocaleString("id-ID", { maximumFractionDigits: 1 });
}

export function formatAvgSource(source: "unit" | "kategori" | "kosong"): string {
  if (source === "unit") return "Khusus unit ini";
  if (source === "kategori") return "Rata-rata kategori";
  return "Belum ada";
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${BULAN[m - 1]} ${y}`;
}
