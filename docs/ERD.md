# Entity Relationship Diagram (ERD)

## Pohon Inn Hotel Management System

Dokumen ini menggambarkan model database **aktual** yang diimplementasikan di
`backend/prisma/schema.prisma` dan migration
`20261111000000_init_pohon_inn_database`. Tipe pada diagram adalah tipe
PostgreSQL yang dipakai; sumber kebenaran tetap schema Prisma.

Satu reservasi memesan **satu kamar**. Jika tamu membutuhkan beberapa kamar,
buat reservasi terpisah untuk setiap kamar.

## 1. Diagram

```mermaid
erDiagram
    USERS {
        TEXT id PK
        TEXT name
        TEXT email UK
        TEXT password
        user_role role
        BOOLEAN is_active
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    ROOM_TYPES {
        TEXT id PK
        TEXT name UK
        TEXT description
        SMALLINT capacity
        SMALLINT size
        TEXT_ARRAY facilities
        DECIMAL price
        TEXT image
        BOOLEAN is_active
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    ROOMS {
        TEXT id PK
        TEXT room_number UK
        SMALLINT floor
        TEXT room_type_id FK
        room_status status
        TEXT description
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    GUESTS {
        TEXT id PK
        TEXT full_name
        TEXT email
        TEXT phone
        TEXT identity_number UK
        TEXT address
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    RESERVATIONS {
        TEXT id PK
        TEXT reservation_code UK
        TEXT guest_id FK
        TEXT room_id FK
        DATE check_in_date
        DATE check_out_date
        SMALLINT number_of_guests
        SMALLINT number_of_nights
        DECIMAL room_price
        DECIMAL subtotal
        DECIMAL discount
        DECIMAL tax
        DECIMAL total_amount
        DECIMAL paid_amount
        DECIMAL remaining_amount
        reservation_status status
        TEXT notes
        TEXT created_by FK
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    PAYMENTS {
        TEXT id PK
        TEXT payment_code UK
        TEXT reservation_id FK
        DECIMAL amount
        payment_method payment_method
        payment_type payment_type
        payment_status payment_status
        TIMESTAMP payment_date
        TEXT notes
        TEXT created_by FK
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    ADDITIONAL_CHARGES {
        TEXT id PK
        TEXT reservation_id FK
        TEXT description
        SMALLINT quantity
        DECIMAL unit_price
        DECIMAL total_price
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    INVOICES {
        TEXT id PK
        TEXT invoice_number UK
        TEXT reservation_id FK
        DATE invoice_date
        DECIMAL subtotal
        DECIMAL discount
        DECIMAL tax
        DECIMAL additional_charges
        DECIMAL total_amount
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    ACTIVITY_LOGS {
        TEXT id PK
        TEXT user_id FK
        TEXT action
        TEXT description
        TEXT entity
        TEXT entity_id
        TIMESTAMP created_at
    }

    USERS ||--o{ RESERVATIONS : "membuat"
    USERS ||--o{ PAYMENTS : "memproses"
    USERS ||--o{ ACTIVITY_LOGS : "memiliki"

    ROOM_TYPES ||--o{ ROOMS : "memiliki"

    GUESTS ||--o{ RESERVATIONS : "memesan"
    ROOMS ||--o{ RESERVATIONS : "dipesan"

    RESERVATIONS ||--o{ PAYMENTS : "memiliki"
    RESERVATIONS ||--o{ ADDITIONAL_CHARGES : "memiliki"
    RESERVATIONS ||--|| INVOICES : "ditagihkan"
```

## 2. Fungsi tabel

| Tabel | Fungsi |
| --- | --- |
| `users` | Akun staf dengan role `ADMIN` atau `RECEPTIONIST`. |
| `room_types` | Master tipe kamar, kapasitas, ukuran, fasilitas, dan harga contoh. |
| `rooms` | Kamar fisik, lantai, tipe, dan status operasional. |
| `guests` | Identitas dan kontak tamu. |
| `reservations` | Reservasi satu kamar, tanggal menginap, rincian biaya, status, dan pembuat. |
| `payments` | Deposit dan pelunasan untuk satu reservasi. |
| `additional_charges` | Biaya tambahan selama menginap. |
| `invoices` | Invoice final, satu per reservasi. |
| `activity_logs` | Audit tindakan pengguna terhadap entitas. |

## 3. Relasi penting

### User dan reservasi

Satu `User` dapat membuat banyak `Reservation` melalui `reservations.created_by`.
Foreign key memakai `ON DELETE RESTRICT`: pengguna yang sudah memiliki
reservasi tidak dapat dihapus. Nonaktifkan akun dengan `is_active = false`.

### User dan pembayaran

Satu `User` dapat memproses banyak `Payment` melalui `payments.created_by`.
Relasi ini terpisah dari pembuat reservasi karena petugas yang menerima
pembayaran bisa berbeda.

### RoomType dan Room

Satu `RoomType` memiliki banyak `Room`. Setiap `Room` hanya memiliki satu tipe.
Harga kamar diambil dari `room_types.price` saat reservasi dibuat, lalu disimpan
sebagai snapshot di `reservations.room_price`.

### Guest dan Reservation

Satu `Guest` dapat memiliki banyak `Reservation`. Setiap reservasi hanya
memiliki satu tamu utama. Tamu tambahan tidak memiliki tabel tersendiri pada
tahap ini; jumlahnya dicatat di `number_of_guests`.

### Room dan Reservation

Satu `Room` dapat memiliki banyak `Reservation` pada tanggal berbeda. Pada
tanggal yang sama, dua reservasi aktif tidak boleh bertabrakan. Relasi ini
dijaga oleh backend, transaksi `Serializable`, dan exclusion constraint
PostgreSQL.

### Reservation, Payment, dan AdditionalCharge

Satu `Reservation` memiliki banyak `Payment` dan banyak `AdditionalCharge`.
Pembayaran `SUCCESS` otomatis memperbarui `paid_amount` dan `remaining_amount`
melalui trigger `payments_sync_totals`.

### Reservation dan Invoice

Setiap `Reservation` memiliki paling banyak satu `Invoice`
(`invoices.reservation_id` unik). Invoice menyimpan snapshot nominal agar cetak
ulang tidak berubah ketika data master berubah.

### ActivityLog

`ActivityLog` mencatat `action`, `entity`, dan `entity_id` secara generik.
Setiap log dimiliki satu `User`. Log tidak dihapus otomatis ketika entitas
terkait berubah, sehingga jejak audit tetap tersedia.

## 4. Constraint dan integritas

### Unique

- `users.email`
- `room_types.name`
- `rooms.room_number`
- `guests.identity_number` (bila diisi)
- `reservations.reservation_code`
- `payments.payment_code`
- `invoices.invoice_number`
- `invoices.reservation_id`

### Check dan trigger

- Check-out harus setelah check-in.
- Jumlah tamu dan jumlah malam harus lebih dari 0.
- Harga dan seluruh nominal tidak boleh negatif.
- `subtotal = room_price × number_of_nights`.
- `total_amount = subtotal − discount + tax + additional_charges_total`.
- `remaining_amount = total_amount − paid_amount`.
- Jumlah tamu tidak boleh melebihi kapasitas tipe kamar.
- Pembayaran `SUCCESS` tidak boleh melebihi total tagihan.
- Pembayaran tidak boleh ditambahkan ke reservasi `CANCELLED`.
- `total_price = quantity × unit_price` pada biaya tambahan.

### Anti-double-booking

```sql
EXCLUDE USING gist (
  room_id WITH =,
  daterange(check_in_date, check_out_date, '[)') WITH &&
)
WHERE (status <> 'CANCELLED')
```

- Tanggal check-out eksklusif, sehingga tanggal bersambung diperbolehkan.
- Reservasi `CANCELLED` tidak memblokir kamar.
- Constraint bekerja di level database, sehingga dua request bersamaan tetap
  aman.

## 5. Index

| Tabel | Index |
| --- | --- |
| `users` | `(role, is_active)`. |
| `room_types` | `is_active`. |
| `rooms` | `room_type_id`, `status`. |
| `guests` | `full_name`, `phone`. |
| `reservations` | `guest_id`, `room_id`, `(status, check_in_date, check_out_date)`, `created_by`. |
| `payments` | `(reservation_id, payment_status)`, `payment_date`, `created_by`. |
| `additional_charges` | `reservation_id`. |
| `invoices` | `invoice_date`. |
| `activity_logs` | `user_id`, `(entity, entity_id)`, `created_at`. |

## 6. Catatan implementasi

- Skema fisik dibuat melalui migration Prisma di `backend/prisma/migrations`.
- Nama tabel dan kolom aktual mengikuti konvensi `snake_case`.
- Uang memakai `DECIMAL(12,2)`, bukan `Float`.
- Tanggal menginap memakai `DATE`, bukan timestamp.
- Foreign key memakai `ON DELETE RESTRICT` dan `ON UPDATE CASCADE`.
- Extension `btree_gist` diperlukan oleh exclusion constraint.
- Detail alur migration, seed, dan koneksi Neon ada di [DATABASE.md](DATABASE.md).
