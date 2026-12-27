# KPI Operasional

Dashboard, tanpa menu, tabel, atau input baru. Semua angka berasal dari catatan site yang berizin dan Section Master saat ini. Pilih bulan untuk PS, breakdown, umur part, dan mekanik. Backlog adalah status **saat ini**, sengaja terpisah dari periode. Angka dapat dibuka untuk memeriksa sumber. Tidak ada perubahan data otomatis.

| Indikator | Perhitungan |
| --- | --- |
| PS selesai / jadwal | PS service yang jadwalnya jatuh tempo dalam periode hingga tanggal batas, telah terverifikasi, dan tanggal aktual ≤ batas periode, dibagi seluruh PS dengan jadwal jatuh tempo tersebut. Jumlah tepat waktu (aktual ≤ jadwal) ditampilkan terpisah. Jika denominator nol, tampilkan —. PS tanpa tanggal jadwal, acuan awal, dan jadwal masa depan tidak dihitung. |
| PS terverifikasi | Jumlah service terverifikasi dengan tanggal aktual dalam periode, termasuk yang tanpa jadwal; acuan awal tidak dihitung. |
| Unit breakdown | Unit unik dengan jenis pekerjaan breakdown eksplisit pada catatan ganti part periode. Beberapa part satu hari pada unit yang sama tetap satu unit; detail menunjukkan jumlah hari dan catatan. |
| Breakdown berulang | Unit dengan minimal dua tanggal breakdown berbeda dalam jendela 30 hari berakhir pada tanggal batas periode, sama dengan PICA. |
| Umur part / target | Mean persentase umur HM tiap interval penggantian valid terhadap target HM Master saat ini, tidak dibatasi 100%. Pemasangan sebelum awal periode tetap dihitung bila penggantian berikutnya terjadi dalam periode. Interval invalid ditampilkan sebagai tidak dihitung. |
| Mekanik tercatat | Orang unik berdasarkan identitas link event_mechanics, bukan nama bebas; catatan ganti unik terverifikasi, dan keterlibatan per mekanik. Satu catatan dengan dua mekanik adalah satu catatan ganti, dua keterlibatan. Tidak mengklaim produktivitas per jam karena durasi kerja tidak tersedia. |
| Backlog aktif/terlambat | Current open + scheduled; lewat tenggat bila target sebelum hari ini. Target kosong tidak dianggap terlambat. |
| Menunggu/tersedia | Backlog aktif dipisah menurut status pengadaan saat ini. Tersedia tidak berarti pekerjaan selesai. |

Periode historis bersifat retrospektif memakai catatan dan jadwal yang tersimpan **saat ini** (bukan rekonstruksi snapshot pada bulan lama). PS yang diverifikasi belakangan dinilai menurut tanggal realisasi; perubahan jadwal dapat mengubah rasio. Jumlah breakdown bukan seluruh kerusakan fisik, sebab aplikasi hanya merekam breakdown dengan penggantian part eksplisit. Lifetime di bawah target bukan bukti kerusakan dini. Jika tabel fitur tidak tersedia pada database aktif/standby, KPI terkait menampilkan —, tidak mengklaim nol. Seluruh kalkulasi read-only.
