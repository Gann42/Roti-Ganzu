# FINAL AUDIT & PENUTUPAN RESMI — GANZU BAKERY STAGE 8 (8.1 – 8.5)

- **Tanggal Penutupan:** 18 November 2026
- **Status Akhir Stage 8 (8.1 – 8.5):** **COMPLETED (PASS)**
- **Metode Audit:** 100% READ-ONLY (`BEGIN TRANSACTION READ ONLY`, tanpa mutasi kode, schema, migration, maupun database)
- **Status Deployment / Rollout Live:** **BELUM DILAKUKAN** (migration Stage 8 tetap terisolasi khusus di `BAKERY_TEST_DATABASE_URL`)

---

## 1. Status Resmi Sub-Stage 8.1 – 8.5

| Sub-Stage | Ruang Lingkup | Status | Hasil Verifikasi |
| :---: | :--- | :---: | :--- |
| **8.1** | Schema & Migration Database Testing (`ProductType`, `Recipe`, `RecipeItem`, `Production`, `ProductionIngredient`, FK & CHECK constraints) | **COMPLETED** | PASS — 20 tabel & seluruh constraint terverifikasi di `BAKERY_TEST_DATABASE_URL` |
| **8.2** | Raw Material & POS Protection (`FINISHED_GOOD` vs `RAW_MATERIAL`, validasi harga jual, blokir POS `400`, filter role `CASHIER`) | **COMPLETED** | PASS — `9/9` automated test + Visual QA |
| **8.3** | Recipe Management (CRUD resep, validasi satuan dasar, estimasi HPP + `costSource`, versioning, proteksi delete `409`, RBAC `ADMIN`) | **COMPLETED** | PASS — `11/11` automated test + 3 temuan audit diperbaiki + Visual QA Desktop/Tablet/Mobile/Cashier |
| **8.4** | Production Management (preview bahan, Prisma `$transaction` + `FOR UPDATE`, anti stok negatif, idempotency + `P2002`, snapshot immutable, `StockMovement` & `ActivityLog`) | **COMPLETED** | PASS — `11/11` automated test + Visual QA Desktop/Tablet/Mobile/Detail/Cashier |
| **8.5** | Production Costing & Profit Integration (HPP aktual per batch/unit, estimasi vs aktual, perubahan harga bahan, `SaleItem.costPriceSnapshot`, proteksi gross profit historis, RBAC `ADMIN`) | **COMPLETED** | PASS — `5/5` automated test + Visual QA Desktop/Tablet/Mobile/Cashier |

---

## 2. Ringkasan Hasil Final Read-Only Audit

| No | Cakupan Audit | Status | Verifikasi Utama |
| :-: | :--- | :-: | :--- |
| 1 | **Recipe Management** | **PASS** | Validasi `FINISHED_GOOD` / `RAW_MATERIAL`, konsistensi satuan dasar, sumber harga berurutan (`LATEST_PURCHASE` -> `PRODUCT_COST_PRICE` -> `UNAVAILABLE`) + `costCoverage`, versioning (`v1 -> v2`), blokir delete/ubah tipe (`409`), RBAC `ADMIN`-only. |
| 2 | **Production Management** | **PASS** | Validasi stok sebelum transaksi, transaksi atomik + row-level lock terurut (`ORDER BY id ASC`), anti stok negatif (aplikasi + DB `CHECK`), idempotency replay, dukungan `addToFinishedStock`, snapshot `ProductionIngredient` immutable, `StockMovement` & `ActivityLog` atomik, tanpa endpoint `DELETE`. |
| 3 | **Production Costing & Profit** | **PASS** | HPP aktual batch & unit berbasis snapshot, perbandingan estimasi vs aktual, deteksi perubahan harga bahan, `SaleItem.costPriceSnapshot` (produksi terbaru -> `Product.costPrice` -> `null`), tidak pernah memakai `sellingPrice` dan tidak auto-overwrite `Product.costPrice`, gross profit historis utuh, RBAC `ADMIN`-only. |
| 4 | **Database Integrity & Isolasi Database Bakery** | **PASS** | `10` Foreign Key Stage 8 + `23` CHECK constraint aktif di `BAKERY_TEST_DATABASE_URL`, `0` stok negatif, `0` perubahan di Bakery Live (`BAKERY_DATABASE_URL`). |
| 5 | **Regression & Build** | **PASS** | `137/137` PASS (`0` FAIL) untuk seluruh regresi Stage 1 – 8.5, `npm run typecheck` PASS, `npm run lint` PASS, `npm run build` PASS. |

### Ringkasan Regresi & Build Terverifikasi (Log Terakhir Pasca-Stage 8.5)
- **Static Checks & Build (`task-3303`):**
  - `npm run typecheck` (backend + frontend): **PASS** (`0` error)
  - `npm run lint` (backend + frontend): **PASS** (`0` error, `0` warning)
  - `npm run build` (backend + frontend): **PASS**
- **Automated Test Suite pada `BAKERY_TEST_DATABASE_URL` (`task-3309` & `task-3313`) — Total 137/137 PASS (0 FAIL):**
  - `bakery:test:db:check`: 4/4 PASS
  - `bakery:db:check` (Stage 1): 7/7 PASS
  - `test:bakery:stage2`: 21/21 PASS
  - `test:bakery:stage3`: 17/17 PASS
  - `test:bakery:stage4`: 13/13 PASS
  - `test:bakery:stage5`: 15/15 PASS
  - `test:bakery:stage6`: 11/11 PASS
  - `test:bakery:stage7`: 13/13 PASS
  - `test:bakery:stage8:2`: 9/9 PASS
  - `test:bakery:stage8:3`: 11/11 PASS
  - `test:bakery:stage8:4`: 11/11 PASS
  - `test:bakery:stage8:5`: 5/5 PASS

---

## 3. Verifikasi Integritas & Isolasi Database Bakery

Verifikasi dilakukan menggunakan transaksi **`BEGIN TRANSACTION READ ONLY`** (`task-3341`, seluruh target database Bakery terverifikasi distinct) tanpa menampilkan kredensial atau hostname lengkap:

| Target Database | Env Variable | Tabel | Migration | Schema Stage 8 | Status Isolasi |
| :--- | :--- | :-: | :-: | :-: | :--- |
| **Bakery Live** | `BAKERY_DATABASE_URL` | 16 | 4 (Stage 1–7) | Tidak ada (`products.product_type = false`) | **Utuh — 0 perubahan** |
| **Bakery Testing** | `BAKERY_TEST_DATABASE_URL` | 20 | 6 (Stage 1–8.2) | Lengkap (`product_type`, `recipes`, `recipe_items`, `productions`, `production_ingredients`) | **Aktif untuk testing (`bakeryDbTarget: "test"`)** |

Database eksternal/legacy beserta schema dan migration-nya sudah dihapus dari repository. `DATABASE_URL` hanya dipertahankan sebagai guard isolasi opsional dan bukan target data aplikasi.

**Integrity Checks di `BAKERY_TEST_DATABASE_URL`:**
- `10` Foreign Key Stage 8 aktif (`ON DELETE RESTRICT` pada `productions`, `production_ingredients`, `recipes`, serta referensi produk/user; `ON DELETE CASCADE` hanya untuk `recipe_items.recipe_id`).
- `23` CHECK constraint aktif pada `products`, `recipes`, `recipe_items`, `productions`, `production_ingredients`, dan `stock_movements`.
- `negative_stock = 0`, `invalid_fg_price = 0`, `negative_after = 0`, `non_positive_qty = 0`.
- Tabel Stage 8 bersih dari sisa data pengujian sementara (`recipes: 0`, `recipe_items: 0`, `productions: 0`, `production_ingredients: 0`).

---

## 4. Temuan Audit & Backlog Pasca-Stage 8

- **Temuan Critical:** `0`
- **Temuan Major:** `0`
- **Backlog (3 Temuan Minor — Non-Blocker, BUKAN Kegagalan Stage 8):**

| ID | Item Backlog | Kategori | Penjelasan |
| :---: | :--- | :---: | :--- |
| **BL-8-01** | **Pembatalan / Pembalik Stok Produksi Beraudit** | Feature Enhancement | Sesuai desain Stage 8.4 Bagian 4, tabel `productions` saat ini sengaja dibuat sepenuhnya immutable tanpa endpoint cancel/delete. Mekanisme pembatalan dengan kolom `status`, `cancelled_at`, `cancelled_by`, `cancel_reason`, dan pembalik stok beraudit dapat ditambahkan pada stage tersendiri jika dibutuhkan. |
| **BL-8-02** | **Perbaikan Horizontal Overflow Tablet (`768px`) pada Laporan Stage 6** | UI Polish | Pada viewport `768×1024`, komponen chart/tabel laporan Stage 6 di bagian bawah `/dashboard/reports` masih memicu horizontal scroll ringan (`tabletOverflow: true`), sedangkan komponen `ProductionCostingSection` Stage 8.5 tampil rapi dalam grid 2 kolom. |
| **BL-8-03** | **Ekspor CSV Khusus Tab Production Costing** | Reporting Enhancement | Ekspor CSV Stage 6 (`summary`, `transactions`, `products`) tetap berjalan akurat berbasis `SaleItem.costPriceSnapshot`; ekspor CSV terpisah untuk data Production Costing dapat ditambahkan pada tahap berikutnya bila diperlukan. |

> **Catatan Operasional (Kebijakan Keamanan — Bukan Temuan Kegagalan):**
> Dua migration Stage 8 (`20261118130500_add_recipes_and_productions` dan `20261118135000_allow_raw_material_zero_selling_price`) sengaja **belum** diterapkan ke `BAKERY_DATABASE_URL` (Bakery Live). Penerapan ke Bakery Live (`npm run bakery:db:deploy`) baru boleh dijalankan apabila ada persetujuan rollout produksi secara eksplisit.

---

## 5. Daftar File yang Diaudit

### Schema & Migrations
- `backend/prisma/bakery/schema.prisma`
- `backend/prisma/bakery/migrations/20261118130500_add_recipes_and_productions/migration.sql`
- `backend/prisma/bakery/migrations/20261118135000_allow_raw_material_zero_selling_price/migration.sql`

### Backend Modules
- `backend/src/modules/products/product.schema.ts`
- `backend/src/modules/products/product.service.ts`
- `backend/src/modules/sales/sale.service.ts`
- `backend/src/modules/recipes/{recipe.schema.ts,recipe.service.ts,recipe.controller.ts,recipe.routes.ts}`
- `backend/src/modules/productions/{production.schema.ts,production.service.ts,production.controller.ts,production.routes.ts}`
- `backend/src/modules/bakery-reports/{production-costing.service.ts,bakery-reports.schema.ts,bakery-reports.service.ts,bakery-reports.controller.ts,bakery-reports.routes.ts}`
- `backend/src/app.ts`, `backend/src/routes/index.ts`

### Frontend Modules
- `frontend/src/types/{product.ts,recipe.ts,production.ts,bakery-reports.ts}`
- `frontend/src/features/recipes/` & `frontend/src/app/dashboard/recipes/page.tsx`
- `frontend/src/features/productions/` & `frontend/src/app/dashboard/productions/page.tsx`
- `frontend/src/features/bakery-reports/` (`bakery-reports-api.ts`, `bakery-reports-page-client.tsx`, `production-costing-section.tsx`)
- `frontend/src/features/dashboard/components/dashboard-shell.tsx`

### Test Scripts Stage 8
- `backend/scripts/bakery-stage8-2-test.ts`
- `backend/scripts/bakery-stage8-3-test.ts`
- `backend/scripts/bakery-stage8-4-test.ts`
- `backend/scripts/bakery-stage8-5-test.ts`
