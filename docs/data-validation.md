# Validasi Data Otomatis

Dashboard dan Detail Unit memakai aturan read-only yang sama. Filter Section memakai Master Unit saat ini, bukan perkiraan Section historis. Satu sumber catatan atau unit dihitung sekali, walaupun memiliki beberapa temuan. Notifikasi memisahkan catatan dan unit master; temuan dapat difilter dan dipaginasi. Klik temuan membuka bukti dan akses koreksi Catat/Master; admin saja dapat mengubah. Perubahan sumber menghilangkan temuan setelah snapshot dimuat ulang.

- HM kosong, negatif, bukan bilangan bulat, turun, atau berbeda pada unit/tanggal sama. Kenaikan >24 HM/hari selama ≥7 hari (termasuk jendela bergulir untuk catatan harian) ditandai untuk ditinjau; untuk selang lebih pendek, hanya kenaikan melampaui 24 × (selang hari + 1) ditandai karena waktu jam tidak tercatat. Tidak ada urutan jam yang direka dari catatan pada satu tanggal.
- Duplikasi memakai identitas impor: satu Update HM per unit/tanggal, satu Ganti Komponen per unit/tanggal/part. Part berbeda pada hari yang sama bukan duplikat. Temuan bukan perintah menghapus.
- Tanggal tidak valid/masa depan; referensi unit, part, pekerjaan yang hilang; target HM part kosong atau tidak positif. Jenis pekerjaan master yang valid (termasuk GOH/PS) tidak otomatis dianggap salah.
- Unit aktif: Section, kategori, dan HM/hari acuan (override positif ≤24; nol/kosong memakai kategori positif ≤24). Unit nonaktif tidak wajib memiliki acuan jadwal.
- Mekanik diperiksa terpisah pada alur verifikasi mekanik. Validasi tidak mengubah data, menyimpulkan kerusakan fisik, atau mengubah kategori PS. HM yang meragukan tidak dipakai untuk menentukan umur aktual, sisa HM, estimasi, PS lewat HM atau interval lifetime yang terdampak. Data asli tetap terlihat dan dapat dikoreksi; pencatatan HM baru harus lolos validasi lintasan.
- Tidak membutuhkan migrasi atau akses DB baru. Catatan yang sudah dimuat dengan hak akses site dianalisis otomatis.
