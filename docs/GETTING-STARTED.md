# Memulai Pengembangan

## 1. Prasyarat

- Node.js **20.19+** (disarankan Node 22 LTS).
- npm 10+.
- Akun **Neon** dengan project PostgreSQL aktif.
- Git.

Periksa versi:

```bash
node --version
npm --version
```

Docker tidak wajib. Database proyek ini adalah PostgreSQL di Neon, bukan
database lokal kedua.

## 2. Instalasi

Dari root repositori:

```bash
npm install
```

Perintah ini memasang dependency untuk `frontend` dan `backend`, lalu
menjalankan `prisma generate` melalui lifecycle `postinstall` backend.

## 3. Environment

Salin file contoh. Di PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Di bash:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Jangan menimpa `backend/.env` yang sudah berisi kredensial asli.

Isi `backend/.env`:

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Connection string PostgreSQL Neon. |
| `DATABASE_POOL_MAX` | Tidak | Ukuran maksimum pool koneksi, default 10. |
| `PORT` | Tidak | Port API, default 4000. |
| `CORS_ORIGIN` | Tidak | Origin frontend yang diizinkan, pisahkan dengan koma. Default mencakup `http://localhost:3000` dan `http://127.0.0.1:3000`. |
| `JWT_SECRET` | Ya | Secret acak minimal 32 karakter untuk menandatangani JWT. |
| `JWT_EXPIRES_IN` | Tidak | Masa berlaku token, default `1h` (contoh: `30m`, `1h`, `7d`). |
| `SEED_ADMIN_PASSWORD` | Ya saat seed | Password akun admin, minimal 8 karakter. |
| `SEED_RECEPTIONIST_PASSWORD` | Ya saat seed | Password akun resepsionis, minimal 8 karakter. |

Buat `JWT_SECRET` acak tanpa menuliskan nilainya ke log:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Salin hasilnya ke `backend/.env`. Jangan memakai nilai contoh di
`.env.example` dan jangan membagikan nilai asli.

Contoh bentuk `DATABASE_URL` (bukan kredensial asli):

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
```

Cara mendapatkan nilainya:

1. Buka dashboard Neon dan pilih project.
2. Klik **Connect**.
3. Salin connection string PostgreSQL. Gunakan koneksi **pooled** untuk
   aplikasi; gunakan **direct** bila diminta saat migration.
4. Tempel ke `backend/.env`. Jangan tempel ke source code atau dokumen.

`backend/.env` sudah diabaikan oleh `.gitignore`. Jangan menampilkan isinya ke
terminal, log, atau tangkapan layar.

Frontend memakai:

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Kosong | Bila kosong, browser memakai hostname halaman saat ini dan port `4000` (`/api/v1`). Bila diisi, gunakan host yang sama dengan halaman agar cookie sesi ikut terkirim. |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Base URL situs untuk metadata. |

## 4. Koneksi database Neon

Project Neon harus aktif. Jika project di-suspend karena tidak dipakai, buka
dashboard Neon dan aktifkan kembali.

`backend/src/config/env.ts` dan `backend/prisma.config.ts` memuat
`backend/.env` secara eksplisit, sehingga perintah tetap bekerja meskipun
dijalankan dari root repositori. Environment dari hosting tetap diprioritaskan
karena `dotenv` tidak menimpa variabel yang sudah ada.

Uji koneksi setelah backend berjalan:

```text
GET http://localhost:4000/api/v1/health/database
```

Respons sukses memiliki `data.status = "up"`.

## 5. Migration dan seed

Terapkan migration yang sudah tersedia, lalu isi data contoh:

```bash
npm run db:deploy
npm run db:seed
```

Dari folder `backend`, perintah yang setara:

```bash
cd backend
npx prisma migrate deploy
npm run db:seed
```

`db:deploy` menjalankan seluruh migration yang ada tanpa membuat migration
baru. Gunakan `db:migrate` hanya saat mengubah `schema.prisma` pada mode
pengembangan:

```bash
cd backend
npx prisma migrate dev --name nama_perubahan
```

Migration awal bernama `20261111000000_init_pohon_inn_database`, diikuti
`20261113080000_harden_room_type_constraints` untuk aturan nama tipe kamar unik
tanpa membedakan kapitalisasi dan harga positif. Statusnya dapat diperiksa
dengan:

```bash
cd backend
npx prisma migrate status
```

Seed membuat akun dan data contoh berikut:

| Peran | Email | Password |
| --- | --- | --- |
| Admin | `admin@pohoninn.local` | Nilai `SEED_ADMIN_PASSWORD` di `backend/.env`. |
| Resepsionis | `resepsionis@pohoninn.local` | Nilai `SEED_RECEPTIONIST_PASSWORD` di `backend/.env`. |

Password tidak ditulis di source code dan di-hash dengan bcrypt. Seed memakai
upsert, sehingga aman dijalankan berulang tanpa membuat duplikat. Setelah
upsert, seed memverifikasi bahwa hash yang tersimpan benar-benar cocok dengan
`SEED_ADMIN_PASSWORD` dan `SEED_RECEPTIONIST_PASSWORD`; bila tidak cocok, seed
gagal tanpa mencetak password atau hash.

Seed juga membuat 3 tipe kamar (`Superior`, `Deluxe`, `Executive`), 8 kamar,
dan satu tamu contoh. Semua harga dan nomor kamar adalah data demo. Detail
model dan alur migration ada di [DATABASE.md](DATABASE.md).

## 6. Menjalankan aplikasi

```bash
npm run dev
```

| Layanan | URL |
| --- | --- |
| Frontend | http://localhost:3000 |
| Frontend (alternatif) | http://127.0.0.1:3000 |
| Halaman login | http://localhost:3000/login |
| Dashboard | http://localhost:3000/dashboard |
| Manajemen kamar | http://localhost:3000/dashboard/rooms |
| Tambah kamar | http://localhost:3000/dashboard/rooms/create |
| Detail kamar | `http://localhost:3000/dashboard/rooms/<id>` |
| Manajemen tipe kamar | http://localhost:3000/dashboard/room-types |
| API root | http://localhost:4000 |
| Login API | `POST http://localhost:4000/api/auth/login` |
| Profil API | `GET http://localhost:4000/api/auth/me` |
| Health check | http://localhost:4000/api/v1/health |
| Health database | http://localhost:4000/api/v1/health/database |
| Prisma Studio | `npm run db:studio` |

Frontend dan backend juga bisa dijalankan terpisah:

```bash
npm run dev:frontend
npm run dev:backend
```

## 7. Perintah berguna

| Perintah | Fungsi |
| --- | --- |
| `npm run build` | Build backend (tsc) lalu frontend (Next.js). |
| `npm start` | Jalankan hasil build frontend dan backend. |
| `npm run lint` | ESLint untuk kedua workspace. |
| `npm run typecheck` | Pemeriksaan tipe TypeScript. |
| `npm run db:generate` | Generate Prisma Client. |
| `npm run db:migrate` | Buat/terapkan migration pada mode development. |
| `npm run db:deploy` | Terapkan migration pada deployment. |
| `npm run db:seed` | Isi data contoh (admin, resepsionis, tipe kamar, kamar, tamu). |
| `npm run db:reset` | **Destruktif:** reset database, migration, lalu seed. |
| `npm run db:studio` | Buka Prisma Studio. |
| `npm run auth:check` | Periksa kecocokan hash password akun seed dengan environment. |
| `npm run test:auth` | Smoke test login, token, profil, dan RBAC. |
| `npm run test:rooms` | Smoke test kamar, tipe kamar, validasi, dan RBAC. |
| `npm run test:room-types` | Smoke test CRUD tipe kamar, validasi, pencarian, pagination, dan RBAC. |
| `npm run test:guests` | Smoke test manajemen tamu dan RBAC. |
| `npm run test:reservations` | Smoke test reservasi, ketersediaan, dan anti-double booking. |
| `npm run test:payments` | Smoke test pembayaran, trigger saldo, void, dan RBAC. |
| `npm run test:invoices` | Smoke test invoice dan sinkronisasi tagihan. |
| `npm run test:check-in-out` | Smoke test antrean check-in, check-out, biaya tambahan, dan log. |
| `npm run test:dashboard` | Smoke test dashboard agregasi, tren harian, dan audit log. |
| `npm run test:reports` | Smoke test laporan operasional, finansial, okupansi, dan ekspor CSV. |

## 8. Pemeriksaan autentikasi

### 8.1 Kecocokan password seed

Jalankan dari root:

```bash
npm run auth:check
```

Perintah ini terhubung ke database (backend tidak perlu berjalan), lalu
memeriksa untuk setiap akun seed: user ditemukan, role sesuai, akun aktif, dan
hash password di database cocok dengan `SEED_ADMIN_PASSWORD` atau
`SEED_RECEPTIONIST_PASSWORD`. Output hanya berisi status boolean; password, hash,
token, dan connection string tidak dicetak. Exit code bernilai gagal bila ada
akun yang tidak cocok. Perbaiki nilai environment lalu jalankan
`npm run db:seed` hanya jika memang perlu menyelaraskan hash.

### 8.2 Smoke test API

Dengan backend berjalan pada port default:

```bash
npm run test:auth
```

Jika backend dijalankan pada port lain, set `AUTH_TEST_BASE_URL`, misalnya dari
PowerShell:

```powershell
$env:AUTH_TEST_BASE_URL="http://localhost:4103"
npm run test:auth
```

Script membaca password seed dan `JWT_SECRET` dari `backend/.env`, tidak
mencetaknya, dan menghapus akun sementara yang dibuat untuk kasus akun nonaktif.
Skenario yang diuji:

1. Login Admin berhasil.
2. Login Resepsionis berhasil.
3. Login dengan email berhuruf besar tetap berhasil (pencarian email tidak
   membedakan kapitalisasi).
4. Password salah ditolak.
5. Email tidak terdaftar ditolak.
6. Akun tidak aktif ditolak.
7. Token tidak valid dan kedaluwarsa ditolak.
8. Endpoint Admin menolak Resepsionis dengan `403`.
9. Profil pengguna berhasil diambil.
10. Cookie sesi HttpOnly, logout membersihkan cookie, dan endpoint reservasi
    memerlukan login.

### 8.3 Smoke test manajemen kamar

Dengan backend berjalan:

```bash
npm run test:rooms
```

Jika backend memakai port lain, set `ROOM_TEST_BASE_URL` (atau
`AUTH_TEST_BASE_URL`):

```powershell
$env:ROOM_TEST_BASE_URL="http://localhost:4103"
npm run test:rooms
```

Script membuat kamar dan tipe kamar sementara dengan awalan unik, lalu
membersihkannya kembali. Skenario yang diuji:

1. Admin membuat tipe kamar dan kamar baru.
2. Data tersimpan di PostgreSQL dan dapat dibaca Resepsionis.
3. Nomor kamar duplikat ditolak `409` dan harga negatif ditolak `422`.
4. Admin mengedit kamar dan mengubah status fisiknya.
5. Reservasi ditolak untuk kamar `MAINTENANCE`.
6. Resepsionis ditolak saat mengubah harga tipe kamar dan menghapus kamar
   (`403`).
7. Kamar dengan riwayat reservasi tidak dapat dihapus permanen (`409`).
8. Search, filter, pagination, dan endpoint `/api/v1/rooms` berjalan.
9. Tipe kamar dapat dinonaktifkan dan tidak dapat dipakai kamar baru.

### 8.4 Smoke test tipe kamar

Dengan backend berjalan:

```bash
npm run test:room-types
```

Jika backend memakai port lain, set `ROOM_TYPE_TEST_BASE_URL` (atau
`ROOM_TEST_BASE_URL`/`AUTH_TEST_BASE_URL`):

```powershell
$env:ROOM_TYPE_TEST_BASE_URL="http://localhost:4103"
npm run test:room-types
```

Script membuat tipe kamar sementara, menguji CRUD dan RBAC, lalu membersihkan
datanya. Skenario utama:

1. Resepsionis dapat membaca daftar dan detail tipe kamar.
2. Pagination, pencarian, dan filter `isActive` berjalan.
3. Admin dapat menambah dan mengubah tipe kamar; nama duplikat ditolak `409`.
4. Harga nol atau negatif ditolak `422`.
5. Resepsionis ditolak saat menambah, mengubah, menghapus, atau mengubah status
   (`403`).
6. Tipe kamar yang dipakai kamar tidak dapat dihapus (`409`).
7. Tipe kamar tanpa kamar dapat dihapus oleh Admin (`200`).
8. Tipe kamar yang sudah dihapus menghasilkan `404`.

### 8.5 Halaman manajemen kamar

| Halaman | Fungsi | Resepsionis |
| --- | --- | --- |
| `/dashboard/rooms` | Statistik, pencarian, filter, tabel/card kamar. | Baca-saja. |
| `/dashboard/rooms/create` | Form tambah kamar. | Diblokir dengan pesan khusus Admin. |
| `/dashboard/rooms/[id]` | Detail, edit, ubah status, hapus. | Baca-saja. |
| `/dashboard/room-types` | Daftar, tambah/edit, aktif/nonaktif tipe kamar. | Baca-saja. |

Status kamar ditampilkan sebagai badge: Tersedia, Terisi, Pembersihan, dan
Perawatan. Aksi tulis hanya muncul untuk `ADMIN`; pembatasan tetap ditegakkan
oleh API meskipun UI dilewati.

## 9. Troubleshooting

**`DATABASE_URL: Invalid input: expected string, received undefined`**

Pastikan `backend/.env` ada dan berisi `DATABASE_URL`. Konfigurasi memuat file
tersebut secara eksplisit dari lokasi `backend/.env`, termasuk saat perintah
dijalankan dari root. Pastikan nama file benar (bukan `.env.txt`) dan variabel
tidak diawali spasi atau karakter aneh.

**`P1001: Can't reach database server`**

Periksa project Neon masih aktif, connection string benar, dan SSL aktif
(`sslmode=require`). Untuk aplikasi dengan banyak koneksi, gunakan host pooled
dari Neon.

**Peringatan SSL dari driver `pg`**

Driver dapat menampilkan peringatan bahwa `sslmode=require` diperlakukan
seperti `verify-full`. Ini tidak menghentikan koneksi. Jangan mengubah URL Neon
hanya untuk menghilangkan peringatan.

**`DATABASE_URL` terbaca, tetapi tabel tidak ditemukan**

Jalankan `npm run db:deploy` dari root. Pastikan `DATABASE_URL` menunjuk
database Neon yang sama dengan yang dipakai saat migration.

**Prisma Client belum ada atau model baru tidak dikenali**

Jalankan:

```bash
npm run db:generate
```

**Seed gagal karena password**

Isi `SEED_ADMIN_PASSWORD` dan `SEED_RECEPTIONIST_PASSWORD` di `backend/.env`.
Keduanya wajib ada dan minimal 8 karakter.

**`JWT_SECRET` tidak valid atau belum diisi**

Isi `JWT_SECRET` di `backend/.env` dengan nilai acak minimal 32 karakter.
Jangan memakai placeholder dari `.env.example`. Setelah mengganti secret,
token lama otomatis tidak valid dan pengguna perlu login kembali.

**Login berhasil di API, tetapi cookie tidak terkirim dari frontend**

Pastikan request memakai `credentials: "include"`. Bila
`NEXT_PUBLIC_API_URL` kosong, frontend memakai hostname halaman saat ini dan
port `4000`, sehingga cookie tetap berada di host yang sama. Bila variabel itu
diisi, gunakan host yang sama dengan halaman (misalnya sama-sama `localhost`
atau sama-sama `127.0.0.1`). Backend harus mengizinkan origin halaman melalui
`CORS_ORIGIN`; nilai default mencakup `http://localhost:3000` dan
`http://127.0.0.1:3000`. Pada produksi, cookie memakai `Secure`, sehingga HTTPS
wajib digunakan.

**HMR gagal atau halaman 127.0.0.1 tidak interaktif**

`frontend/next.config.ts` sudah mengizinkan `127.0.0.1` melalui
`allowedDevOrigins`. Restart `npm run dev:frontend` setelah mengubah konfigurasi.
Jika memakai host atau IP LAN lain, tambahkan hostname tersebut ke
`allowedDevOrigins` dan origin lengkapnya ke `CORS_ORIGIN`.

**Migration belum diterapkan**

Periksa dari folder `backend`:

```bash
npx prisma migrate status
```

Lalu terapkan dari root:

```bash
npm run db:deploy
```

**Kamar tidak bisa dihapus (`409`)**

Kamar yang sudah memiliki riwayat reservasi sengaja tidak boleh dihapus
permanen. Ubah statusnya menjadi `MAINTENANCE` melalui halaman detail kamar
atau `PATCH /api/v1/rooms/:id/status`. Tipe kamar yang masih dipakai kamar juga
tidak dapat dihapus; nonaktifkan melalui
`PATCH /api/v1/room-types/:id/status` dengan body `{ "isActive": false }`.

**Tipe kamar nonaktif tidak muncul di form kamar**

Ini perilaku yang benar. Aktifkan kembali tipe kamar dari halaman
`/dashboard/room-types` sebelum memakainya untuk kamar baru.

**Kamar `AVAILABLE` tetap ditolak saat membuat reservasi**

Periksa tanggal reservasi. Status fisik `AVAILABLE` tidak menjamin kamar bebas
pada rentang tanggal tertentu; reservasi lain yang bertabrakan tetap menghasilkan
`409`. Detail aturan ada di [API-CONVENTIONS.md](API-CONVENTIONS.md).

**Ingin memulai database dari nol**

`npm run db:reset` menghapus seluruh data pada database yang ditunjuk
`DATABASE_URL`. Jangan jalankan pada database produksi. Untuk Neon, buat branch
pengembangan atau backup terlebih dahulu.
