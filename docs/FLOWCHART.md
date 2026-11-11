# Flowchart Proses Utama

## Pohon Inn Hotel Management System

Dokumen ini menjelaskan alur login, reservasi, pembayaran, check-in, dan
check-out. Alur reservasi sudah diimplementasikan; alur lain adalah target
pengembangan berikutnya. Semua keputusan penting tetap diperiksa di backend.

Status reservasi mengikuti enum aktual: `PENDING`, `CONFIRMED`, `CHECKED_IN`,
`CHECKED_OUT`, dan `CANCELLED`.

---

## 1. Login dan Hak Akses (target)

```mermaid
flowchart TD
    A([Mulai]) --> B[Input email dan password]
    B --> C[POST endpoint login]
    C --> D{Format dan kredensial valid?}
    D -- Tidak --> E[401 dengan pesan umum]
    E --> B
    D -- Ya --> F{Akun aktif?}
    F -- Tidak --> G[403 akun nonaktif]
    F -- Ya --> H[Terbitkan token berisi id dan role]
    H --> I[Simpan token di client]
    I --> J[Redirect ke dashboard]
    J --> K{Role}
    K -- ADMIN --> L[Dashboard admin]
    K -- RECEPTIONIST --> M[Dashboard resepsionis]
    L --> N[Setiap request memeriksa token]
    M --> N
    N --> O{Role diizinkan?}
    O -- Tidak --> P[403 Forbidden]
    O -- Ya --> Q[Proses endpoint]
```

**Aturan:**

- Pesan login gagal tidak membedakan email tidak ditemukan dan password salah.
- Backend memeriksa `is_active`, bukan hanya keberadaan token.
- Menu yang disembunyikan bukan pengganti otorisasi backend.
- Autentikasi belum diimplementasikan pada tahap ini.

---

## 2. Reservasi (sudah diimplementasikan)

```mermaid
flowchart TD
    A([Mulai]) --> B[Pilih tamu, kamar, dan tanggal]
    B --> C[POST /api/v1/reservations]
    C --> D[Validasi Zod: format, tanggal, nominal]
    D --> E{Input valid?}
    E -- Tidak --> F[422 Unprocessable Entity] --> B
    E -- Ya --> G[Mulai transaksi Serializable]
    G --> H[Tamu, pengguna aktif, kamar, dan tipe kamar ada?]
    H -- Tidak --> I[Rollback: 404 atau 400] --> B
    H -- Ya --> J[Jumlah tamu <= kapasitas?]
    J -- Tidak --> K[Rollback: 400] --> B
    J -- Ya --> L[Pre-check overlap reservasi selain CANCELLED]
    L --> M{Kamar tersedia?}
    M -- Tidak --> N[Rollback: 409 Conflict] --> B
    M -- Ya --> O[Simpan reservations: snapshot harga, malam, total, status PENDING]
    O --> P[Exclusion constraint memvalidasi rentang tanggal]
    P --> Q{Constraint lolos?}
    Q -- Tidak --> R[Rollback: 409 Conflict] --> B
    Q -- Ya --> S[Catat activity log CREATE_RESERVATION]
    S --> T[Commit]
    T --> U[Tampilkan detail reservasi]
    U --> V([Selesai])
```

**Aturan:**

- Overlap dihitung dengan `check_in_date < existing_check_out_date` dan
  `check_out_date > existing_check_in_date`.
- Tanggal check-out eksklusif, sehingga tanggal bersambung diperbolehkan.
- Satu reservasi hanya untuk satu kamar. Beberapa kamar berarti beberapa
  reservasi.
- Reservasi `CANCELLED` tidak memblokir kamar.
- Pemeriksaan dan penyimpanan berada dalam satu transaksi.
- Exclusion constraint `reservations_no_active_room_overlap` menjadi lapisan
  pengaman terakhir untuk dua request bersamaan.
- Harga kamar disimpan sebagai snapshot di `reservations.room_price`.

**Pembatalan (target):**

```mermaid
flowchart TD
    A([Mulai]) --> B[Pilih reservasi]
    B --> C{Status PENDING atau CONFIRMED?}
    C -- Tidak --> D[Tolak pembatalan]
    C -- Ya --> E[Set status CANCELLED dan catat alasan]
    E --> F[Exclusion constraint otomatis membebaskan kamar]
    F --> G[Catat activity log]
    G --> H([Selesai])
```

---

## 3. Pembayaran (target)

```mermaid
flowchart TD
    A([Mulai]) --> B[Buka detail reservasi]
    B --> C[Hitung total, dibayar, dan sisa]
    C --> D[Jenis pembayaran]
    D -- DEPOSIT --> E[Input nominal, metode, dan catatan]
    D -- SETTLEMENT --> E
    E --> F[Validasi backend]
    F --> G{Nominal > 0 dan <= sisa tagihan?}
    G -- Tidak --> H[400 nominal tidak valid] --> E
    G -- Ya --> I[Simpan payments]
    I --> J{payment_status SUCCESS?}
    J -- Ya --> K[Trigger sync_reservation_payment_totals]
    K --> L[Perbarui paid_amount dan remaining_amount]
    J -- Tidak --> M[PENDING atau FAILED tidak menambah paid_amount]
    L --> N[Tampilkan bukti pembayaran]
    M --> N
    N --> O([Selesai])
```

**Aturan:**

- Hanya pembayaran `SUCCESS` yang dihitung ke `paid_amount`.
- Deposit dan pelunasan tidak boleh melebihi total tagihan.
- Pembayaran pada reservasi `CANCELLED` ditolak trigger database.
- `payment_method` bernilai `CASH`, `TRANSFER`, atau `QRIS`.
- `payment_type` bernilai `DEPOSIT` atau `SETTLEMENT`.
- `payment_status` bernilai `SUCCESS`, `PENDING`, atau `FAILED`.

---

## 4. Check-in (target)

```mermaid
flowchart TD
    A([Mulai]) --> B[Cari reservasi]
    B --> C{Status CONFIRMED?}
    C -- Tidak --> D[Tolak check-in]
    C -- Ya --> E{Tanggal check-in valid?}
    E -- Tidak --> F[Tolak atau minta override admin]
    E -- Ya --> G{Kamar masih tersedia?}
    G -- Tidak --> H[409 pilih kamar lain]
    G -- Ya --> I{Identitas dan syarat deposit terpenuhi?}
    I -- Tidak --> J[Tolak check-in]
    I -- Ya --> K[Mulai transaksi]
    K --> L[Set status CHECKED_IN]
    L --> M[Set kamar OCCUPIED]
    M --> N[Catat activity log]
    N --> O[Commit]
    O --> P([Selesai])
```

**Aturan:**

- Check-in hanya untuk reservasi `CONFIRMED`.
- Kamar harus masih tersedia dan belum dipakai reservasi lain.
- Identitas tamu diverifikasi sebelum status berubah.
- Satu reservasi tidak boleh check-in dua kali.

---

## 5. Check-out (target)

```mermaid
flowchart TD
    A([Mulai]) --> B[Cari reservasi in-house]
    B --> C{Status CHECKED_IN?}
    C -- Tidak --> D[Tolak check-out]
    C -- Ya --> E[Masukkan biaya tambahan yang belum tercatat]
    E --> F[Hitung total akhir dan sisa]
    F --> G{Sisa tagihan 0?}
    G -- Ya --> H[Terbitkan invoice final]
    G -- Tidak --> I{Override admin?}
    I -- Tidak --> J[Tolak check-out dan minta pelunasan]
    I -- Ya --> K[Catat alasan override]
    K --> H
    H --> L[Set status CHECKED_OUT]
    L --> M[Set kamar CLEANING]
    M --> N[Catat activity log]
    N --> O([Selesai])
```

**Aturan:**

- Check-out hanya untuk reservasi `CHECKED_IN`.
- Sisa tagihan harus 0, kecuali admin memberi override dengan alasan.
- Invoice final disimpan sebagai snapshot nominal.
- Kamar berubah menjadi `CLEANING`, lalu `AVAILABLE` setelah housekeeping.

---

## 6. Transisi Status Reservasi

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED: konfirmasi staf atau deposit
    PENDING --> CANCELLED: dibatalkan
    CONFIRMED --> CHECKED_IN: check-in valid
    CONFIRMED --> CANCELLED: dibatalkan
    CHECKED_IN --> CHECKED_OUT: check-out valid
    CHECKED_OUT --> [*]
    CANCELLED --> [*]
```

**Catatan:**

- Hanya `CANCELLED` yang dikecualikan dari exclusion constraint. Status lain
  memblokir rentang tanggalnya.
- `CHECKED_OUT` biasanya berada pada tanggal yang sudah lewat, sehingga tidak
  menghalangi reservasi baru di masa depan.
- Tidak ada transisi mundur. Koreksi dilakukan melalui pembatalan dan
  pembuatan reservasi baru.
- Setiap perubahan status penting dicatat di `activity_logs`.
