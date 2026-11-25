# Pohon Inn Hotel Management System

Fondasi monorepo untuk sistem internal pengelolaan hotel Pohon Inn. Repositori
ini berisi **arsitektur, konfigurasi database, autentikasi/RBAC, master data
kamar, dan endpoint reservasi awal**, bukan aplikasi fitur lengkap. Fitur bisnis
ditambahkan secara bertahap.

> Seluruh nama, harga, dan data yang digunakan adalah **data contoh** untuk
> pengembangan, bukan data resmi Pohon Inn.

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Frontend | Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Lucide React |
| Backend | Node.js, Express 5, TypeScript, Zod, JWT, bcrypt |
| Database | PostgreSQL di Neon, Prisma ORM 7 |
| Dokumentasi | Markdown dan Mermaid |
| Tooling | npm workspaces, ESLint, TypeScript |

Database proyek ini hanya PostgreSQL di Neon. Tidak ada MySQL, MongoDB, atau
database kedua.

## Struktur Folder

```text
Hotel/
├─ frontend/                 Next.js App Router
│  ├─ src/app/               route, layout, metadata, global CSS
│  ├─ src/components/        UI, layout, komponen bersama
│  ├─ src/config/            konfigurasi situs dan navigasi
│  ├─ src/features/          modul per domain (ditambahkan bertahap)
│  ├─ src/hooks/             custom React hooks
│  ├─ src/lib/               utility dan API client
│  └─ src/types/             tipe lintas fitur
├─ backend/                  REST API Express
│  ├─ prisma/                schema, migration, dan seed
│  └─ src/
│     ├─ config/             validasi environment
│     ├─ lib/                Prisma Client singleton
│     ├─ middlewares/        auth, RBAC, validasi, error handler
│     ├─ modules/            modul fitur (auth, admin, health, rooms, room-types, reservations)
│     ├─ routes/             agregator route /api/v1
│     └─ utils/              helper response dan error
├─ docs/                     arsitektur, API, database, PRD, roadmap
├─ package.json              npm workspaces
└─ .env.example per app      contoh konfigurasi tanpa kredensial
```

## Prasyarat

- Node.js **20.19+** (disarankan 22 LTS)
- npm 10+
- Project PostgreSQL di **Neon** yang aktif dan connection string-nya

Docker tidak diperlukan.

## Memulai

```bash
# 1. Install dependency seluruh workspace
npm install

# 2. Siapkan environment
# PowerShell:
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
# bash:
# cp backend/.env.example backend/.env
# cp frontend/.env.example frontend/.env

# 3. Isi DATABASE_URL di backend/.env dengan connection string Neon.
#    Isi juga SEED_ADMIN_PASSWORD, SEED_RECEPTIONIST_PASSWORD, dan JWT_SECRET.
#    Jangan commit backend/.env.

# 4. Terapkan migration lalu isi data contoh
npm run db:deploy
npm run db:seed

# 5. Jalankan frontend dan backend
npm run dev
```

| Layanan | URL |
| --- | --- |
| Frontend | http://localhost:3000 |
| API | http://localhost:4000 |
| Health check | http://localhost:4000/api/v1/health |
| Health database | http://localhost:4000/api/v1/health/database |
| Login | `POST http://localhost:4000/api/auth/login` |
| Profil pengguna | `GET http://localhost:4000/api/auth/me` |
| Daftar kamar | `GET http://localhost:4000/api/rooms` (perlu login) |
| Daftar tipe kamar | `GET http://localhost:4000/api/room-types` (perlu login) |
| Buat reservasi | `POST http://localhost:4000/api/v1/reservations` (perlu login) |

Frontend dapat dibuka lewat `http://localhost:3000` atau
`http://127.0.0.1:3000`. Keduanya diizinkan oleh `CORS_ORIGIN` default. Gunakan
host yang sama untuk halaman dan API agar cookie sesi `HttpOnly` ikut terkirim;
detailnya ada di [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md).

Akun demo setelah seed:

| Peran | Email | Password |
| --- | --- | --- |
| Admin | `admin@pohoninn.local` | Nilai `SEED_ADMIN_PASSWORD`. |
| Resepsionis | `resepsionis@pohoninn.local` | Nilai `SEED_RECEPTIONIST_PASSWORD`. |

Password tidak ditulis di source code. Nilainya dibaca dari `backend/.env` dan
di-hash dengan bcrypt. Panduan lengkap ada di
[docs/GETTING-STARTED.md](docs/GETTING-STARTED.md).

## Perintah Utama

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Jalankan frontend dan backend bersamaan. |
| `npm run dev:frontend` | Jalankan Next.js saja. |
| `npm run dev:backend` | Jalankan Express saja. |
| `npm run build` | Build backend lalu frontend. |
| `npm start` | Jalankan hasil build frontend dan backend. |
| `npm run lint` | ESLint kedua workspace. |
| `npm run typecheck` | Pemeriksaan tipe TypeScript. |
| `npm run db:migrate` | Buat/terapkan migration Prisma saat mengubah schema. |
| `npm run db:deploy` | Terapkan migration yang sudah ada. |
| `npm run db:seed` | Isi akun, tipe kamar, kamar, dan tamu contoh. |
| `npm run db:generate` | Generate Prisma Client. |
| `npm run db:studio` | Buka Prisma Studio. |
| `npm run db:reset` | **Destruktif:** reset database, migration, lalu seed. |
| `npm run auth:check` | Periksa kecocokan hash password akun seed dengan environment. |
| `npm run test:auth` | Smoke test login, JWT, profil, dan RBAC (backend harus berjalan). |
| `npm run test:rooms` | Smoke test CRUD kamar, validasi, filter, pagination, dan RBAC (backend harus berjalan). |
| `npm run test:room-types` | Smoke test CRUD tipe kamar, validasi, pencarian, pagination, dan RBAC (backend harus berjalan). |
| `npm run test:guests` | Smoke test manajemen tamu dan RBAC (backend harus berjalan). |
| `npm run test:reservations` | Smoke test reservasi, ketersediaan, dan anti-double booking (backend harus berjalan). |
| `npm run test:payments` | Smoke test pembayaran, trigger saldo, void, dan RBAC (backend harus berjalan). |
| `npm run test:invoices` | Smoke test invoice dan sinkronisasi tagihan (backend harus berjalan). |
| `npm run test:check-in-out` | Smoke test check-in, check-out, tagihan, activity log, dan RBAC (backend harus berjalan). |
| `npm run test:dashboard` | Smoke test dashboard agregasi, metrik kamar/reservasi/finansial, dan audit log (backend harus berjalan). |
| `npm run test:reports` | Smoke test laporan operasional, finansial, okupansi, dan ekspor CSV (backend harus berjalan). |

## Status Modul & Kesiapan Produksi (Tahap 1–12)

Seluruh modul telah selesai diimplementasikan, terintegrasi penuh, dan teruji secara menyeluruh:

1. **Authentication & Authorization (RBAC)**: Login email/password bcrypt, JWT HS256 via cookie `HttpOnly`, proteksi brute force rate limiting, pembagian role `ADMIN` dan `RECEPTIONIST`.
2. **Master Data Room & Room Types**: CRUD kamar dan tipe kamar, proteksi integritas kamar berelasi, status fisik (`AVAILABLE`, `OCCUPIED`, `CLEANING`, `MAINTENANCE`), filter, pagination, pencarian.
3. **Guest Management**: CRUD data tamu, pencarian multi-kolom, validasi identitas unik, proteksi penghapusan tamu dengan riwayat reservasi.
4. **Reservation Management**: Alur pemesanan kamar lengkap, validasi tanggal menginap & kapasitas tamu, pencegahan double booking dengan PostgreSQL exclusion constraint, rincian biaya, diskon, dan pajak.
5. **Payment Management**: Pencatatan pembayaran deposit dan pelunasan, dukungan metode `CASH`, `TRANSFER`, `QRIS`, sinkronisasi saldo otomatis via PostgreSQL trigger `payments_sync_totals`, proteksi void hanya untuk Admin.
6. **Invoice Management**: Pembuatan invoice otomatis dengan penomoran unik, rincian kamar, diskon, pajak, biaya tambahan, tampilan invoice ramah cetak.
7. **Check-In & Check-Out Management**: Alur antrean tamu datang dan keluar, validasi kelayakan check-in, penambahan biaya tambahan (*additional charges*), validasi pelunasan tagihan sebelum check-out, override khusus Admin, update status kamar otomatis ke `CLEANING`/`AVAILABLE`.
8. **Dashboard & Real-Time Analytics**: Visualisasi distribusi status kamar, KPI operasional (total reservasi, check-in hari ini, in-house guests), KPI finansial terproteksi khusus Admin, grafik tren interaktif harian, tabel reservasi terbaru, audit trail ringkas.
9. **Reports & CSV Data Export**: Laporan komprehensif (pendapatan, reservasi, okupansi kamar-malam, pembayaran, performa kamar), filter rentang tanggal fleksibel, filter tipe kamar, dan ekspor file CSV standar RFC 4180 dengan **UTF-8 Byte Order Mark (`\uFEFF`)** untuk kompabilitas instan dengan Microsoft Excel.
10. **System Audit Logs**: Pencatatan riwayat setiap aksi sensitif (*create, update, status change, delete*) pada entitas kamar, tipe kamar, tamu, reservasi, pembayaran, invoice, dan check-in/out.
11. **Production Readiness & Hardening**: Strict typing TypeScript, zero lint warning ESLint, Helmet security headers, CORS origin restriction, database index optimization, graceful shutdown.

## Dokumentasi

- [Indeks dokumentasi](docs/README.md)
- [Arsitektur](docs/ARCHITECTURE.md)
- [Memulai pengembangan](docs/GETTING-STARTED.md)
- [Konvensi API](docs/API-CONVENTIONS.md)
- [Database dan Prisma](docs/DATABASE.md)
- [PRD](docs/PRD.md)
- [ERD](docs/ERD.md)
- [Flowchart](docs/FLOWCHART.md)
- [Roadmap](docs/ROADMAP.md)
