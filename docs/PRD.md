# Product Requirements Document (PRD)

## Pohon Inn Hotel Management System

| Atribut | Nilai |
| --- | --- |
| Versi | 1.0 |
| Status | Disetujui untuk fondasi proyek |
| Jenis aplikasi | Sistem internal pengelolaan hotel |
| Pengguna | Admin dan Resepsionis |
| Teknologi | Next.js App Router + TypeScript + Tailwind CSS + shadcn/ui, Express + Prisma, PostgreSQL |
| Data | Data contoh berlabel, bukan data resmi Pohon Inn |

---

## 1. Latar Belakang

Pengelolaan operasional hotel membutuhkan pencatatan reservasi, ketersediaan kamar, pembayaran, check-in, check-out, dan laporan yang konsisten. Pencatatan manual atau spreadsheet berisiko menimbulkan double booking, kehilangan riwayat pembayaran, dan perbedaan data antar petugas.

Pohon Inn membutuhkan aplikasi internal yang menjadi satu sumber data untuk Admin dan Resepsionis. Aplikasi harus membatasi akses sesuai role, menyimpan seluruh transaksi, dan mencegah bentrok kamar pada tanggal yang sama.

Aplikasi ini **bukan website promosi** dan tidak menyediakan booking publik.

---

## 2. Tujuan

1. Menyediakan satu sumber data untuk kamar, tamu, reservasi, dan pembayaran.
2. Mencegah double booking berdasarkan tanggal menginap.
3. Memisahkan hak akses Admin dan Resepsionis, termasuk larangan Resepsionis melihat laporan pendapatan.
4. Mencatat deposit, pelunasan, pembatalan, dan perubahan transaksi tanpa menghapus data.
5. Menghasilkan invoice PDF dan laporan harian.
6. Menyediakan riwayat reservasi dan audit tindakan penting.

---

## 3. Ruang Lingkup

### Termasuk

- Login dan hak akses berbasis role.
- Dashboard operasional.
- Manajemen tipe kamar, kamar, dan tamu.
- Reservasi dan pengecekan ketersediaan.
- Availability calendar.
- Pembayaran cash, QRIS, dan transfer.
- Deposit, pelunasan, dan refund manual.
- Additional charges.
- Invoice PDF.
- Check-in dan check-out.
- Riwayat reservasi.
- Laporan harian.
- Audit log.

### Tidak termasuk

- Landing page atau website promosi.
- Booking online untuk tamu umum.
- Payment gateway otomatis.
- Integrasi OTA atau channel manager.
- Multi-property.
- Payroll dan akuntansi lengkap.
- Aplikasi mobile native.
- Data harga, jumlah kamar, atau identitas resmi Pohon Inn.

---

## 4. Definisi

| Istilah | Arti |
| --- | --- |
| Reservasi | Pemesanan satu atau lebih kamar untuk rentang tanggal tertentu |
| Double booking | Dua reservasi aktif pada kamar dan tanggal yang sama |
| Deposit | Pembayaran awal saat reservasi |
| Pelunasan | Pembayaran untuk mengurangi sisa tagihan |
| Refund | Pengembalian dana yang dicatat admin |
| Void | Membatalkan catatan pembayaran atau biaya tanpa menghapusnya |
| Snapshot | Nilai yang disalin dan disimpan agar tidak berubah saat data master berubah |
| In-house | Tamu yang sedang menginap |
| No-show | Tamu tidak datang pada tanggal check-in |
| Occupancy | Persentase kamar terisi terhadap kamar aktif |

---

## 5. Pengguna dan Role

### Admin

Bertanggung jawab atas konfigurasi, harga, pengguna, audit, dan laporan pendapatan.

### Resepsionis

Bertanggung jawab atas pelayanan tamu: reservasi, check-in, check-out, pembayaran, dan biaya tambahan.

---

## 6. Matriks Hak Akses

| Modul | Admin | Resepsionis |
| --- | --- | --- |
| Dashboard | Operasional + pendapatan | Operasional tanpa pendapatan |
| Tipe kamar | CRUD + arsip | Lihat |
| Kamar | CRUD + arsip | Lihat + ubah status operasional |
| Tamu | CRUD + arsip | CRUD, arsip sesuai aturan |
| Reservasi | Semua + override harga | Buat, ubah, batalkan sesuai aturan |
| Ketersediaan | Ya | Ya |
| Kalender | Ya | Ya |
| Pembayaran | Catat + void | Catat + lihat, tidak boleh void |
| Additional charges | Tambah + void | Tambah, tidak boleh void |
| Invoice | Terbitkan + versi ulang | Lihat + unduh |
| Check-in/out | Ya + override | Ya sesuai aturan |
| Riwayat reservasi | Semua | Semua data operasional |
| Laporan harian | Penuh | Operasional tanpa nominal pendapatan |
| Pengguna | CRUD | Tidak |
| Pengaturan | Ya | Tidak |
| Audit log | Ya | Tidak |

Catatan: Resepsionis boleh melihat nominal tagihan dan pembayaran pada reservasi yang ditangani karena diperlukan untuk pelayanan. Larangan berlaku pada laporan agregat dan dashboard pendapatan.

---

## 7. Kebutuhan Fungsional

| ID | Fitur | Acceptance Criteria |
| --- | --- | --- |
| FR-01 | Login | Kredensial valid menghasilkan JWT dan redirect sesuai role; kredensial salah menghasilkan pesan umum; akun nonaktif ditolak; password disimpan sebagai hash bcrypt |
| FR-02 | Hak akses | Endpoint admin menolak Resepsionis dengan 403; menu yang disembunyikan tetap tidak dapat diakses melalui API; status pengguna aktif diperiksa |
| FR-03 | Dashboard | Admin melihat ringkasan operasional dan pendapatan; Resepsionis melihat ringkasan operasional tanpa nominal pendapatan agregat |
| FR-04 | Tipe kamar | Admin dapat menambah, mengubah, menonaktifkan, dan mengarsipkan tipe kamar; Resepsionis hanya dapat melihat; harga tidak dapat diubah Resepsionis |
| FR-05 | Kamar | Admin dapat mengelola kamar; nomor kamar unik; kamar memiliki tipe dan status operasional; Resepsionis dapat mengubah status operasional |
| FR-06 | Data tamu | Tamu dapat dicari berdasarkan nama, telepon, atau identitas; riwayat reservasi tamu terlihat; data diarsipkan, bukan dihapus permanen |
| FR-07 | Reservasi | Reservasi menyimpan tamu, tanggal, kamar, tarif snapshot, dan status; satu reservasi dapat memuat beberapa kamar; perubahan tanggal/kamar memvalidasi ulang ketersediaan |
| FR-08 | Ketersediaan | Pencarian tanggal menampilkan kamar yang tersedia; kamar yang dibatalkan, no-show, atau diblokir tidak dihitung tersedia; check-out bersifat eksklusif |
| FR-09 | Double booking | Dua reservasi aktif pada kamar dan tanggal yang sama ditolak dengan 409; tanggal bersambung diperbolehkan; dua request bersamaan hanya menghasilkan satu reservasi |
| FR-10 | Pembayaran | Cash, QRIS, dan transfer dapat dicatat; nominal harus lebih dari 0 dan tidak melebihi sisa tagihan; QRIS/transfer menyimpan nomor referensi |
| FR-11 | Deposit & pelunasan | Deposit dan pelunasan mengurangi saldo; pembayaran sebagian diperbolehkan; void hanya admin dan wajib alasan; saldo dihitung ulang setelah void |
| FR-12 | Additional charges | Biaya tambahan memiliki kategori, jumlah, harga satuan, dan tanggal; masuk ke tagihan dan pajak; void hanya admin |
| FR-13 | Invoice PDF | Invoice memiliki nomor unik, snapshot tagihan, dan dapat diunduh ulang; perubahan tagihan menghasilkan versi baru; PDF memakai identitas hotel dari pengaturan |
| FR-14 | Check-in/out | Check-in hanya untuk reservasi confirmed dengan kamar dan syarat deposit terpenuhi; check-out hanya untuk checked_in dan saldo 0 kecuali override admin; status kamar berubah sesuai proses |
| FR-15 | Riwayat & laporan | Riwayat dapat difilter; data batal/void tetap terlihat; laporan harian admin mencakup okupansi dan pembayaran; Resepsionis tidak dapat mengakses laporan pendapatan |

---

## 8. Kebutuhan Nonfungsional

### Keamanan

- Password di-hash dengan bcrypt.
- JWT memiliki masa berlaku dan role di dalam klaim.
- Validasi dan otorisasi dilakukan di backend.
- Query memakai parameter terikat.
- Rate limit pada login.
- Helmet, CORS terbatas, dan pesan error tidak membocorkan detail internal.
- Rahasia disimpan di `.env`.

### Performa

- Halaman umum merespons dalam kurang dari 2 detik pada database lokal.
- Daftar memakai pagination.
- Index tersedia untuk tanggal reservasi, status, kamar, dan pembayaran.

### Keandalan

- Operasi reservasi dan pembayaran memakai transaksi database.
- Double booking dicegah di level aplikasi dan database.
- Backup database tersedia sebelum demo.

### Usability

- UI berbahasa Indonesia.
- Format rupiah dan tanggal konsisten.
- Status memakai label dan warna yang jelas.
- Form memiliki pesan error yang dapat ditindaklanjuti.
- Desktop-first, responsif untuk tablet.

### Maintainability

- Struktur per modul: routes, controller, service, schema.
- Penamaan konsisten.
- Tidak ada abstraksi berlebihan.
- Dokumentasi instalasi dan ERD tersedia.

### Kompatibilitas

- Chrome/Edge versi terbaru.
- PostgreSQL 15+ yang di-hosting di Neon.
- Node.js 20.19+.

### Retensi Data

- Data transaksi tidak dihapus permanen.
- Master data memakai arsip.
- Audit log tidak diubah aplikasi.
- Invoice lama tetap dapat diunduh.

---

## 9. Aturan Bisnis

| ID | Aturan |
| --- | --- |
| BR-01 | Resepsionis tidak boleh mengubah harga tipe kamar, tarif reservasi, atau diskon |
| BR-02 | Resepsionis tidak boleh melihat laporan pendapatan agregat |
| BR-03 | Tarif kamar disalin ke reservasi saat dibuat dan tidak berubah saat harga master berubah |
| BR-04 | Reservasi aktif pada kamar dan tanggal yang sama dilarang |
| BR-05 | Tanggal check-out eksklusif; check-in pada tanggal check-out tamu lain diperbolehkan |
| BR-06 | Pembayaran tidak boleh melebihi sisa tagihan |
| BR-07 | Void pembayaran dan biaya tambahan hanya oleh admin dengan alasan |
| BR-08 | Tidak ada penghapusan permanen untuk reservasi, pembayaran, invoice, dan audit log |
| BR-09 | Check-out diblokir jika masih ada sisa tagihan, kecuali override admin |
| BR-10 | Pajak dan service charge diambil dari pengaturan dan disalin ke invoice |
| BR-11 | Deposit bersifat opsional dan dicatat sebagai pembayaran |
| BR-12 | Pembatalan hanya dapat dilakukan sebelum check-in |
| BR-13 | No-show dicatat dengan alasan dan melepaskan kamar |
| BR-14 | Perubahan sensitif dicatat di activity log |
| BR-15 | Semua data contoh wajib diberi label sebagai data contoh |

---

## 10. Asumsi dan Data Contoh

1. Harga tipe kamar, jumlah kamar, dan nomor kamar adalah data contoh.
2. Pajak contoh 10% dan service charge 0%, dapat diubah di pengaturan.
3. Deposit contoh 50%, dapat diubah di pengaturan.
4. QRIS dan transfer dicatat manual, belum memakai payment gateway.
5. Check-in standar pukul 14.00 dan check-out pukul 12.00, dapat diubah.
6. Refund dicatat manual oleh admin.
7. Zona waktu `Asia/Jakarta`, mata uang rupiah.
8. Logo sementara memakai wordmark teks sampai aset resmi tersedia.
9. Aplikasi dijalankan lokal untuk pengembangan dan demo tugas akhir.
10. Roadmap mengikuti program POS Intern selama empat minggu.

---

## 11. Acceptance Criteria Global

Aplikasi dinyatakan selesai untuk demo jika:

1. Admin dan Resepsionis dapat login dan hanya melihat menu sesuai role.
2. Resepsionis mendapat 403 saat mengakses endpoint laporan pendapatan atau perubahan harga.
3. Reservasi bentrok ditolak, termasuk saat dua request bersamaan.
4. Tanggal check-out dan check-in yang bersambung tidak dianggap bentrok.
5. Deposit dan pelunasan menghasilkan saldo yang benar.
6. Pembayaran yang di-void tetap tersimpan dan saldo kembali sesuai.
7. Invoice PDF dapat diunduh dan nilainya cocok dengan tagihan.
8. Check-out dengan sisa tagihan ditolak tanpa override admin.
9. Laporan harian admin cocok dengan data pembayaran.
10. Tidak ada endpoint yang menghapus transaksi secara permanen.
11. Seed data contoh dan akun demo tersedia.
12. Dokumentasi instalasi, ERD, dan manual pengguna tersedia.

### Definition of Done per Fitur

- Kode berjalan tanpa error.
- Validasi backend tersedia.
- Hak akses diuji.
- Empty state, loading, dan error state tersedia.
- Data contoh tidak menyesatkan.
- Perubahan dicatat di activity log bila termasuk tindakan sensitif.

---

## 12. Risiko

| Risiko | Mitigasi |
| --- | --- |
| Double booking akibat request bersamaan | Transaksi, lock, dan unique index per kamar per malam |
| Data contoh dianggap data resmi | Label pada UI, seed, dan dokumentasi |
| Scope melebar | Patuhi daftar di luar lingkup |
| PDF berubah setelah tagihan berubah | Snapshot dan versi invoice |
| Kehilangan data saat demo | Backup database sebelum presentasi |
| Kesalahan zona waktu | Gunakan `DATE` untuk menginap dan `Asia/Jakarta` |

---

## 13. Glosarium

- **Admin**: role dengan akses penuh terhadap konfigurasi dan laporan.
- **Resepsionis**: role operasional yang melayani tamu.
- **JWT**: token autentikasi berbasis klaim.
- **Snapshot**: salinan nilai pada saat transaksi.
- **Soft delete/arsip**: menonaktifkan data tanpa menghapus.
- **Void**: membatalkan catatan transaksi dengan jejak audit.
