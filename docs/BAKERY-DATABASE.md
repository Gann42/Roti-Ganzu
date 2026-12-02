# Database & Prisma — GANZU BAKERY POS

## 1. Strategi Isolasi Database (Opsi A)

Database **GANZU BAKERY POS** menggunakan Prisma dan konfigurasi database yang terpisah dari database eksternal/legacy:

- **Schema Prisma khusus:** `backend/prisma/bakery/schema.prisma`
- **Folder migrasi khusus:** `backend/prisma/bakery/migrations/`
- **Konfigurasi Prisma khusus:** `backend/prisma.bakery.config.ts`
- **Generated Prisma Client:** `backend/src/generated/prisma-bakery/`
- **Environment variable:** `BAKERY_DATABASE_URL` di `backend/.env`

Pengaman otomatis di `prisma.bakery.config.ts`, `prisma.bakery.test.config.ts`, dan `backend/src/lib/bakery-prisma.ts` menolak eksekusi apabila `BAKERY_DATABASE_URL` atau `BAKERY_TEST_DATABASE_URL` menunjuk ke target yang sama dengan database Bakery lainnya, atau ke `DATABASE_URL` legacy bila variabel opsional tersebut diisi.

---

## 2. Diagram Relasi Entitas (ERD)

```mermaid
erDiagram
    STORE_SETTING {
        string id PK
        string store_name
        decimal tax_rate
    }
    USER ||--o{ SALE : "memproses (cashier)"
    USER ||--o{ SALE : "membatalkan (voided_by)"
    USER ||--o{ SALE_PAYMENT : "mencatat"
    USER ||--o{ STOCK_MOVEMENT : "mencatat"
    USER ||--o{ ACTIVITY_LOG : "melakukan"
    CATEGORY ||--o{ PRODUCT : "mengelompokkan"
    SUPPLIER ||--o{ PRODUCT : "memasok"
    SUPPLIER ||--o{ STOCK_MOVEMENT : "sumber stok masuk"
    PRODUCT ||--o{ STOCK_MOVEMENT : "riwayat mutasi"
    PRODUCT ||--o{ SALE_ITEM : "dijual pada"
    SALE ||--|{ SALE_ITEM : "berisi item"
    SALE ||--o{ SALE_PAYMENT : "dibayar melalui"
```

---

## 3. Daftar 10 Model & 5 Enum

| Model | Tabel PostgreSQL | Fungsi |
|:---|:---|:---|
| `StoreSetting` | `store_settings` | Identitas toko tunggal **GANZU BAKERY**, header/footer struk, dan tarif pajak default |
| `User` | `users` | Akun **Admin** (`ADMIN`) dan **Kasir** (`CASHIER`) dengan password hash bcrypt |
| `Category` | `categories` | Kategori produk bakery (`Roti Manis`, `Pastry & Croissant`, `Cake & Tart`, dll.) |
| `Supplier` | `suppliers` | Data pemasok bahan/produk bakery beserta kontak dan alamat |
| `Product` | `products` | Master produk dengan SKU unik, harga modal, harga jual, stok, dan batas stok minimum |
| `StockMovement` | `stock_movements` | Riwayat mutasi stok (`IN`, `OUT`, `ADJUSTMENT`, `WASTE`, `VOID_RETURN`) |
| `Sale` | `sales` | Header transaksi penjualan POS dengan `invoice_number` unik dan `idempotency_key` unik (anti transaksi ganda) |
| `SaleItem` | `sale_items` | Rincian item terjual dengan snapshot nama, SKU, satuan, harga jual, dan harga modal |
| `SalePayment` | `sale_payments` | Catatan pembayaran (`CASH`, `TRANSFER`, `QRIS`, `DEBIT`), uang diterima, kembalian, dan referensi |
| `ActivityLog` | `activity_logs` | Jejak audit seluruh tindakan pengguna |

---

## 4. Proteksi Integritas Level PostgreSQL

Migrasi `20261118000000_init_ganzu_bakery_pos` menerapkan:
- **Anti Transaksi Ganda:** `UNIQUE INDEX sales_idempotency_key_key` mencegah checkout duplikat saat tombol bayar ditekan dua kali atau terjadi *network retry*.
- **Anti Stok Negatif:** `CHECK ("stock" >= 0)` pada `products` menjamin stok tidak pernah minus bahkan pada transaksi bersamaan.
- **Unik Case-Insensitive:** `LOWER("email")` pada `users`, `LOWER("name")` pada `categories`, dan `LOWER("sku")` pada `products`.
- **Validasi Nominal:** `selling_price > 0`, `cost_price >= 0`, `quantity > 0`, `amount > 0`, dan seluruh total/diskon/pajak/kembalian non-negatif.

---

## 5. Cara Menyiapkan Database Neon Baru untuk GANZU BAKERY

1. Buka dashboard **Neon PostgreSQL**, lalu buat **Database baru** (misalnya `ganzu_bakery_db`) atau **Branch baru** (misalnya `ganzu-bakery`).
2. Salin connection string PostgreSQL (`sslmode=require`) dari database/branch baru tersebut.
3. Tambahkan ke `backend/.env` (variabel `DATABASE_URL` legacy bersifat opsional dan hanya dipakai sebagai guard isolasi):
   ```env
   BAKERY_DATABASE_URL="postgresql://USER:PASSWORD@HOST/GANZU_BAKERY_DB?sslmode=require"
   BAKERY_SEED_ADMIN_PASSWORD="password-admin-min-8-karakter"
   BAKERY_SEED_CASHIER_PASSWORD="password-kasir-min-8-karakter"
   ```
4. Jalankan perintah berikut dari root monorepo:
   ```bash
   npm run bakery:db:check
   npm run bakery:db:deploy
   npm run bakery:db:seed
   ```
