# Status Resmi Proyek — GANZU BAKERY POS

**Terakhir Diperbarui:** 18 November 2026  
**Status Keseluruhan:** Stage 1 – Stage 8.5 **COMPLETED (PASS)** | Stage 8.6 **BELUM DIMULAI** | Deployment Production **BELUM DILAKUKAN**

---

## 1. Status Tahapan Implementasi

| Stage | Nama Tahap | Status | Catatan |
| :---: | :--- | :---: | :--- |
| **Stage 1** | Database Foundation & Isolasi Prisma Bakery | **COMPLETED** | `7/7` PASS |
| **Stage 2** | Authentication, RBAC (`ADMIN` / `CASHIER`) & User Management | **COMPLETED** | `21/21` PASS |
| **Stage 3** | Master Data (Categories, Suppliers, Products, Store Settings) | **COMPLETED** | `17/17` PASS |
| **Stage 4** | Inventory & Stock Movements | **COMPLETED** | `13/13` PASS |
| **Stage 5** | POS Sales, Payments, Void & Receipt | **COMPLETED** | `15/15` PASS |
| **Stage 6** | Reports, Gross Profit, CSV Export & Activity Logs | **COMPLETED** | `11/11` PASS |
| **Stage 7** | Purchasing, Goods Receiving & Supplier Payments | **COMPLETED** | `13/13` PASS |
| **Stage 8.1** | Schema & Incremental Migration (`ProductType`, `Recipe`, `Production`) | **COMPLETED** | Terpasang hanya di `BAKERY_TEST_DATABASE_URL` |
| **Stage 8.2** | Raw Material & POS Protection | **COMPLETED** | `9/9` PASS |
| **Stage 8.3** | Recipe Management (CRUD, Estimasi HPP, Versioning, RBAC) | **COMPLETED** | `11/11` PASS (+ 3 temuan audit diperbaiki) |
| **Stage 8.4** | Production Management (Transaksi Atomik, Locking, Snapshot, Idempotency) | **COMPLETED** | `11/11` PASS |
| **Stage 8.5** | Production Costing & Profit Integration | **COMPLETED** | `5/5` PASS |
| **Stage 8.6** | *(Tahap Berikutnya — Menunggu Persetujuan)* | **NOT STARTED** | Belum dimulai sesuai instruksi |

- **Total Regresi Terverifikasi (Stage 1 – 8.5):** `137/137` PASS (`0` FAIL)
- **Build & Static Analysis:** `typecheck` PASS, `lint` PASS, `build` PASS
- **Dokumen Final Audit Stage 8:** [BAKERY-STAGE8-FINAL-AUDIT.md](BAKERY-STAGE8-FINAL-AUDIT.md)

---

## 2. Status Isolasi Database Bakery

| Database | Env Variable | Status Schema | Status Operasional |
| :--- | :--- | :--- | :--- |
| **Bakery Live** | `BAKERY_DATABASE_URL` | 16 tabel (4 migration Stage 1–7) | Terisolasi penuh — belum dimigrasi ke Stage 8 |
| **Bakery Testing** | `BAKERY_TEST_DATABASE_URL` | 20 tabel (6 migration Stage 1–8.2) | Target aktif development/testing (`BAKERY_DB_TARGET=test`) |

Database eksternal/legacy beserta schema dan migration-nya sudah dihapus dari repository. `DATABASE_URL` tidak lagi digunakan sebagai sumber data aplikasi; bila variabel opsional itu masih ada di environment, nilainya hanya dipakai sebagai guard isolasi.

---

## 3. Backlog Non-Blocker Pasca-Stage 8

Tiga observasi minor berikut dicatat sebagai backlog pengembangan lanjutan dan **bukan** merupakan kegagalan Stage 8:

1. **`BL-8-01` — Pembatalan / Pembalik Stok Produksi Beraudit:** Menambahkan kolom `status`, `cancelled_at`, `cancelled_by`, `cancel_reason`, serta alur pembalik stok beraudit untuk pembatalan produksi (saat ini riwayat produksi immutable sesuai desain Stage 8.4 Bagian 4).
2. **`BL-8-02` — Perbaikan Horizontal Overflow Tablet (`768px`) pada Laporan Stage 6:** Merapikan layout chart/tabel laporan Stage 6 di bagian bawah `/dashboard/reports` pada viewport tablet `768px`.
3. **`BL-8-03` — Ekspor CSV Khusus Tab Production Costing:** Menambahkan ekspor CSV terpisah untuk laporan Production Costing melengkapi ekspor CSV Stage 6 (`summary`, `transactions`, `products`).
