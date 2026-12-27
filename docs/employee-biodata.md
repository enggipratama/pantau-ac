# Biodata Karyawan
Admin site dan Super Admin dapat melihat dan mengubah biodata karyawan pada site yang berizin. Akun lihat saja tetap dapat melihat daftar dan pekerjaan mekanik, tetapi tidak menerima biodata pribadi di respons API atau ekspor.

- Buka Karyawan, klik nama, lalu Ubah. Isi tanggal lahir, lokasi kerja, nomor permit, Exp permit. Semua opsional sehingga data lama tetap valid.
- Umur (tahun penuh) dihitung menurut tanggal hari ini WITA, bukan disimpan. Plan MCU = Exp permit dikurangi **70 hari kalender**, termasuk lintas bulan/tahun. Tidak mencatat hasil MCU atau menyimpulkan bahwa MCU sudah/belum dilakukan; "Plan MCU tiba" hanya rencana tanggal yang sudah tercapai.
- Nomor permit adalah teks (nol depan dipertahankan). Tanggal lahir tidak boleh di masa depan; Exp permit lama/masa depan boleh. Kolom kosong melalui form dapat menghapus nilai setelah simpan.
- Biodata diikat ke keanggotaan karyawan/site, bukan dibagikan antar-site. Identitas NRP dan riwayat mekanik tidak berubah.
- Excel admin mendukung empat kolom input biodata. Ekspor juga menyertakan umur dan Plan MCU sebagai hasil baca saja; saat impor kolom hitung diabaikan, sel kosong mempertahankan biodata lama, perubahan ditinjau sebelum simpan. NRP/nama dan validasi beda site tetap berlaku. Ekspor akun lihat saja tidak menyertakan biodata.
- Migrasi 0026 menambah tabel tanpa mengubah riwayat atau menebak nilai lama. Bila standby belum memiliki tabel, data karyawan lama tetap tersedia; biodata ditandai belum tersedia. Log audit menyebut nama kolom yang berubah tanpa menyalin tanggal lahir/nomor permit.
