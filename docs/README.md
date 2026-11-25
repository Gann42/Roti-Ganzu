# Dokumentasi Pohon Inn

Dokumentasi proyek dibagi menjadi dua kelompok: **panduan teknis fondasi** dan
**dokumen produk/domain** yang menjadi acuan fitur berikutnya.

## Panduan teknis

| Dokumen | Isi |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Batas frontend/backend, alur request, konvensi folder, dan alasan arsitektur. |
| [GETTING-STARTED.md](GETTING-STARTED.md) | Prasyarat, instalasi, konfigurasi environment, migration, dan troubleshooting. |
| [API-CONVENTIONS.md](API-CONVENTIONS.md) | Versioning, response envelope, error, validasi, dan konvensi endpoint. |
| [DATABASE.md](DATABASE.md) | Alur kerja Prisma, konvensi skema PostgreSQL, dan migration. |

## Dokumen produk dan domain

| Dokumen | Isi |
| --- | --- |
| [PRD.md](PRD.md) | Product Requirements Document dan ruang lingkup fitur. |
| [ERD.md](ERD.md) | Entity Relationship Diagram 9 model database aktual. |
| [FLOWCHART.md](FLOWCHART.md) | Alur reservasi, pembayaran, dan operasional. |
| [ROADMAP.md](ROADMAP.md) | Rencana pengembangan bertahap. |

## Status saat ini

Repositori berada pada tahap **fondasi + database + autentikasi/RBAC + master
data kamar**:

- Frontend Next.js, Tailwind CSS, shadcn/ui, landing page status, halaman login,
  dan status sesi di header.
- Backend Express modular dengan health check, autentikasi JWT, cookie HttpOnly,
  dan RBAC `ADMIN`/`RECEPTIONIST`.
- Prisma + PostgreSQL Neon dengan 9 model, migration
  `20261111000000_init_pohon_inn_database`, dan seed data contoh yang
  idempoten.
- Endpoint master data kamar dan tipe kamar dengan pencarian, filter, pagination,
  validasi nomor unik, dan pembatasan tulis hanya untuk `ADMIN`.
- Audit log untuk pembuatan reservasi serta perubahan kamar dan tipe kamar.
- Endpoint `POST /api/v1/reservations` untuk satu kamar per reservasi dengan
  transaksi `Serializable` dan exclusion constraint PostgreSQL untuk mencegah
  double booking; endpoint ini memerlukan login.
- Smoke test auth/RBAC, smoke test kamar/tipe kamar, dan dokumentasi arsitektur,
  database, API, serta alur kerja.

Belum ada CRUD pengguna dan tamu, endpoint pembayaran/invoice, check-in/out,
laporan, dashboard operasional lengkap, atau rate limiting login. Fitur-fitur
tersebut sengaja tidak dibuat sekaligus.
