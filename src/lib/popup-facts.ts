/** Free-text facts need a full row; numeric facts stay in compact tracks. */
const WIDE_LABEL = /^(?:mekanik(?:\s*\|.*)?|tim(?:\s*\|.*)?|jenis pekerjaan|catatan(?: unit)?|keterangan|data yang kurang|nama(?: site| part| kategori| jenis pekerjaan)?|email|akses|lokasi(?: kerja)?|tipe alat|penyebab|akar masalah|tindakan(?: perbaikan)?|hasil verifikasi|sumber acuan|status riwayat HM|rentang|target terlewat)$/i;

export function popupFactWide(label: string, value?: string): boolean {
  const field = label.trim();
  if (field.toLowerCase() === "jenis pekerjaan" && value !== undefined && value.length <= 24) return false;
  return WIDE_LABEL.test(field);
}
