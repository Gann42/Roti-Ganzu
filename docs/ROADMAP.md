# Roadmap Pengembangan

## Pohon Inn Hotel Management System

| Atribut | Nilai |
| --- | --- |
| Durasi | 4 minggu |
| Ritme | 5 hari kerja per minggu |
| Asumsi jam kerja | 4–6 jam efektif per hari |
| Demo | Akhir setiap minggu |
| Basis | Program POS Intern |
| Data | Data contoh berlabel |

Roadmap ini mengikuti empat minggu tugas POS Intern. Jika mentor memiliki target mingguan yang berbeda, urutan dapat disesuaikan tanpa mengubah dependensi utama.

---

## Ringkasan Mingguan

| Minggu | Fokus | Hasil Demo |
| --- | --- | --- |
| 1 | Fondasi, autentikasi, RBAC, master data | Login dua role, hak akses, tipe kamar, kamar, tamu |
| 2 | Reservasi, ketersediaan, kalender, anti-double booking | Alur reservasi dan kalender berjalan |
| 3 | Pembayaran, deposit, pelunasan, invoice, check-in/out | Alur tamu dari reservasi sampai check-out |
| 4 | Dashboard, laporan, audit, pengujian, dokumentasi | Demo lengkap dan siap presentasi |

---

## Minggu 1 — Fondasi, Autentikasi, dan Master Data

**Tujuan:** aplikasi dapat dijalankan, pengguna dapat login sesuai role, dan data master dasar tersedia.

### Hari 1 — Verifikasi fondasi

- Review PRD, ERD, dan roadmap.
- Pastikan project PostgreSQL di Neon aktif dan `DATABASE_URL` sudah terisi.
- Salin `backend/.env.example` dan `frontend/.env.example` menjadi `.env`.
- Terapkan migration awal (`npm run db:deploy`) lalu isi data contoh (`npm run db:seed`).
- Pastikan health check API dan database berhasil.
- Rapikan struktur commit dan README.

**Output:** aplikasi frontend dan backend berjalan, database siap diisi data contoh.

### Hari 2 — Autentikasi

- Endpoint login dengan email dan password.
- Hash bcrypt dan verifikasi password.
- Penerbitan JWT berisi `id`, `role`, dan nama.
- Middleware autentikasi dan pemeriksaan `is_active`.
- Halaman login dan penyimpanan token di frontend.
- Rate limit login dan pesan error generik.

**Output:** login berhasil, token dikirim pada request berikutnya.

### Hari 3 — RBAC dan layout

- Middleware `allowRoles`.
- Route guard frontend dan redirect berdasarkan role.
- Layout sidebar dan topbar dengan palet Pohon Inn.
- Menu Admin dan Resepsionis dipisahkan.
- Halaman 403 dan 404.

**Output:** Resepsionis tidak dapat mengakses endpoint admin.

### Hari 4 — Manajemen pengguna

- CRUD pengguna oleh admin.
- Nonaktifkan pengguna.
- Ganti password sendiri.
- Validasi email unik dan password minimum.

**Output:** admin dapat mengelola akun resepsionis.

### Hari 5 — Master data awal

- CRUD tipe kamar.
- CRUD kamar.
- CRUD tamu.
- Pencarian dan pagination.
- Arsip data, bukan hapus permanen.
- Demo mingguan.

**Output:** master data dapat dikelola; Resepsionis hanya dapat membaca harga.

### Definition of Done Minggu 1

- Login dua role berhasil.
- Endpoint admin menolak Resepsionis dengan 403.
- Password tidak pernah dikembalikan API.
- Tipe kamar, kamar, dan tamu dapat dikelola.
- Data contoh tetap berlabel.
- Demo berjalan tanpa error konsol.

---

## Minggu 2 — Reservasi, Ketersediaan, dan Kalender

**Tujuan:** alur reservasi aman, kamar tidak bentrok, dan kalender ketersediaan dapat digunakan.

### Hari 1 — Availability API

- Endpoint cek ketersediaan berdasarkan tanggal dan tipe kamar.
- Query overlap dengan status yang mengunci kamar.
- Gunakan status kamar `MAINTENANCE` untuk kamar yang tidak dapat dipesan.
- Unit test kasus bentrok dan tanggal bersambung.

**Output:** daftar kamar tersedia akurat.

### Hari 2 — Membuat reservasi

- Pilih tamu atau buat tamu baru.
- Pilih tanggal, tipe kamar, dan satu kamar.
- Simpan snapshot tarif di `reservations.room_price` dan jumlah malam di
  `reservations.number_of_nights`.
- Simpan rentang tanggal check-in dan check-out di `reservations`.
- Status awal `PENDING`.
- Generate kode reservasi.

**Output:** reservasi tersimpan dengan tarif yang tidak berubah saat harga master berubah.

### Hari 3 — Anti-double booking

- Transaksi `Serializable` dan pre-check ketersediaan.
- Exclusion constraint `reservations_no_active_room_overlap` pada
  `daterange(check_in_date, check_out_date, '[)')`.
- Petakan `P2039`/`P2004`/`P2034` Prisma menjadi HTTP 409.
- Uji dua request bersamaan.
- Validasi ulang saat mengubah tanggal atau kamar.

**Output:** double booking tertolak di aplikasi dan database.

### Hari 4 — Edit, batal, dan riwayat

- Edit tanggal dan kamar dengan validasi ulang.
- Pembatalan dengan alasan.
- Set status `CANCELLED` agar exclusion constraint membebaskan kamar.
- Riwayat dan filter reservasi.
- Timeline status reservasi.

**Output:** reservasi dapat diubah dan dibatalkan tanpa menghapus data.

### Hari 5 — Kalender dan demo

- Availability calendar bulanan.
- Filter tipe kamar.
- Klik tanggal untuk membuat reservasi.
- Perbaiki bug hasil demo.
- Demo mingguan.

**Output:** kalender menampilkan reservasi dan sisa kamar.

### Definition of Done Minggu 2

- Reservasi bentrok ditolak dengan 409.
- Tanggal bersambung diperbolehkan.
- Dua request bersamaan hanya menghasilkan satu reservasi.
- Reservasi batal membebaskan kamar.
- Kalender dan riwayat berjalan.
- Tarif historis tidak berubah saat harga master diubah.

---

## Minggu 3 — Pembayaran, Invoice, dan Check-in/out

**Tujuan:** alur keuangan dan operasional tamu selesai dari deposit sampai check-out.

### Hari 1 — Deposit dan pelunasan

- Endpoint pembayaran cash, QRIS, dan transfer.
- Jenis `deposit`, `settlement`, dan `refund`.
- Validasi nominal terhadap sisa tagihan.
- Nomor referensi untuk QRIS/transfer.
- Void pembayaran oleh admin dengan alasan.

**Output:** saldo reservasi akurat dan pembayaran salah tidak dihapus.

### Hari 2 — Additional charges

- CRUD biaya tambahan.
- Kategori, jumlah, harga satuan, dan tanggal.
- Perhitungan subtotal dan pajak.
- Void oleh admin.

**Output:** tagihan tambahan masuk ke total reservasi.

### Hari 3 — Invoice PDF

- Penomoran `invoices.invoice_number` yang unik.
- Snapshot nominal di tabel `invoices`.
- Template PDF A4 dengan identitas hotel.
- Unduh dan cetak ulang invoice.
- Rincian item invoice dapat ditambahkan pada iterasi berikutnya.

**Output:** invoice dapat diunduh dan nilainya konsisten.

### Hari 4 — Check-in

- Validasi status `confirmed`.
- Validasi tanggal, kamar, identitas, dan deposit.
- Ubah kamar menjadi `occupied`.
- Catat waktu dan petugas check-in.
- Tangani check-in lebih awal dengan override admin.

**Output:** tamu dapat check-in dan muncul di daftar in-house.

### Hari 5 — Check-out dan no-show

- Hitung tagihan akhir.
- Blokir check-out jika ada sisa, kecuali override admin.
- Terbitkan invoice final.
- Ubah kamar menjadi `cleaning`.
- Catat no-show sebagai pembatalan atau status operasional terpisah pada
  iterasi berikutnya.
- Demo mingguan.

**Output:** check-out berjalan dengan audit; penanganan no-show direncanakan terpisah.

### Definition of Done Minggu 3

- Deposit dan pelunasan mengurangi saldo dengan benar.
- Kelebihan bayar ditolak.
- Void hanya admin dan saldo kembali sesuai.
- Invoice PDF dapat diunduh ulang.
- Check-out dengan sisa tagihan ditolak tanpa override.
- Status kamar berubah sesuai proses.

---

## Minggu 4 — Dashboard, Laporan, Pengujian, dan Dokumentasi

**Tujuan:** aplikasi siap didemokan, diuji, dan dipresentasikan.

### Hari 1 — Dashboard

- Dashboard Admin: kedatangan, keberangkatan, in-house, okupansi, pendapatan.
- Dashboard Resepsionis: operasional tanpa pendapatan agregat.
- Quick action menuju reservasi dan check-in.

**Output:** dua dashboard sesuai role.

### Hari 2 — Laporan harian

- Laporan kedatangan, keberangkatan, in-house, no-show, dan okupansi.
- Rekap pembayaran per metode.
- Rekap biaya tambahan dan pajak.
- Filter tanggal dan cetak.
- Resepsionis mendapat 403 pada laporan pendapatan.

**Output:** laporan harian admin sesuai data pembayaran.

### Hari 3 — Audit dan hardening

- Activity log untuk tindakan sensitif.
- Rate limit, helmet, CORS, dan validasi input.
- Perbaikan error handling.
- Pemeriksaan query dan index.
- Backup database.

**Output:** aplikasi lebih aman dan dapat diaudit.

### Hari 4 — Pengujian

- Uji login dan RBAC.
- Uji double booking dan konkurensi.
- Uji deposit, pelunasan, void, dan refund.
- Uji invoice dan check-out.
- Uji laporan.
- Perbaiki bug prioritas tinggi.

**Output:** daftar test case dan hasil pengujian.

### Hari 5 — Dokumentasi dan demo

- README final.
- Manual pengguna Admin dan Resepsionis.
- ERD dan dokumentasi API.
- Seed demo dan akun demo.
- Slide presentasi.
- Simulasi demo lengkap.

**Output:** paket tugas akhir siap diperiksa.

### Definition of Done Minggu 4

- Seluruh fitur wajib berjalan.
- RBAC terbukti di API.
- Double booking tidak dapat terjadi.
- Laporan cocok dengan data pembayaran.
- Dokumentasi instalasi dan manual tersedia.
- Demo selesai tanpa error.
- Data contoh diberi label.

---

## Milestone

| Milestone | Target | Kriteria | Status |
| --- | --- | --- | :---: |
| M1 | Akhir Minggu 1 | Login, RBAC, master data (kamar, tipe kamar, tamu) | **SELESAI (100%)** |
| M2 | Akhir Minggu 2 | Reservasi, ketersediaan, pencegahan double booking PostgreSQL | **SELESAI (100%)** |
| M3 | Akhir Minggu 3 | Pembayaran, deposit/pelunasan, invoice, check-in/out | **SELESAI (100%)** |
| M4 | Akhir Minggu 4 | Dashboard, laporan analitik, ekspor CSV, audit log, testing, dokumentasi | **SELESAI (100%)** |

---

## Prioritas Jika Waktu Terbatas

### Wajib

- Login dan RBAC.
- Master data.
- Reservasi dan ketersediaan.
- Pencegahan double booking.
- Deposit dan pelunasan.
- Invoice PDF.
- Check-in dan check-out.
- Laporan harian admin.
- Kalender.

### Sebaiknya

- Audit log.
- Refund terstruktur.
- Versi invoice.
- Filter dan pencarian lengkap.
- Cetak laporan.

### Dapat ditunda

- Upload bukti transfer.
- Ekspor Excel.
- Room block lanjutan.
- Notifikasi email/WhatsApp.
- Grafik dashboard lanjutan.

---

## Risiko dan Mitigasi

| Risiko | Mitigasi |
| --- | --- |
| Minggu 3 terlalu padat | Prioritaskan deposit, pelunasan, invoice, check-in/out; tunda fitur “dapat ditunda” |
| Double booking lolos | Test konkurensi dan exclusion constraint wajib |
| PDF berubah setelah data berubah | Simpan snapshot dan versi invoice |
| Data contoh dianggap resmi | Label pada UI, seed, dan dokumen |
| Keterbatasan waktu internship | Demo mingguan dan buffer di akhir minggu |
| PostgreSQL berbeda versi | Uji migration di lingkungan yang dipakai demo |
| Kehilangan data saat presentasi | Backup sebelum demo dan sediakan seed ulang |
