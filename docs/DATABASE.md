# Database dan Prisma

## 1. Stack

- **PostgreSQL** sebagai satu-satunya database, di-hosting di **Neon**.
- **Prisma ORM 7** dengan generator `prisma-client`.
- Driver adapter `@prisma/adapter-pg` dan pool koneksi `pg`.
- Generated client berada di `backend/src/generated/prisma` dan tidak
  di-commit.
- Seluruh akun, harga, nomor kamar, dan tamu pada seed adalah **data contoh**,
  bukan data resmi Pohon Inn.

Tidak ada database kedua (MySQL, MongoDB, atau lainnya). Frontend tidak
mengakses database secara langsung.

## 2. File penting

| File | Fungsi |
| --- | --- |
| `backend/prisma/schema.prisma` | Sumber kebenaran model, enum, relasi, dan index. |
| `backend/prisma/migrations/20261111000000_init_pohon_inn_database/migration.sql` | Migration awal seluruh tabel, constraint, trigger, dan exclusion constraint. |
| `backend/prisma/migrations/20261113080000_harden_room_type_constraints/migration.sql` | Indeks nama tipe kamar tanpa membedakan kapitalisasi dan constraint harga positif. |
| `backend/prisma/migrations/20261117120000_add_check_in_out_tracking/migration.sql` | Waktu/petugas check-in & check-out, total biaya tambahan, dan penyesuaian constraint total tagihan. |
| `backend/prisma/migrations/migration_lock.toml` | Pengunci provider migration (PostgreSQL). |
| `backend/prisma/seed.ts` | Seed akun demo, tipe kamar, kamar, dan tamu contoh. |
| `backend/prisma.config.ts` | Lokasi schema, folder migration, URL CLI, dan perintah seed. |
| `backend/.env` | Kredensial Neon dan password seed (tidak di-commit). |
| `backend/.env.example` | Contoh konfigurasi dengan placeholder, tanpa kredensial asli. |
| `backend/src/config/env.ts` | Memuat `backend/.env` dan memvalidasi environment dengan Zod. |
| `backend/src/lib/prisma.ts` | Singleton Prisma Client dengan adapter PostgreSQL. |

`.env` dan seluruh varian `.env.*` sudah diabaikan oleh `.gitignore`, kecuali
`.env.example`.

## 3. Model database

Ada tepat **9 model** dan **6 enum**.

| Model | Tabel | Fungsi | Relasi utama |
| --- | --- | --- | --- |
| `User` | `users` | Akun Admin dan Resepsionis. | 1–N `Reservation`, `Payment`, `ActivityLog`. |
| `RoomType` | `room_types` | Tipe kamar: kapasitas, ukuran, fasilitas, harga. | 1–N `Room`. |
| `Room` | `rooms` | Kamar fisik dan status operasional. | N–1 `RoomType`; 1–N `Reservation`. |
| `Guest` | `guests` | Identitas dan kontak tamu. | 1–N `Reservation`. |
| `Reservation` | `reservations` | Reservasi satu kamar, tanggal menginap, nominal, status, dan pembuat. | N–1 `Guest`, `Room`, `User`; 1–N `Payment`, `AdditionalCharge`; 1–1 `Invoice`. |
| `Payment` | `payments` | Deposit dan pelunasan reservasi. | N–1 `Reservation`, `User`. |
| `AdditionalCharge` | `additional_charges` | Biaya tambahan selama menginap. | N–1 `Reservation`. |
| `Invoice` | `invoices` | Invoice final per reservasi. | 1–1 `Reservation`. |
| `ActivityLog` | `activity_logs` | Jejak tindakan pengguna. | N–1 `User`. |

### 3.1 Field setiap model

**User**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key `cuid()`. |
| `name` | `TEXT` | Nama pengguna. |
| `email` | `TEXT` | Unik. |
| `password` | `TEXT` | Hash bcrypt. |
| `role` | `user_role` | `ADMIN` atau `RECEPTIONIST`. |
| `is_active` | `BOOLEAN` | Default `true`. |
| `created_at`, `updated_at` | `TIMESTAMP(3)` | Audit waktu. |

**RoomType**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `name` | `TEXT` | Unik: `Superior`, `Deluxe`, `Executive` pada seed. |
| `description` | `TEXT` | Opsional. |
| `capacity` | `SMALLINT` | Harus lebih dari 0. |
| `size` | `SMALLINT` | Ukuran kamar (m²), harus lebih dari 0. |
| `facilities` | `TEXT[]` | Array fasilitas. |
| `price` | `DECIMAL(12,2)` | Harga contoh per malam, harus lebih dari 0. |
| `image` | `TEXT` | Opsional. |
| `is_active` | `BOOLEAN` | Default `true`. |
| `created_at`, `updated_at` | `TIMESTAMP(3)` | Audit waktu. |

**Room**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `room_number` | `TEXT` | Unik. |
| `floor` | `SMALLINT` | Tidak boleh negatif. |
| `room_type_id` | `TEXT` | Foreign key ke `room_types.id`. |
| `status` | `room_status` | `AVAILABLE`, `OCCUPIED`, `CLEANING`, `MAINTENANCE`. |
| `description` | `TEXT` | Opsional. |
| `created_at`, `updated_at` | `TIMESTAMP(3)` | Audit waktu. |

**Guest**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `full_name` | `TEXT` | Nama lengkap. |
| `email` | `TEXT` | Opsional. |
| `phone` | `TEXT` | Nomor telepon. |
| `identity_number` | `TEXT` | Unik bila diisi. |
| `address` | `TEXT` | Opsional. |
| `created_at`, `updated_at` | `TIMESTAMP(3)` | Audit waktu. |

**Reservation**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `reservation_code` | `TEXT` | Unik, format `RSV-YYYYMMDD-XXXXXX`. |
| `guest_id` | `TEXT` | Foreign key ke `guests.id`. |
| `room_id` | `TEXT` | Foreign key ke `rooms.id`. |
| `check_in_date` | `DATE` | Tanggal check-in. |
| `check_out_date` | `DATE` | Tanggal check-out, eksklusif. |
| `number_of_guests` | `SMALLINT` | Harus lebih dari 0 dan tidak melebihi kapasitas. |
| `number_of_nights` | `SMALLINT` | Selisih hari check-in dan check-out. |
| `room_price` | `DECIMAL(12,2)` | Snapshot harga per malam. |
| `subtotal` | `DECIMAL(12,2)` | `room_price × number_of_nights`. |
| `discount` | `DECIMAL(12,2)` | Default 0. |
| `tax` | `DECIMAL(12,2)` | Default 0. |
| `total_amount` | `DECIMAL(12,2)` | `subtotal − discount + tax + additional_charges_total`. |
| `additional_charges_total` | `DECIMAL(12,2)` | Total biaya tambahan yang sudah masuk ke tagihan reservasi. Default 0. |
| `paid_amount` | `DECIMAL(12,2)` | Disinkronkan trigger dari pembayaran `SUCCESS`. |
| `remaining_amount` | `DECIMAL(12,2)` | `total_amount − paid_amount`. |
| `status` | `reservation_status` | `PENDING`, `CONFIRMED`, `CHECKED_IN`, `CHECKED_OUT`, `CANCELLED`. |
| `check_in_at` | `TIMESTAMP(3)` | Waktu check-in diproses. |
| `check_in_by` | `TEXT` | Foreign key ke `users.id`; petugas yang memproses check-in. |
| `check_out_at` | `TIMESTAMP(3)` | Waktu check-out diproses. |
| `check_out_by` | `TEXT` | Foreign key ke `users.id`; petugas yang memproses check-out. |
| `notes` | `TEXT` | Opsional; juga menampung jejak ringkas check-in/check-out. |
| `created_by` | `TEXT` | Foreign key ke `users.id`. |
| `created_at`, `updated_at` | `TIMESTAMP(3)` | Audit waktu. |

**Payment**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `payment_code` | `TEXT` | Unik. |
| `reservation_id` | `TEXT` | Foreign key ke `reservations.id`. |
| `amount` | `DECIMAL(12,2)` | Harus lebih dari 0. |
| `payment_method` | `payment_method` | `CASH`, `TRANSFER`, `QRIS`. |
| `payment_type` | `payment_type` | `DEPOSIT`, `SETTLEMENT`. |
| `payment_status` | `payment_status` | `SUCCESS`, `PENDING`, `FAILED`. |
| `payment_date` | `TIMESTAMP(3)` | Default waktu sekarang. |
| `notes` | `TEXT` | Opsional. |
| `created_by` | `TEXT` | Foreign key ke `users.id`. |
| `created_at`, `updated_at` | `TIMESTAMP(3)` | Audit waktu. |

**AdditionalCharge**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `reservation_id` | `TEXT` | Foreign key ke `reservations.id`. |
| `description` | `TEXT` | Deskripsi biaya. |
| `quantity` | `SMALLINT` | Harus lebih dari 0. |
| `unit_price` | `DECIMAL(12,2)` | Tidak boleh negatif. |
| `total_price` | `DECIMAL(12,2)` | `quantity × unit_price`. |
| `created_at`, `updated_at` | `TIMESTAMP(3)` | Audit waktu. |

**Invoice**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `invoice_number` | `TEXT` | Unik. |
| `reservation_id` | `TEXT` | Unik; satu invoice per reservasi. |
| `invoice_date` | `DATE` | Default tanggal sekarang. |
| `subtotal` | `DECIMAL(12,2)` | Tidak boleh negatif. |
| `discount` | `DECIMAL(12,2)` | Default 0. |
| `tax` | `DECIMAL(12,2)` | Default 0. |
| `additional_charges` | `DECIMAL(12,2)` | Default 0. |
| `total_amount` | `DECIMAL(12,2)` | `subtotal − discount + tax + additional_charges`. |
| `created_at`, `updated_at` | `TIMESTAMP(3)` | Audit waktu. |

**ActivityLog**

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `TEXT` | Primary key. |
| `user_id` | `TEXT` | Foreign key ke `users.id`. |
| `action` | `TEXT` | Kode aksi, misalnya `CREATE_RESERVATION`. |
| `description` | `TEXT` | Opsional. |
| `entity` | `TEXT` | Nama entitas, misalnya `reservation`. |
| `entity_id` | `TEXT` | Opsional. |
| `created_at` | `TIMESTAMP(3)` | Waktu kejadian. |

### 3.2 Primary key dan foreign key

- Semua primary key memakai `TEXT` dengan `@default(cuid())`.
- Nama kolom database memakai `snake_case` melalui `@map`.
- Semua foreign key memakai `ON DELETE RESTRICT` dan `ON UPDATE CASCADE`.
  Data transaksi tidak terhapus diam-diam ketika master data berubah.
- `User` memiliki relasi bernama `ReservationCreator` dan `PaymentCreator`
  karena keduanya menunjuk ke tabel yang sama.
- `Invoice.reservation_id` diberi `@unique`, sehingga relasinya 1–1.

### 3.3 Unique constraint

| Constraint | Tabel | Tujuan |
| --- | --- | --- |
| `users.email` | `users` | Satu akun per email. |
| `room_types.name` | `room_types` | Nama tipe kamar unik. |
| `room_types_name_lower_key` | `room_types` | Nama tipe kamar unik tanpa membedakan kapitalisasi (`LOWER(name)`). |
| `rooms.room_number` | `rooms` | Nomor kamar unik. |
| `guests.identity_number` | `guests` | Nomor identitas unik bila diisi. |
| `reservations.reservation_code` | `reservations` | Kode reservasi unik. |
| `payments.payment_code` | `payments` | Kode pembayaran unik. |
| `invoices.invoice_number` | `invoices` | Nomor invoice unik. |
| `invoices.reservation_id` | `invoices` | Satu invoice per reservasi. |

### 3.4 CHECK constraint dan trigger

Constraint berikut ditambahkan di migration SQL karena tidak dapat dinyatakan
langsung di schema Prisma.

| Objek | Aturan |
| --- | --- |
| `room_types_capacity_positive_check` | `capacity > 0`. |
| `room_types_size_positive_check` | `size > 0`. |
| `room_types_price_positive_check` | `price > 0`. |
| `rooms_floor_non_negative_check` | `floor >= 0`. |
| `reservations_stay_dates_check` | `check_out_date > check_in_date`. |
| `reservations_guests_positive_check` | `number_of_guests > 0`. |
| `reservations_nights_positive_check` | `number_of_nights > 0`. |
| `reservations_room_price_non_negative_check` | `room_price >= 0`. |
| `reservations_amounts_non_negative_check` | Seluruh nominal reservasi `>= 0`. |
| `reservations_additional_charges_total_non_negative_check` | `additional_charges_total >= 0`. |
| `reservations_subtotal_check` | `subtotal = room_price × number_of_nights`. |
| `reservations_total_amount_check` | `total_amount = subtotal − discount + tax + additional_charges_total`. |
| `reservations_remaining_amount_check` | `remaining_amount = total_amount − paid_amount`. |
| `payments_amount_positive_check` | `amount > 0`. |
| `additional_charges_values_check` | `quantity > 0`, harga tidak negatif, dan `total_price = quantity × unit_price`. |
| `invoices_amounts_non_negative_check` | Seluruh nominal invoice `>= 0`. |
| `invoices_total_amount_check` | `total_amount = subtotal − discount + tax + additional_charges`. |
| `reservations_capacity_check` | Trigger yang menolak jumlah tamu melebihi `room_types.capacity`. |
| `payments_limit_check` | Trigger yang menolak pembayaran `SUCCESS` melebihi total tagihan dan pembayaran pada reservasi `CANCELLED`. |
| `payments_sync_totals` | Trigger yang menyinkronkan `paid_amount` dan `remaining_amount` setelah pembayaran berubah. |

### 3.5 Tipe data penting

- Uang memakai `DECIMAL(12,2)` / `Prisma.Decimal`, bukan `Float`.
- Tanggal menginap memakai `DATE` (`@db.Date`) agar tidak terpengaruh timezone.
- Kapasitas, ukuran, lantai, jumlah tamu, dan jumlah malam memakai `SMALLINT`.
- Fasilitas kamar memakai array teks PostgreSQL (`String[]`).
- Timestamp audit memakai `TIMESTAMP(3)`.

## 4. Enum

| Enum | Nilai |
| --- | --- |
| `UserRole` | `ADMIN`, `RECEPTIONIST` |
| `RoomStatus` | `AVAILABLE`, `OCCUPIED`, `CLEANING`, `MAINTENANCE` |
| `ReservationStatus` | `PENDING`, `CONFIRMED`, `CHECKED_IN`, `CHECKED_OUT`, `CANCELLED` |
| `PaymentMethod` | `CASH`, `TRANSFER`, `QRIS` |
| `PaymentType` | `DEPOSIT`, `SETTLEMENT` |
| `PaymentStatus` | `SUCCESS`, `PENDING`, `FAILED` |

Nilai enum disimpan dalam kode stabil. Label untuk UI diterjemahkan di
frontend, bukan disimpan sebagai teks bebas di database.

## 5. Pencegahan double booking

Satu kamar tidak boleh memiliki dua reservasi aktif pada rentang tanggal yang
bertabrakan. Pengamanannya berlapis:

1. **Validasi backend** di `reservation.service.ts`:
   - memastikan tamu, pengguna aktif, kamar, dan tipe kamar valid;
   - memastikan jumlah tamu tidak melebihi kapasitas;
   - mencari reservasi lain dengan status selain `CANCELLED` yang beririsan.
2. **Transaksi PostgreSQL `Serializable`** dengan `maxWait` 5 detik dan
   `timeout` 15 detik. Konflik serialisasi `P2034` dicoba ulang maksimal tiga
   kali.
3. **Exclusion constraint** `reservations_no_active_room_overlap`:

   ```sql
   EXCLUDE USING gist (
     room_id WITH =,
     daterange(check_in_date, check_out_date, '[)') WITH &&
   )
   WHERE (status <> 'CANCELLED')
   ```

   Batas `'[)'` berarti tanggal check-out **tidak dihitung** sebagai malam
   menginap, sehingga reservasi yang bersambung diperbolehkan. Predicate
   `status <> 'CANCELLED'` membuat reservasi batal tidak memblokir kamar.
   Extension `btree_gist` diperlukan agar `room_id` dapat digabung dengan
   operasi rentang.
4. **Pemetaan error**: pelanggaran exclusion (`23P01`) dikembalikan sebagai
   HTTP `409 Conflict`. Pada Prisma 7 dengan driver adapter, error ini muncul
   sebagai `P2039` dengan detail driver, sehingga service memeriksa kode dan
   pesan aslinya.

Hasil pengujian pada Neon (PostgreSQL 18.6):

| Skenario | Hasil |
| --- | --- |
| Reservasi pertama kamar 101 | `201 Created` |
| Reservasi tumpang tindih pada kamar dan tanggal yang sama | `409 Conflict` |
| Reservasi berikutnya dengan tanggal check-in sama dengan check-out sebelumnya | `201 Created` |
| Reservasi `CANCELLED` pada rentang yang sama | Tidak memblokir kamar |
| Jumlah tamu melebihi kapasitas | `400 Bad Request` |
| Dua request paralel pada kamar dan tanggal yang sama | Tepat satu `201`, satu `409` |
| Check-out sama dengan check-in | `422 Unprocessable Entity` |
| Reservasi melewati batas pembayaran | Ditolak trigger `23514` |
| Pembayaran pada reservasi `CANCELLED` | Ditolak trigger `23514` |

## 6. Menghubungkan PostgreSQL Neon

1. Buat project di dashboard Neon.
2. Buka **Connect** dan salin connection string PostgreSQL. Gunakan koneksi
   **pooled** untuk aplikasi dan **direct** untuk migration bila diminta.
3. Buat `backend/.env` dari contoh:

   ```powershell
   Copy-Item backend/.env.example backend/.env
   ```

   Atau di bash:

   ```bash
   cp backend/.env.example backend/.env
   ```

4. Isi `DATABASE_URL` dengan connection string Neon:

   ```dotenv
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
   ```

   Jangan menampilkan atau meng-commit nilai aslinya. File `backend/.env`
   sudah masuk `.gitignore`.
5. Opsional, atur `DATABASE_POOL_MAX` bila ingin membatasi pool. Default-nya 10.
6. Jalankan migration dan seed:

   ```bash
   npm run db:deploy
   npm run db:seed
   ```

`backend/src/config/env.ts` dan `backend/prisma.config.ts` memuat
`backend/.env` secara eksplisit berdasarkan lokasi file, sehingga perintah
tetap bekerja meskipun dijalankan dari root repositori. Environment dari
hosting tetap diprioritaskan karena `dotenv` tidak menimpa variabel yang sudah
ada.

> Driver `pg` versi saat ini menampilkan peringatan bahwa `sslmode=require`
> diperlakukan seperti `verify-full`. Ini hanya peringatan dan koneksi tetap
> berjalan. Jangan mengubah URL Neon hanya untuk menghilangkan peringatan.

## 7. Migration

Migration yang tersedia:

```text
backend/prisma/migrations/20261111000000_init_pohon_inn_database/
backend/prisma/migrations/20261113080000_harden_room_type_constraints/
backend/prisma/migrations/20261117120000_add_check_in_out_tracking/
```

Status migration dapat diperiksa dari folder `backend`:

```bash
npx prisma migrate status
```

Terapkan seluruh migration yang sudah ada (instalasi, CI, deployment):

```bash
npm run db:deploy
```

Jika mengubah schema pada mode pengembangan:

```bash
cd backend
npx prisma migrate dev --name nama_perubahan
npx prisma generate
```

Catatan:

- Jangan mengedit migration yang sudah diterapkan. Buat migration baru.
- Jangan membuat migration baru untuk instalasi pertama.
- Commit `schema.prisma` dan folder migration, tetapi jangan commit generated
  client atau `.env`.
- Database Neon saat ini sudah memiliki migration
  `20261111000000_init_pohon_inn_database`,
  `20261113080000_harden_room_type_constraints`, dan
  `20261117120000_add_check_in_out_tracking` berstatus **applied**.

## 8. Seed data contoh

```bash
npm run db:seed
```

Perintah ini memanggil `tsx prisma/seed.ts` sesuai `backend/prisma.config.ts`.

Data yang dibuat:

| Jenis | Data contoh |
| --- | --- |
| Admin | `admin@pohoninn.local` |
| Resepsionis | `resepsionis@pohoninn.local` |
| Tipe kamar | `Superior` Rp350.000; `Deluxe` Rp550.000; `Executive` Rp850.000 per malam. |
| Kamar | 101–103 Superior; 201–203 Deluxe; 301–302 Executive. |
| Tamu | `Tamu Contoh Pohon Inn`, KTP `DEMO-KTP-0001`, telepon `081200000001`. |

Password **tidak ditulis di source code**. Seed membaca:

```dotenv
SEED_ADMIN_PASSWORD=...
SEED_RECEPTIONIST_PASSWORD=...
```

Keduanya wajib diisi, minimal 8 karakter. Password di-hash dengan bcrypt cost
12. Seed memakai `upsert` berdasarkan email, nama tipe kamar, nomor kamar, dan
nomor identitas, sehingga aman dijalankan berulang tanpa membuat duplikat.

Hasil verifikasi seed dua kali berturut-turut:

```text
users=2, room_types=3, rooms=8, guests=1,
reservations=0, payments=0, invoices=0, activity_logs=0
```

Jangan memakai akun dan password demo di produksi. Jika `.env.example` pernah
berisi kredensial nyata, ganti/rotate kredensial tersebut di Neon.

## 9. Menggunakan Prisma Client

Gunakan singleton dari `src/lib/prisma.ts`:

```ts
import { prisma } from "../../lib/prisma.js";

export async function listRooms() {
  return prisma.room.findMany();
}
```

Jangan membuat `new PrismaClient()` di controller atau service. Satu instance
per proses mencegah pemborosan connection pool.

Konfigurasi adapter:

```ts
const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  max: env.DATABASE_POOL_MAX,
});
export const prisma = new PrismaClient({ adapter });
```

Jangan memanggil `$disconnect()` pada setiap request. Disconnect hanya saat
shutdown proses.

## 10. Konvensi skema

| Aspek | Konvensi |
| --- | --- |
| Nama model | `PascalCase` (`RoomType`, `Reservation`). |
| Nama tabel | `snake_case` jamak melalui `@@map` (`room_types`). |
| Nama kolom | `snake_case` melalui `@map` (`created_at`). |
| Primary key | `String @id @default(cuid())`. |
| Waktu | `DateTime` dengan `createdAt`/`updatedAt`. |
| Uang | `Decimal` dengan presisi eksplisit, bukan `Float`. |
| Enum | Nilai kode stabil; label UI dipisahkan. |
| Relasi | `onDelete: Restrict`, `onUpdate: Cascade`. |
| Index | Foreign key dan kolom filter sering dipakai diberi index. |

## 11. Backup dan reset

- Buat backup atau branch Neon sebelum demo atau migration berisiko.
- `npm run db:reset` menghapus seluruh data, menerapkan migration ulang, lalu
  menjalankan seed. Perintah ini **destruktif** dan hanya boleh dijalankan pada
  database/branch pengembangan.
- Jangan menjalankan reset pada database yang berisi data nyata.

## 12. Troubleshooting

**`DATABASE_URL: Invalid input: expected string, received undefined`**

Pastikan `backend/.env` ada dan berisi `DATABASE_URL`. Konfigurasi sekarang
memuat file tersebut secara eksplisit dari `backend/.env`, termasuk saat
perintah dijalankan dari root. Periksa juga bahwa file tidak bernama
`.env.txt`.

**`P1001: Can't reach database server`**

Periksa project Neon masih aktif (tidak di-suspend), connection string benar,
dan SSL diaktifkan (`sslmode=require`). Untuk Neon, gunakan host pooled bila
aplikasi membuka banyak koneksi.

**Migration sudah diterapkan tetapi tabel belum ada**

Jalankan `npx prisma migrate status` dari folder `backend`, lalu
`npm run db:deploy`. Pastikan `DATABASE_URL` menunjuk database yang sama.

**Prisma Client tidak mengenali model baru**

Jalankan `npm run db:generate` setelah migration.

**Seed gagal karena password**

Isi `SEED_ADMIN_PASSWORD` dan `SEED_RECEPTIONIST_PASSWORD` di `backend/.env`.
Keduanya wajib ada dan minimal 8 karakter.

**Seed gagal karena data duplikat**

Seed memakai upsert berdasarkan email, nama tipe kamar, nomor kamar, dan nomor
identitas. Periksa nilai unik tersebut bila database sudah berisi data lain.

**Double booking mengembalikan 500**

Pastikan service memetakan `P2039` (driver adapter Prisma 7) dan `P2004`
(engine lama) ke HTTP `409`. Detail ada di `reservation.service.ts`.
