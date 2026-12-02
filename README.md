# GANZU BAKERY POS

Sistem Point of Sale (POS), manajemen produk, resep, produksi, pembelian, inventaris, laporan penjualan, dan pembayaran untuk **GANZU BAKERY** (Single Store).

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Frontend | Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Lucide React |
| Backend | Node.js, Express 5, TypeScript, Zod, JWT (`ganzu_bakery_session`), bcryptjs |
| Database | PostgreSQL (Neon), Prisma ORM 7 (`backend/prisma/bakery/schema.prisma`) |
| Pembayaran | Tunai (Cash), Transfer Bank / QRIS / VA (Midtrans Snap + fallback manual) |

## Struktur Monorepo

```text
.
├─ frontend/                 Next.js App Router (Vercel)
│  ├─ src/app/               Halaman POS, Produk, Kategori, Stok, Transaksi, Resep, Produksi, Pembelian, Supplier, User, Settings, Laporan, Log Aktivitas
│  ├─ src/features/          Modul domain frontend GANZU BAKERY POS
│  └─ src/lib/               API client, kalkulator PPN & diskon, utilitas format
├─ backend/                  REST API Express (Railway)
│  ├─ prisma/bakery/         Schema Prisma, migrasi, dan seed GANZU BAKERY POS
│  ├─ scripts/               Skrip verifikasi isolasi DB & suite uji integrasi/regresi
│  └─ src/                   Controllers, services, schemas, middlewares, utils
└─ docs/                     Dokumentasi teknis database & status proyek Bakery
```

## Perintah Penting

```bash
# Pengembangan lokal (memakai BAKERY_DB_TARGET=test -> BAKERY_TEST_DATABASE_URL)
npm run dev

# Validasi & generate Prisma Client Bakery
npm run bakery:db:validate
npm run bakery:db:generate

# Verifikasi isolasi database testing & koneksi PostgreSQL
npm run bakery:test:db:check
npm run bakery:db:check

# Typecheck, lint, & build seluruh workspace
npm run typecheck
npm run lint
npm run build

# Pengujian (wajib dengan backend pada BAKERY_DB_TARGET=test)
npm run test:bakery:discount
npm run test:bakery:ppn
```

## Dokumentasi Terkait

- [Status Proyek GANZU BAKERY POS](docs/BAKERY-STATUS.md)
- [Database & Prisma GANZU BAKERY POS](docs/BAKERY-DATABASE.md)
- [Audit Stage 8](docs/BAKERY-STAGE8-FINAL-AUDIT.md)
