# Konvensi API

## 1. Base URL dan versioning

Semua endpoint bisnis berada di bawah:

```text
/api/v1
```

Health check:

```text
GET /api/v1/health
GET /api/v1/health/database
```

Endpoint autentikasi tersedia pada path yang diminta:

```text
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/me
```

Router yang sama juga dipasang di `/api/v1/auth/...` agar konsisten dengan
versioning API lainnya.

Jika terjadi perubahan yang tidak kompatibel, buat versi baru (`/api/v2`)
alih-alih memecah kontrak `/api/v1` secara diam-diam.

## 2. Format respons sukses

```json
{
  "success": true,
  "message": "Data kamar berhasil diambil",
  "data": {}
}
```

Dengan metadata opsional:

```json
{
  "success": true,
  "message": "OK",
  "data": [],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 120
  }
}
```

## 3. Format respons gagal

```json
{
  "success": false,
  "message": "Validasi request gagal",
  "errors": [
    { "path": "email", "message": "Format email tidak valid" }
  ]
}
```

Jangan mengirim stack trace, query SQL, atau detail koneksi ke client produksi.

## 4. Status code

| Kode | Penggunaan |
| --- | --- |
| `200` | Request berhasil. |
| `201` | Resource berhasil dibuat. |
| `204` | Berhasil tanpa body (misalnya delete). |
| `400` | Request tidak valid secara umum. |
| `401` | Belum terautentikasi. |
| `403` | Tidak memiliki izin. |
| `404` | Resource/route tidak ditemukan. |
| `409` | Konflik, misalnya double booking atau email duplikat. |
| `422` | Validasi field gagal. |
| `500` | Kesalahan server yang tidak terduga. |
| `503` | Dependency tidak tersedia, misalnya database. |

## 5. Validasi

- Gunakan Zod di boundary request.
- Validasi dilakukan di controller atau schema modul sebelum memanggil service.
- Pesan validasi dalam Bahasa Indonesia dan tidak membocorkan detail internal.
- Jangan memercayai `req.body`, `req.params`, atau `req.query` mentah.

Contoh alur yang disarankan:

```text
route → validation schema → controller → service → Prisma
```

## 6. Penamaan endpoint

Gunakan noun jamak dan kata kerja HTTP:

```text
GET    /api/v1/rooms
GET    /api/v1/rooms/:id
POST   /api/v1/rooms
PATCH  /api/v1/rooms/:id
DELETE /api/v1/rooms/:id
```

- `PATCH` untuk perubahan sebagian, `PUT` hanya jika mengganti seluruh resource.
- Gunakan `:id` untuk identifier path.
- Filter dan pagination memakai query string: `?page=1&pageSize=20&status=available`.
- Jangan menaruh kata kerja di path jika bisa diwakili metode HTTP.

## 7. Endpoint reservasi

### `POST /api/v1/reservations`

Membuat satu reservasi untuk **satu kamar**. Harga kamar diambil dari
`room_types.price` saat request diproses dan disimpan sebagai snapshot di
`reservations.room_price`.

Endpoint ini memerlukan autentikasi. Kirim cookie sesi (browser) atau header
`Authorization: Bearer <token>` (klien API).

Request:

```json
{
  "guestId": "cmxxxxxxxxxxxx",
  "roomId": "cmxxxxxxxxxxxx",
  "checkInDate": "2026-12-01",
  "checkOutDate": "2026-12-03",
  "numberOfGuests": 2,
  "discount": 0,
  "tax": 0,
  "notes": "Contoh catatan"
}
```

Aturan:

- Pengguna harus login sebagai `ADMIN` atau `RECEPTIONIST`.
- `createdBy` diambil dari pengguna pada token, bukan dari body request.
- `guestId` dan `roomId` wajib berupa ID yang valid.
- `checkInDate` dan `checkOutDate` wajib berformat `YYYY-MM-DD`.
- `checkOutDate` harus setelah `checkInDate`.
- Tanggal check-out bersifat eksklusif; kamar hanya ditempati pada malam
  check-in sampai sehari sebelum check-out.
- `numberOfGuests` minimal 1 dan tidak boleh melebihi kapasitas tipe kamar.
- `discount` dan `tax` tidak boleh negatif; total akhir tidak boleh negatif.
- Tamu harus ada; pengguna pembuat harus aktif; kamar dan tipe kamar harus ada
  dan aktif.
- Satu request hanya untuk satu kamar. Untuk beberapa kamar, buat beberapa
  reservasi.
- Status awal reservasi adalah `PENDING`.
- Nomor reservasi dibuat otomatis dengan format `RSV-YYYYMMDD-XXXXXX`.

Respons sukses `201`:

```json
{
  "success": true,
  "message": "Reservasi berhasil dibuat",
  "data": {
    "id": "cmxxxxxxxxxxxx",
    "reservationCode": "RSV-20261201-A1B2C3",
    "guestId": "cmxxxxxxxxxxxx",
    "roomId": "cmxxxxxxxxxxxx",
    "checkInDate": "2026-12-01T00:00:00.000Z",
    "checkOutDate": "2026-12-03T00:00:00.000Z",
    "numberOfGuests": 2,
    "numberOfNights": 2,
    "roomPrice": "350000",
    "subtotal": "700000",
    "discount": "0",
    "tax": "0",
    "totalAmount": "700000",
    "paidAmount": "0",
    "remainingAmount": "700000",
    "status": "PENDING"
  }
}
```

Nilai `Decimal` dapat diserialisasi sebagai string oleh Prisma. Klien harus
memperlakukannya sebagai nominal, bukan angka floating point.

Status gagal yang mungkin:

| Kode | Penyebab |
| --- | --- |
| `401` | Belum login, token tidak valid, atau token kedaluwarsa. |
| `400` | Pengguna pembuat tidak aktif, kamar/tipe kamar tidak valid, jumlah tamu melebihi kapasitas, atau diskon melebihi total. |
| `404` | Tamu tidak ditemukan. |
| `409` | Kamar sudah dipesan pada rentang tanggal yang bertabrakan, termasuk saat dua request masuk bersamaan. |
| `422` | Format tanggal atau field lain tidak valid. |
| `500` | Kesalahan tak terduga, misalnya database tidak tersedia. |

Setiap reservasi yang berhasil juga menulis `activity_logs` dengan aksi
`CREATE_RESERVATION` dan `entity = "reservation"`.

## 8. Autentikasi dan otorisasi

### `POST /api/auth/login`

Request:

```json
{
  "email": "admin@pohoninn.local",
  "password": "password-dari-env"
}
```

Respons sukses `200`:

```json
{
  "success": true,
  "message": "Login berhasil",
  "data": {
    "id": "cmxxxxxxxxxxxx",
    "name": "Admin Demo Pohon Inn",
    "email": "admin@pohoninn.local",
    "role": "ADMIN",
    "isActive": true,
    "createdAt": "2026-11-11T00:00:00.000Z",
    "updatedAt": "2026-11-11T00:00:00.000Z"
  }
}
```

- Password diverifikasi dengan bcrypt terhadap `users.password`.
- Email dicari tanpa membedakan huruf besar/kecil, lalu password dan `isActive`
  diperiksa. Role disertakan dalam token dan diperiksa oleh middleware RBAC.
- JWT ditandatangani dengan `JWT_SECRET` (HS256, issuer `pohon-inn-api`,
  audience `pohon-inn-client`, masa berlaku `JWT_EXPIRES_IN`).
- Token **tidak** dikembalikan di body. Token dikirim melalui cookie
  `pohoninn_session` yang bersifat `HttpOnly`, `SameSite=Lax`, dan `Secure`
  pada produksi.
- `401` untuk email tidak terdaftar atau password salah, dengan pesan yang sama
  agar keberadaan akun tidak mudah ditebak.
- `403` untuk akun nonaktif.
- `422` untuk field yang tidak valid. Frontend menampilkan pesan field dari
  `errors[].message`.

### `POST /api/auth/logout`

Menghapus cookie sesi dan selalu mengembalikan `200`. Logout bersifat
idempoten; token JWT yang sudah diterbitkan tetap valid sampai kedaluwarsa
karena sistem belum memakai daftar token yang dicabut.

### `GET /api/auth/me`

Memerlukan cookie sesi atau header:

```text
Authorization: Bearer <access-token>
```

Mengembalikan data pengguna yang sedang login tanpa password atau hash.
Middleware memuat ulang pengguna dari database, sehingga akun yang dinonaktifkan
langsung kehilangan akses meskipun tokennya belum kedaluwarsa.

Token yang tidak ada, tidak valid, salah issuer/audience, atau kedaluwarsa
ditolak dengan `401`.

### Role

| Role | Akses |
| --- | --- |
| `ADMIN` | Akses penuh, termasuk pengelolaan pengguna, harga tipe kamar, laporan pendapatan, dan seluruh transaksi. |
| `RECEPTIONIST` | Operasional tamu, reservasi, check-in/out, pembayaran, dan riwayat reservasi. Tidak boleh mengelola akun admin, mengubah harga tipe kamar, atau membuka laporan khusus admin. |

Middleware yang tersedia:

- `authenticateToken` — mengambil token dari cookie/Bearer, memverifikasi JWT,
  lalu memuat pengguna aktif dari database.
- `authorizeRole(...roles)` — menolak role yang tidak diizinkan dengan `403`.
  `ADMIN` selalu diizinkan.
- `validateRequest(schema)` — memvalidasi body dengan Zod dan meneruskan hasil
  transformasinya ke controller.
- `errorHandler` — memetakan `ZodError`, `ApiError`, dan error tak terduga ke
  response envelope yang konsisten.

Contoh endpoint admin-only untuk verifikasi RBAC:

```text
GET /api/v1/admin/users
```

Resepsionis mendapat `403`; admin mendapat daftar pengguna tanpa field password.

### Penyimpanan token di frontend

Browser mengirim cookie secara otomatis bila request memakai
`credentials: "include"`. Klien API non-browser dapat memakai header Bearer.
Jangan menyimpan token di `localStorage` atau menampilkannya di log.

Bila `NEXT_PUBLIC_API_URL` tidak diisi, frontend memakai hostname halaman saat
ini dan port backend `4000` agar cookie tetap same-host. Bila variabel diisi,
gunakan host yang sama dengan halaman. Origin halaman harus terdaftar di
`CORS_ORIGIN`.

## 9. Error handling

Semua error melewati satu error handler. Gunakan `ApiError` untuk error yang
diharapkan:

```ts
throw ApiError.notFound("Kamar tidak ditemukan");
throw ApiError.conflict("Kamar sudah dipesan pada tanggal tersebut");
```

`ZodError` otomatis dipetakan menjadi respons `422`. Error tak terduga menjadi
`500` dengan pesan generik pada mode produksi.

## 10. CORS dan keamanan dasar

- Origin diatur oleh `CORS_ORIGIN` (bisa beberapa origin, dipisahkan koma).
  Default development mencakup `http://localhost:3000` dan
  `http://127.0.0.1:3000`; origin lain harus ditambahkan secara eksplisit.
- `helmet` aktif secara default.
- Body JSON dibatasi 1 MB.
- CORS mengizinkan kredensial agar cookie sesi dapat dikirim dari frontend.
- Jangan mengaktifkan kredensial CORS untuk origin yang tidak dikenal.
- Rate limiting login belum diimplementasikan dan perlu ditambahkan sebelum
  produksi.
