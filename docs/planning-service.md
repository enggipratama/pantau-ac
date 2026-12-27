# Planning Service PS

## Alur operasional

1. Update HM tetap menggunakan Catat HM yang sudah ada.
2. Admin site mengonfirmasi acuan PS terakhir satu kali. Target HM nominal PS dipisahkan dari HM aktual ketika pekerjaan dilakukan. Riwayat penggantian berjenis PS 250/500/1000/2000 hanya menjadi usulan acuan; catatan penggantian part sendiri bukan bukti seluruh PS telah selesai. Usulan yang cocok dan konsisten dapat dipilih dan dikonfirmasi sekaligus (maksimal 50 unit per transaksi). Untuk menghindari tebakan yang salah, selisih HM aktual dengan usulan target harus kurang dari 125 HM dan tidak ada konflik tanggal, HM atau jenis PS. Jika tidak memenuhi, gunakan konfirmasi per unit. Semua proposal diperiksa ulang saat penyimpanan; data berubah/terkonfirmasi menyebabkan seluruh batch ditolak, tanpa membuat ulang catatan HM/part.
3. Target berikutnya dihitung dari target nominal terakhir yang diverifikasi + 250 HM. Kelipatan 2000 = PS 2000, kelipatan 1000 = PS 1000, kelipatan 500 = PS 500, lainnya = PS 250. Tidak otomatis melompati PS yang belum diverifikasi, walaupun HM sudah lewat beberapa interval.
4. Planner boleh mengisi tanggal dan/atau mekanik. Keduanya opsional. Mekanik rencana tidak dianggap sebagai mekanik aktual.
5. Catat PS mengajukan realisasi (tanggal, HM, catatan jika ada). Data Catat yang cocok bisa menjadi sumber HM; nama aktual berasal dari pilihan karyawan atau relasi mekanik yang telah diverifikasi pada catatan PS tersebut.
6. Admin memverifikasi atau mengembalikan realisasi. Hanya verifikasi yang memajukan target, menyimpan bukti HM, dan menyelesaikan PS. Jika belum ada catatan HM yang cocok, verifikasi membuat UPDATE HM dalam transaksi yang sama, **bukan** catatan penggantian part baru. Riwayat Catat yang sudah ada tidak digandakan atau dihapus.
7. Apabila perlu, koreksi PS terakhir tanpa jadwal setelahnya. Verifikasi dibatalkan dengan alasan dan jejak audit; event HM/part asli tetap tersimpan.

## Perhitungan

Sisa HM = target nominal PS selanjutnya − HM terakhir tercatat. HM aktual mencapai target = jatuh tempo; lebih besar = lewat HM. Estimasi tanggal menggunakan HM terakhir, tanggal catatan, dan HM/hari acuan (override unit yang valid atau kategori). Ramalan yang lewat tidak dianggap sebagai HM aktual overdue; HM yang basi/tidak konsisten ditandai Cek HM. Realisasi menunggu verifikasi tidak menghilangkan status lewat HM.

## Data dan rollout

- Tabel baru `ps_service_plans` ditambahkan melalui migration expand-only 0023. Tidak melakukan backfill maupun perubahan data lama.
- Semua mutasi memakai akses admin site dan site ID hasil otorisasi; kunci transaksi mengikuti Catat/import HM. Sumber event yang ditautkan tidak dapat dihapus/diubah hingga koreksi PS melepaskan tautan.
- Role lihat saja dapat membaca jadwal tetapi tidak mengubahnya.
- Backup menggunakan pg_dump database penuh, termasuk tabel baru. Untuk produksi, pastikan tabel tersedia pada primary dan replica failover setelah migration/backup sync. Jika standby belum memiliki tabel, Planning Service menampilkan status belum tersedia; Catat lama tetap bisa digunakan.
