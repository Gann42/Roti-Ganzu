# Arsitektur

## 1. Tujuan

Fondasi ini dibuat agar Pohon Inn dapat tumbuh secara bertahap tanpa harus
mengubah fondasi teknologi di tengah jalan. Fokusnya:

- batas jelas antara antarmuka, API, dan database;
- struktur modular per domain bisnis;
- konfigurasi yang dapat dijalankan ulang di mesin lain;
- ruang untuk pengujian, deployment, dan penambahan fitur.

## 2. Gambaran sistem

```mermaid
flowchart LR
    U[Browser / Admin & Resepsionis] --> F[Next.js App Router<br/>frontend/]
    F -->|REST /api/v1 dan /api/auth| B[Express API<br/>backend/]
    B --> P[Prisma Client]
    P --> D[(PostgreSQL Neon)]
    F -. dokumentasi .-> DOC[docs/]
```

Frontend tidak mengakses database secara langsung. Semua data bisnis melewati
REST API agar aturan akses, validasi, dan audit dapat dijaga di satu tempat.
Satu-satunya database adalah PostgreSQL di Neon.

## 3. Monorepo

```text
pohon-inn/
├─ frontend/        Next.js App Router + TypeScript
├─ backend/         Express + Prisma + PostgreSQL Neon
├─ docs/            dokumentasi teknis dan produk
└─ package.json     npm workspaces + skrip orkestrasi
```

`package.json` di root memakai **npm workspaces**. Perintah seperti
`npm run dev` menjalankan kedua workspace, sementara setiap workspace tetap
dapat dijalankan sendiri dari foldernya.

## 4. Frontend

```text
frontend/
├─ src/app/              route, layout, metadata, global CSS
├─ src/components/
│  ├─ layout/            header, footer
│  ├─ shared/            komponen lintas halaman
│  └─ ui/                primitif shadcn/ui
├─ src/config/           konfigurasi situs dan navigasi
├─ src/features/         modul per domain bisnis (bertahap)
├─ src/hooks/            custom React hooks (shadcn/ui)
├─ src/lib/              util, API client
├─ src/types/            tipe lintas fitur
├─ components.json       konfigurasi shadcn/ui
└─ public/               aset statis
```

Prinsip:

- **App Router** menjadi lapisan komposisi halaman. Logika bisnis tidak
  ditumpuk di `page.tsx`.
- **shadcn/ui** adalah kode yang dimiliki proyek, bukan dependensi kotak hitam.
  Komponen hasil generator ditempatkan di `src/components/ui`.
- **Fitur** ditempatkan di `src/features/<domain>` dengan public API melalui
  `index.ts` bila modul mulai besar. Fitur `auth` menyediakan API client,
  provider sesi, hook `useAuth`, halaman login, dan status login di header.
- **Server vs client component** dipilih berdasarkan kebutuhan. Landing page
  saat ini server component; provider dan form login adalah client component.
- Konfigurasi API memakai `NEXT_PUBLIC_API_URL` bila diisi. Bila kosong,
  browser memakai hostname halaman saat ini dan port `4000` agar cookie sesi
  tetap berada di host yang sama.

Pola modul fitur yang disarankan:

```text
src/features/reservations/
├─ api/            request ke backend
├─ components/     komponen UI reservasi
├─ hooks/          state dan data fetching
├─ schemas/        validasi form
├─ types.ts
└─ index.ts
```

## 5. Backend

```text
backend/
├─ prisma/
│  ├─ schema.prisma
│  └─ migrations/
├─ src/
│  ├─ config/           validasi environment
│  ├─ lib/              Prisma Client singleton
│  ├─ middlewares/      authenticateToken, authorizeRole, validateRequest,
│  │                    error handler, 404
│  ├─ modules/
│  │  ├─ auth/          login, logout, profil, JWT, cookie
│  │  ├─ admin/         contoh endpoint admin-only
│  │  ├─ health/        health check API dan database
│  │  └─ reservations/  pembuatan reservasi dan anti-double-booking
│  ├─ routes/           agregator router /api/v1
│  ├─ types/            tipe auth dan augmentasi Request
│  ├─ utils/            ApiError, response, async handler
│  ├─ app.ts            konfigurasi Express
│  └─ server.ts         bootstrap + graceful shutdown
├─ prisma.config.ts
└─ .env.example
```

Sebuah modul fitur memiliki route, controller, dan service sendiri. Contoh
`modules/health` dapat dijadikan acuan:

```text
modules/health/
├─ health.routes.ts
├─ health.controller.ts
└─ health.service.ts
```

Alur request:

```text
Request
  → global middleware (helmet, cors, cookie parser, json, logger)
  → router /api/v1
  → routes modul
  → authenticateToken / authorizeRole (bila route dilindungi)
  → controller (HTTP)
  → service (aturan bisnis)
  → Prisma
  → response envelope
```

Controller tidak berisi query Prisma yang panjang. Service tidak mengetahui
detail `Request`/`Response`. Pemisahan ini memudahkan pengujian unit dan
perubahan transport di masa depan.

Pembuatan reservasi memakai transaksi `Serializable`. Setiap reservasi menunjuk
satu kamar dan satu rentang tanggal. Exclusion constraint PostgreSQL
`reservations_no_active_room_overlap` memakai `daterange(check_in_date,
check_out_date, '[)')` dengan predicate `status <> 'CANCELLED'`, sehingga dua
request bersamaan tidak dapat memesan kamar yang sama pada tanggal yang
bertabrakan, tanggal check-out tidak dihitung sebagai malam menginap, dan
reservasi batal tidak memblokir kamar. Detailnya ada di
[DATABASE.md](DATABASE.md).

### Autentikasi dan otorisasi

- Login memverifikasi email, password bcrypt, `isActive`, dan role dari model
  `User` yang sudah ada. Tidak ada tabel user baru.
- JWT HS256 ditandatangani dengan `JWT_SECRET`, memakai issuer
  `pohon-inn-api`, audience `pohon-inn-client`, dan masa berlaku
  `JWT_EXPIRES_IN`.
- Browser menerima token melalui cookie `pohoninn_session` yang `HttpOnly` dan
  `SameSite=Lax`; klien API dapat memakai `Authorization: Bearer`.
- `authenticateToken` memverifikasi token lalu memuat ulang pengguna aktif dari
  database. Perubahan role atau penonaktifan akun berlaku segera.
- `authorizeRole` menegakkan batas role di backend. `ADMIN` memiliki akses
  penuh; `RECEPTIONIST` hanya boleh menjalankan operasional resepsionis.
- Endpoint reservasi memerlukan login dan mengambil `createdBy` dari token,
  bukan dari body.
- Respons autentikasi hanya berisi field pengguna yang aman. Password, hash,
  token, dan secret tidak pernah dikirim ke client atau ditulis ke log.

## 6. Data

- PostgreSQL di Neon menjadi satu-satunya database.
- Prisma menangani skema, migration, dan tipe query.
- Sembilan model tersedia: `User`, `RoomType`, `Room`, `Guest`, `Reservation`,
  `Payment`, `AdditionalCharge`, `Invoice`, dan `ActivityLog`.
- Seed menyediakan 2 akun demo, 3 tipe kamar, 8 kamar, dan 1 tamu contoh.
  Seed bersifat idempoten karena memakai upsert.
- Prisma Client diinstansiasi satu kali di `src/lib/prisma.ts`.
- Generated client berada di `backend/src/generated/prisma` dan tidak
  di-commit.
- Detail alur kerja ada di [DATABASE.md](DATABASE.md).

## 7. Konvensi lintas bagian

| Aspek | Konvensi |
| --- | --- |
| Bahasa kode | Inggris untuk identifier; teks UI dalam Bahasa Indonesia. |
| API base | `/api/v1`; autentikasi juga tersedia di `/api/auth` |
| Auth | JWT di cookie HttpOnly atau Bearer; RBAC ditegakkan di backend |
| Response | `{ success, message, data, meta? }` |
| Error | `{ success: false, message, errors? }` |
| Environment | Divalidasi saat startup; jangan membaca `process.env` tersebar. |
| Nama file | `kebab-case` untuk file, `PascalCase` untuk komponen. |
| Tipe | `strict: true`; hindari `any` tanpa alasan. |
| Rahasia | Hanya di `.env`; `.env.example` berisi placeholder. |

## 8. Batas yang disengaja

Belum ada pada tahap ini:

- rate limiting login dan perlindungan brute force;
- CRUD pengguna, tipe kamar, kamar, dan tamu;
- endpoint daftar, ubah, dan batal reservasi;
- endpoint pembayaran, invoice, check-in/out, dan laporan;
- dashboard dan fitur frontend untuk alur operasional hotel;
- testing suite otomatis terintegrasi dan CI.

Model database dan endpoint pembuatan reservasi sudah tersedia. Fitur lain
ditambahkan saat modul terkait dikerjakan, mengikuti urutan di
[ROADMAP.md](ROADMAP.md).
