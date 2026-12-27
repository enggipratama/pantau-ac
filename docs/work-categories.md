# Kategori pekerjaan (per site)

Master → Pekerjaan → Kelola kategori. Berbeda dari kategori unit/HM per hari.

- Bawaan tetap: PS 250, PS 500, PS 1000, PS 2000, GOH, Breakdown Schedule, Breakdown Unschedule, Periodic Inspection (8). Tidak dapat diubah/dihapus. Admin bisa membuat kategori tambahan, memilih aturan Terjadwal atau Breakdown tidak terencana. Kategori tambahan bisa diubah, atau dihapus hanya bila tidak digunakan.
- Di jenis pekerjaan, pilih kategori sekali (mis. Schedule Overhaul → GOH atau Breakdown Schedule sesuai kondisi sebenarnya). Catat tetap memilih **jenis pekerjaan**. Tidak ada input baru per unit atau pencatatan ulang. Nama lama, HM, tanggal, part dan mekanik tidak berubah karena kategori.
- Label lama yang jelas dikenali otomatis (alias PS, AC PANAS, BUS, GOH, PI, Breakdown Schedule). Label ambigu seperti SCHEDULE, SCH OVH, MID LIFE, TEMUAN PI perlu dikategorikan oleh admin; tidak otomatis menjadi breakdown.
- Planning Service menggunakan jenis PS dari kategori dan target nominal terakhir; catatan backlog bukan bukti service selesai. Konfirmasi acuan, rencana dan verifikasi realisasi tetap diperlukan. PS terverifikasi sebelumnya tidak diubah oleh klasifikasi master.
- Repeat Breakdown / PICA: hanya aturan Breakdown tidak terencana, minimal dua tanggal berbeda dalam 30 hari. PS, GOH, PI, Breakdown Schedule (terjadwal) tidak dihitung. PICA lama tidak dihapus; bukti yang berubah ditandai.
- Kontrol Pasca-Service: semua interval valid tetap dihitung HM-nya. Penggantian terjadwal di bawah target terlihat pada filter Terjadwal < target tanpa kewajiban evaluasi baru. Breakdown tidak terencana atau jenis yang belum jelas tetap dievaluasi. Evaluasi lama dibiarkan utuh, bukti perubahan dapat diperiksa.
- KPI menggunakan kategori pekerjaan saat ini untuk breakdown dan repeat; rata-rata lifetime tetap aktual/target, tidak dimanipulasi. Re-klasifikasi dapat mengubah angka analitik historis, tidak mengubah record asli.
- Excel master JENIS_PEKERJAAN mendukung kolom KATEGORI_PEKERJAAN (nama kategori yang sudah ada pada site). Kosong menjaga pengaturan lama, format Excel lama tetap diterima. Impor memakai pratinjau dan validasi; kategori tidak dikenal ditolak.
- Migration 0027 hanya menambah tabel kategori custom dan kolom pada master problems. Tidak backfill/ubah events. FK custom memastikan referensi antar-site tidak mungkin; copy master site dan hapus site mencakup kategori tambahan. Admin saja boleh menulis; pada standby yang belum dimigrasi, fitur pengelolaan dinonaktifkan dan klasifikasi lama tetap tersedia.

- Dashboard: Penggantian part per kategori menghitung satu catatan GANTI KOMPONEN yang memiliki part sebagai satu catatan (termasuk riwayat), mengikuti filter Section dan kategori site saat ini. Klik kategori → jenis pekerjaan asli → detail unit, tanggal, part dan HM. Catatan belum berkategori tetap dihitung terpisah; Update HM tidak dihitung. Jumlah PS terverifikasi tetap pada KPI, bukan grafik part.
