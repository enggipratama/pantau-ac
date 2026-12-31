# Audit data Pantau AC — 31 Desember 2026

Perbaikan pada development mengikuti temuan audit 14 poin. Data sumber, histori dan status evaluasi yang sudah tersimpan tidak diubah oleh rilis. Data sintetis digunakan untuk pengujian; temuan pada export lama bukan bukti koreksi live.

| Prioritas | Area | Perilaku yang dituju |
|---|---|---|
| Tinggi | HM, Catat, impor, PS | HM sumber tetap terlihat; angka/lintasan meragukan tidak menghasilkan umur, estimasi atau status pasti. Input angka baru divalidasi dengan aturan sama. |
| Tinggi | Umur part | Validasi interval pemasangan hingga penggantian berikutnya seragam, termasuk data HM lain di antaranya. Persentase menggunakan target HM Master kini. |
| Tinggi | Unit nonaktif | Prediksi kebutuhan dan prioritas berasal dari unit aktif; riwayat serta backlog aktual tetap tersedia. |
| Tinggi | Mekanik | Pilih dan simpan berdasarkan identitas karyawan pada site; nama historis ambigu tidak otomatis dikaitkan. |
| Tinggi | Backlog | Bukti lebih lama dari tanggal pembuatan membutuhkan konfirmasi dan alasan historis eksplisit; koreksi tanggal bukti terkait diperiksa. |
| Sedang | Catatan pekerjaan | Jumlah catatan bukan jumlah kunjungan, PS atau hari breakdown. |
| Sedang | Grafik pemasangan | Part belum lengkap dihitung sebagai kelompok tersendiri; data tanpa tanggal perkiraan tidak mendapat tanggal buatan. |
| Sedang | Filter mekanik | Filter individu menyertakan keterlibatan dalam tim; identitas terverifikasi dibedakan dari nama lama. |
| Sedang | Laporan | Cetak/PDF dan Excel menggunakan data dan filter laporan yang sama. |
| Sedang | Popup | Umur part historis hanya sampai tanggal ganti berikutnya, bukan sampai HM unit hari ini. |
| Sedang | HM/hari | Lintasan meter tidak wajar menahan rata-rata riwayat dan tidak mengubah acuan Master. |
| Sedang | Target umur | Tidak merekonstruksi target historis yang tidak diketahui. Standar Master saat ini dilabeli. Versi target historis memerlukan data sumber dan kebijakan terpisah. |
| Sedang | Tanggal batas | Tanggal target tercatat, estimasi tercapai dan perkiraan ganti dibedakan. |
| Rendah | Penempatan | Hari ini memprioritaskan tindakan aktual, grafik periode jelas terpisah, Tren dan Daftar menyediakan detail analisis/histori. |

## Yang tidak dilakukan
- Tidak mengubah atau mengisi pembacaan HM historis yang memerlukan pemeriksaan.
- Tidak menebak mekanik, kategori pekerjaan, atau target SPO sebelumnya.
- Tidak mengubah formula nominal PS atau menganggap part telah diganti hanya karena estimasi jatuh tempo.
- Tidak mengakses atau menjalankan migrasi terhadap produksi.
