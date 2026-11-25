-- Nama tipe kamar wajib unik tanpa membedakan kapitalisasi.
-- Pemeriksaan di service hanya mencegah duplikat pada alur normal; indeks ini
-- menutup celah dua request bersamaan yang memakai kapitalisasi berbeda.
CREATE UNIQUE INDEX "room_types_name_lower_key"
  ON "room_types" (LOWER("name"));

-- Harga tipe kamar harus positif. Constraint awal hanya menolak nilai negatif,
-- sedangkan aturan bisnis dan validasi API mewajibkan harga lebih dari 0.
ALTER TABLE "room_types"
  DROP CONSTRAINT "room_types_price_non_negative_check";

ALTER TABLE "room_types"
  ADD CONSTRAINT "room_types_price_positive_check" CHECK ("price" > 0);
