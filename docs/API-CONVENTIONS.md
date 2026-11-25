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
PUT    /api/v1/rooms/:id
PATCH  /api/v1/rooms/:id/status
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

## 9. Manajemen kamar dan tipe kamar

Semua endpoint pada bagian ini memerlukan autentikasi (cookie sesi atau header
`Authorization: Bearer <token>`). Router dipasang pada dua path yang setara:

```text
/api/rooms        /api/v1/rooms
/api/room-types   /api/v1/room-types
```

`GET` dapat diakses `ADMIN` dan `RECEPTIONIST`. Seluruh operasi tulis
(`POST`, `PUT`, `PATCH`, `DELETE`) hanya untuk `ADMIN`; role lain mendapat
`403`.

### 9.1 Status fisik kamar

| Status | Arti |
| --- | --- |
| `AVAILABLE` | Kamar siap dijual. |
| `OCCUPIED` | Kamar sedang ditempati tamu. |
| `CLEANING` | Kamar sedang dibersihkan. |
| `MAINTENANCE` | Kamar sedang dalam perawatan atau tidak dijual sementara. |

Status ini adalah **status fisik**, bukan ketersediaan berdasarkan tanggal.
Ketersediaan untuk rentang tanggal tertentu tetap dihitung dari irisan
reservasi aktif. Reservasi baru hanya boleh dibuat untuk kamar berstatus
`AVAILABLE`; `OCCUPIED`, `CLEANING`, dan `MAINTENANCE` ditolak.

Kamar yang memiliki reservasi `CHECKED_IN` tidak dapat diubah ke status selain
`OCCUPIED`. Lakukan check-out terlebih dahulu.

### 9.2 Endpoint kamar

```text
GET    /api/v1/rooms
GET    /api/v1/rooms/:id
POST   /api/v1/rooms
PUT    /api/v1/rooms/:id
PATCH  /api/v1/rooms/:id/status
DELETE /api/v1/rooms/:id
```

Query `GET /rooms`:

| Parameter | Keterangan |
| --- | --- |
| `q` | Cari nomor kamar, deskripsi, atau nama tipe kamar (tidak membedakan kapitalisasi). |
| `roomTypeId` | Filter berdasarkan tipe kamar. |
| `floor` | Filter lantai (1-100). |
| `status` | Salah satu status fisik kamar. |
| `page` | Halaman, minimal 1, default 1. |
| `pageSize` | Jumlah per halaman, 1-100, default 10. |

Respons daftar menyertakan `meta`:

```json
{
  "page": 1,
  "pageSize": 10,
  "total": 8,
  "totalPages": 1,
  "stats": {
    "total": 8,
    "AVAILABLE": 5,
    "OCCUPIED": 1,
    "CLEANING": 1,
    "MAINTENANCE": 1
  },
  "floors": [1, 2, 3]
}
```

`stats` dan `floors` dihitung dari seluruh kamar, bukan hanya halaman yang
sedang ditampilkan. Detail kamar juga menyertakan maksimal 5 reservasi terbaru
dan `_count.reservations`.

Body `POST /rooms`:

```json
{
  "roomNumber": "301",
  "roomTypeId": "cmxxxxxxxxxxxx",
  "floor": 3,
  "status": "AVAILABLE",
  "description": "Kamar menghadap taman"
}
```

- `roomNumber` wajib, maksimal 20 karakter, hanya huruf/angka/tanda hubung,
  dan otomatis diubah ke huruf besar. Nomor duplikat menghasilkan `409`.
- `roomTypeId` wajib dan harus menunjuk tipe kamar yang ada. Tipe nonaktif tidak
  dapat dipakai untuk kamar baru.
- `floor` bilangan bulat 1-100.
- `status` opsional saat membuat (default `AVAILABLE`).
- `description` opsional, maksimal 2.000 karakter.

`PUT /rooms/:id` memakai field yang sama tanpa `status`; gunakan
`PATCH /rooms/:id/status` untuk mengubah status fisik:

```json
{ "status": "MAINTENANCE" }
```

`DELETE /rooms/:id` mengembalikan `200` bila kamar tidak memiliki riwayat
reservasi. Kamar yang sudah memiliki reservasi tidak boleh dihapus permanen dan
mendapat `409`; gunakan status `MAINTENANCE` untuk menonaktifkannya sementara.

### 9.3 Endpoint tipe kamar

```text
GET    /api/v1/room-types
GET    /api/v1/room-types/:id
POST   /api/v1/room-types
PUT    /api/v1/room-types/:id
PATCH  /api/v1/room-types/:id/status
DELETE /api/v1/room-types/:id
```

Query `GET /room-types`: `q` (nama/deskripsi), `isActive` (`true`/`false`),
`page` (minimal 1, default 1), dan `pageSize` (1-100, default 10). Daftar
menyertakan `meta.page`, `meta.pageSize`, `meta.total`, `meta.totalPages`, dan
`meta.active`.

Body `POST` dan `PUT`:

```json
{
  "name": "Deluxe",
  "description": "Kamar luas dengan balkon",
  "capacity": 2,
  "size": 28,
  "facilities": ["AC", "TV", "WiFi"],
  "price": 450000,
  "image": "https://example.com/deluxe.jpg"
}
```

- `name` unik (tidak membedakan kapitalisasi), 2-80 karakter.
- `capacity` bilangan bulat 1-20.
- `size` bilangan bulat 1-1.000 (meter persegi).
- `facilities` maksimal 30 item; duplikat dan item kosong dibersihkan.
- `price` harus lebih dari 0.
- `image` opsional berupa URL.

`DELETE /room-types/:id` hanya berhasil bila tipe kamar tidak dipakai oleh kamar
mana pun. Tipe kamar yang masih memiliki relasi `Room` ditolak dengan `409`.
Untuk menonaktifkan tanpa menghapus, gunakan:

```json
PATCH /api/v1/room-types/:id/status
{ "isActive": false }
```

Tipe kamar nonaktif tetap dapat dilihat dan tetap dipakai kamar lama, tetapi
tidak dapat dipilih untuk kamar baru. Respons `GET` menyertakan
`_count.rooms` sebagai jumlah kamar yang memakai tipe tersebut.

### 9.4 Status gagal

| Kode | Penyebab |
| --- | --- |
| `401` | Belum login atau token tidak valid. |
| `403` | Resepsionis mencoba operasi tulis. |
| `404` | Kamar atau tipe kamar tidak ditemukan. |
| `409` | Nomor/nama duplikat, kamar masih ditempati, kamar memiliki riwayat reservasi saat dihapus, atau tipe kamar masih dipakai kamar. |
| `422` | Field tidak valid, misalnya harga nol/negatif, kapasitas 0, atau status tidak dikenal. |

Perubahan kamar dan tipe kamar menulis `activity_logs` dalam transaksi yang sama
dengan perubahan datanya. Aksi yang dipakai: `CREATE_ROOM`, `UPDATE_ROOM`,
`UPDATE_ROOM_STATUS`, `DELETE_ROOM`, `CREATE_ROOM_TYPE`, `UPDATE_ROOM_TYPE`,
`ACTIVATE_ROOM_TYPE`, `DEACTIVATE_ROOM_TYPE`, dan `DELETE_ROOM_TYPE`. Bila
perubahan gagal, log ikut dibatalkan sehingga audit tidak mencatat tindakan yang
tidak tersimpan.

## 10. Manajemen tamu

Semua endpoint tamu memerlukan autentikasi dan dapat diakses `ADMIN` maupun
`RECEPTIONIST`. Router dipasang pada dua path yang setara:

```text
GET    /api/guests        /api/v1/guests
GET    /api/guests/:id    /api/v1/guests/:id
POST   /api/guests        /api/v1/guests
PUT    /api/guests/:id    /api/v1/guests/:id
DELETE /api/guests/:id    /api/v1/guests/:id
```

Query `GET /guests`:

| Parameter | Keterangan |
| --- | --- |
| `q` | Cari nama, email, nomor telepon, atau nomor identitas (tidak membedakan kapitalisasi). Pencarian telepon juga menerima format berspasi/tanda hubung. |
| `page` | Halaman, minimal 1, default 1. |
| `pageSize` | Jumlah per halaman, 1-100, default 10. |

Respons daftar dan detail menyertakan `_count.reservations`, yaitu jumlah riwayat
reservasi tamu. Daftar diurutkan berdasarkan nama, lalu waktu pembuatan. `meta`
berisi `page`, `pageSize`, `total`, dan `totalPages`.

Body `POST` dan `PUT`:

```json
{
  "fullName": "Budi Santoso",
  "email": "budi@example.com",
  "phone": "081234567890",
  "identityNumber": "3171234567890001",
  "address": "Jl. Contoh No. 1"
}
```

- `fullName` wajib, 2-120 karakter.
- `email` opsional, harus berformat email yang valid, dan disimpan dalam huruf
  kecil. Email tidak unik.
- `phone` wajib, 8-15 digit dan boleh diawali `+`. Spasi, titik, tanda hubung,
  dan tanda kurung dibersihkan sebelum disimpan. Nomor telepon tidak unik.
- `identityNumber` opsional, 3-50 karakter, dan unik tanpa membedakan
  kapitalisasi. Duplikat menghasilkan `409`.
- `address` opsional, maksimal 2.000 karakter.
- String kosong pada field opsional disimpan sebagai `null`.

`DELETE /guests/:id` mengembalikan `200` bila tamu belum memiliki reservasi.
Tamu yang memiliki riwayat reservasi tidak dapat dihapus permanen dan mendapat
`409`.

Status gagal:

| Kode | Penyebab |
| --- | --- |
| `401` | Belum login atau token tidak valid. |
| `404` | Tamu tidak ditemukan. |
| `409` | Nomor identitas duplikat atau tamu masih memiliki riwayat reservasi. |
| `422` | Field tidak valid, misalnya email/telepon salah atau nama terlalu pendek. |

Perubahan tamu menulis `activity_logs` dalam transaksi yang sama dengan
perubahan datanya. Aksi yang dipakai: `CREATE_GUEST`, `UPDATE_GUEST`, dan
`DELETE_GUEST` dengan entity `guest`.

## 11. Check-in dan check-out

Semua endpoint operasional memerlukan autentikasi dan dapat diakses `ADMIN`
maupun `RECEPTIONIST`. Router tersedia pada `/api/check-in`, `/api/check-out`,
`/api/v1/check-in`, dan `/api/v1/check-out`.

```text
GET    /api/check-in
GET    /api/check-in/:id
POST   /api/check-in/:id
POST   /api/check-in                  (body: reservationId)

GET    /api/check-out
GET    /api/check-out/:id/summary
POST   /api/check-out/:id/charges
POST   /api/check-out/:id
POST   /api/check-out                 (body: reservationId)
```

### 11.1 Aturan check-in

- Hanya reservasi `CONFIRMED` yang dapat check-in.
- Kamar harus berstatus `AVAILABLE`; `OCCUPIED`, `CLEANING`, dan
  `MAINTENANCE` ditolak.
- Tanggal operasional memakai zona waktu `Asia/Jakarta`. Check-in sebelum
  tanggal reservasi memerlukan `overrideEarlyCheckIn: true` dan hanya boleh
  disetujui `ADMIN`.
- Reservasi yang sudah melewati tanggal check-out ditolak.
- Satu reservasi tidak dapat check-in dua kali. Proses memakai transaksi
  `Serializable` dan guard status sehingga dua request bersamaan hanya
  menghasilkan satu check-in.
- Saat berhasil, status reservasi menjadi `CHECKED_IN`, kamar menjadi
  `OCCUPIED`, `check_in_at` dan `check_in_by` diisi, dan activity log
  `CHECK_IN` serta `UPDATE_ROOM_STATUS` dicatat.

Detail sebelum check-in mengembalikan `reservation`, `eligibility`
(`canCheckIn`, daftar `blockers`, `isEarlyCheckIn`, `hotelDate`), dan `summary`
tagihan.

Body check-in:

```json
{
  "overrideEarlyCheckIn": false,
  "notes": "Tamu tiba pukul 14.00"
}
```

### 11.2 Aturan check-out dan tagihan

- Hanya reservasi `CHECKED_IN` yang dapat check-out.
- Satu reservasi tidak dapat check-out dua kali.
- `GET /api/check-out/:id/summary` mengembalikan `summary` berisi
  `roomTotal`, `additionalChargesTotal`, `unbilledAdditionalChargesTotal`,
  `totalAmount`, `paidAmount`, `remainingAmount`, `isSettled`, dan
  `canCheckOut`.
- Biaya tambahan dapat dicatat sebelum pelunasan melalui
  `POST /api/check-out/:id/charges`. Endpoint ini memperbarui
  `additional_charges_total`, `total_amount`, `remaining_amount`, dan invoice
  yang sudah terbit, sehingga nominalnya dapat dibayar melalui modul payment.
- Check-out diblokir dengan `400` dan `errors.code = "UNPAID_BALANCE"` bila
  masih ada sisa tagihan. `errors.billing` memuat rincian nominal.
- `ADMIN` dapat mengirim `overrideUnpaid: true` untuk check-out dengan sisa
  tagihan; `RECEPTIONIST` mendapat `403`.
- Saat berhasil, status reservasi menjadi `CHECKED_OUT`, `check_out_at` dan
  `check_out_by` diisi, kamar menjadi `CLEANING` (default) atau `AVAILABLE`
  sesuai `roomStatusAfter`, invoice disinkronkan, dan activity log `CHECK_OUT`
  serta `UPDATE_ROOM_STATUS` dicatat.
- Perubahan status manual melalui `PATCH /api/reservations/:id/status` tidak
  boleh menuju `CHECKED_IN` atau `CHECKED_OUT`; gunakan endpoint operasional di
  atas agar kamar, petugas, waktu, dan validasi tagihan ikut diproses.

Body check-out:

```json
{
  "additionalCharges": [
    { "description": "Laundry", "quantity": 1, "unitPrice": 75000 }
  ],
  "roomStatusAfter": "CLEANING",
  "overrideUnpaid": false,
  "notes": "Tamu meninggalkan kamar pukul 11.30"
}
```

Body biaya tambahan:

```json
{
  "additionalCharges": [
    { "description": "Minibar", "quantity": 2, "unitPrice": 25000 }
  ],
  "notes": "Ditemukan saat pemeriksaan kamar"
}
```

Status gagal utama:

| Kode | `errors.code` | Penyebab |
| --- | --- | --- |
| `400` | `NOT_CONFIRMED` | Check-in reservasi `PENDING`. |
| `400` | `EARLY_CHECK_IN_REQUIRES_APPROVAL` | Check-in sebelum tanggal reservasi tanpa override. |
| `400` | `STAY_ENDED` | Tanggal check-out reservasi sudah tercapai/lewat. |
| `400` | `NOT_CHECKED_IN` | Check-out sebelum check-in atau biaya tambahan pada reservasi non-in-house. |
| `400` | `UNPAID_BALANCE` | Check-out dengan sisa tagihan tanpa override. |
| `403` | — | Resepsionis mencoba early check-in atau override tagihan. |
| `409` | `ALREADY_CHECKED_IN` | Check-in ganda. |
| `409` | `ALREADY_CHECKED_OUT` | Check-out ganda atau check-in ulang. |
| `409` | `ROOM_OCCUPIED` | Kamar masih ditempati reservasi lain. |

## 12. Dashboard & Analytics

Endpoint dashboard tersedia pada `/api/dashboard` (dan `/api/v1/dashboard`).

```text
GET /api/dashboard?days=14
```

- Parameter `days`: `7`, `14`, atau `30` (default `14`).
- Memerlukan autentikasi. Dapat diakses oleh `ADMIN` dan `RECEPTIONIST`.
- **Role Masking:** Resepsionis menerima metrik operasional kamar, reservasi, dan daftar booking terkini. Nilai nominal `revenue`, `revenueTrend`, dan `recentActivities` hanya disertakan jika aktor adalah `ADMIN`.

## 13. Audit Log Sistem

```text
GET /api/activity-logs?page=1&pageSize=20&q=...&action=...&entity=...
```

- Khusus role `ADMIN`. Akses oleh Resepsionis menghasilkan `403 Forbidden`.
- Mendukung filter pencarian teks, jenis aksi, entitas target, dan paginasi.

## 14. Laporan & Ekspor Data (CSV)

Endpoint laporan terintegrasi pada `/api/reports/*` (dan `/api/v1/reports/*`):

```text
GET /api/reports/dashboard               (Admin & Resepsionis)
GET /api/reports/revenue                 (Khusus ADMIN)
GET /api/reports/revenue/export          (Khusus ADMIN, download CSV)
GET /api/reports/reservations            (Admin & Resepsionis)
GET /api/reports/reservations/export     (Admin & Resepsionis, download CSV)
GET /api/reports/occupancy               (Admin & Resepsionis)
GET /api/reports/occupancy/export        (Admin & Resepsionis, download CSV)
GET /api/reports/payments                (Khusus ADMIN)
GET /api/reports/payments/export         (Khusus ADMIN, download CSV)
GET /api/reports/rooms                   (Admin & Resepsionis)
GET /api/reports/rooms/export            (Admin & Resepsionis, download CSV)
```

- Mendukung filter tanggal `startDate` dan `endDate` (format `YYYY-MM-DD`, validasi `startDate <= endDate`).
- Mendukung filter tipe kamar `roomTypeId`.
- File CSV yang diekspor menggunakan encoding **UTF-8 Byte Order Mark (`\uFEFF`)** sehingga dapat dibuka langsung dengan Microsoft Excel tanpa kendala karakter khusus.

## 15. Error handling

Semua error melewati satu error handler. Gunakan `ApiError` untuk error yang
diharapkan:

```ts
throw ApiError.notFound("Kamar tidak ditemukan");
throw ApiError.conflict("Kamar sudah dipesan pada tanggal tersebut");
```

`ZodError` otomatis dipetakan menjadi respons `422`. Error tak terduga menjadi
`500` dengan pesan generik pada mode produksi agar tidak membocorkan detail internal server.

## 16. CORS dan keamanan dasar

- Origin diatur oleh `CORS_ORIGIN` (bisa beberapa origin, dipisahkan koma).
  Default development mencakup `http://localhost:3000` dan
  `http://127.0.0.1:3000`; origin lain harus ditambahkan secara eksplisit.
- `helmet` aktif secara default untuk header keamanan HTTP.
- Body JSON dibatasi 1 MB untuk mencegah Denial of Service (DoS).
- CORS mengizinkan kredensial agar cookie sesi `HttpOnly` dapat dikirim dari frontend.
- Rate limiting aktif pada endpoint autentikasi (`POST /api/auth/login`) maksimal 30 percobaan per 15 menit per IP (otomatis dilewati pada lingkungan testing).
