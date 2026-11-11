# Feature modules

Folder ini menampung kode yang terikat pada satu domain bisnis. Setiap fitur
sebaiknya mandiri dan tidak mengimpor internal fitur lain secara langsung.

Pola yang disarankan:

```text
features/
└─ reservations/
   ├─ api/            fungsi request ke REST API
   ├─ components/     komponen khusus reservasi
   ├─ hooks/          state dan data fetching
   ├─ schemas/        validasi form (misalnya Zod)
   ├─ types.ts        tipe domain
   └─ index.ts        public API fitur
```

Aturan singkat:

- Komponen generik dan primitif UI tetap di `src/components`.
- Logika lintas fitur diletakkan di `src/lib`.
- Halaman App Router hanya menjadi komposisi tipis dari fitur.
- Jangan membuat seluruh fitur sekaligus; tambahkan folder saat fitur mulai
  dikerjakan.
