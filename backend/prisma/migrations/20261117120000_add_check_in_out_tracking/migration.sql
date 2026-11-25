-- Tahap 9: pencatatan operasional check-in/check-out dan total biaya tambahan.
--
-- `check_in_at`, `check_in_by`, `check_out_at`, dan `check_out_by` menyimpan
-- waktu serta petugas yang memproses. `additional_charges_total` menjaga agar
-- total tagihan reservasi tetap dapat memasukkan biaya tambahan tanpa
-- melanggar CHECK constraint total_amount yang sudah ada.

ALTER TABLE "reservations"
  ADD COLUMN "additional_charges_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "check_in_at" TIMESTAMP(3),
  ADD COLUMN "check_in_by" TEXT,
  ADD COLUMN "check_out_at" TIMESTAMP(3),
  ADD COLUMN "check_out_by" TEXT;

ALTER TABLE "reservations"
  ADD CONSTRAINT "reservations_additional_charges_total_non_negative_check"
  CHECK ("additional_charges_total" >= 0);

-- Total tagihan reservasi = biaya kamar setelah diskon dan pajak + biaya tambahan.
ALTER TABLE "reservations"
  DROP CONSTRAINT "reservations_total_amount_check";

ALTER TABLE "reservations"
  ADD CONSTRAINT "reservations_total_amount_check"
  CHECK (
    "total_amount" = "subtotal" - "discount" + "tax" + "additional_charges_total"
  );

ALTER TABLE "reservations"
  ADD CONSTRAINT "reservations_check_in_by_fkey"
    FOREIGN KEY ("check_in_by") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "reservations_check_out_by_fkey"
    FOREIGN KEY ("check_out_by") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "reservations_check_in_by_idx" ON "reservations"("check_in_by");
CREATE INDEX "reservations_check_out_by_idx" ON "reservations"("check_out_by");
CREATE INDEX "reservations_check_in_at_idx" ON "reservations"("check_in_at");
CREATE INDEX "reservations_check_out_at_idx" ON "reservations"("check_out_at");
