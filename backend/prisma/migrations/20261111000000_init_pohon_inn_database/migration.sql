-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('ADMIN', 'RECEPTIONIST');

-- CreateEnum
CREATE TYPE "room_status" AS ENUM ('AVAILABLE', 'OCCUPIED', 'CLEANING', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "reservation_status" AS ENUM ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('CASH', 'TRANSFER', 'QRIS');

-- CreateEnum
CREATE TYPE "payment_type" AS ENUM ('DEPOSIT', 'SETTLEMENT');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('SUCCESS', 'PENDING', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "user_role" NOT NULL DEFAULT 'RECEPTIONIST',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_types" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "capacity" SMALLINT NOT NULL,
    "size" SMALLINT NOT NULL,
    "facilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "price" DECIMAL(12,2) NOT NULL,
    "image" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "room_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" TEXT NOT NULL,
    "room_number" TEXT NOT NULL,
    "floor" SMALLINT NOT NULL,
    "room_type_id" TEXT NOT NULL,
    "status" "room_status" NOT NULL DEFAULT 'AVAILABLE',
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guests" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT NOT NULL,
    "identity_number" TEXT,
    "address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" TEXT NOT NULL,
    "reservation_code" TEXT NOT NULL,
    "guest_id" TEXT NOT NULL,
    "room_id" TEXT NOT NULL,
    "check_in_date" DATE NOT NULL,
    "check_out_date" DATE NOT NULL,
    "number_of_guests" SMALLINT NOT NULL,
    "number_of_nights" SMALLINT NOT NULL,
    "room_price" DECIMAL(12,2) NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "paid_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "remaining_amount" DECIMAL(12,2) NOT NULL,
    "status" "reservation_status" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "payment_code" TEXT NOT NULL,
    "reservation_id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "payment_method" "payment_method" NOT NULL,
    "payment_type" "payment_type" NOT NULL,
    "payment_status" "payment_status" NOT NULL,
    "payment_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "additional_charges" (
    "id" TEXT NOT NULL,
    "reservation_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" SMALLINT NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "total_price" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "additional_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" TEXT NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "reservation_id" TEXT NOT NULL,
    "invoice_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "additional_charges" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_logs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "description" TEXT,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_is_active_idx" ON "users"("role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "room_types_name_key" ON "room_types"("name");

-- CreateIndex
CREATE INDEX "room_types_is_active_idx" ON "room_types"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "rooms_room_number_key" ON "rooms"("room_number");

-- CreateIndex
CREATE INDEX "rooms_room_type_id_idx" ON "rooms"("room_type_id");

-- CreateIndex
CREATE INDEX "rooms_status_idx" ON "rooms"("status");

-- CreateIndex
CREATE UNIQUE INDEX "guests_identity_number_key" ON "guests"("identity_number");

-- CreateIndex
CREATE INDEX "guests_full_name_idx" ON "guests"("full_name");

-- CreateIndex
CREATE INDEX "guests_phone_idx" ON "guests"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_reservation_code_key" ON "reservations"("reservation_code");

-- CreateIndex
CREATE INDEX "reservations_guest_id_idx" ON "reservations"("guest_id");

-- CreateIndex
CREATE INDEX "reservations_room_id_idx" ON "reservations"("room_id");

-- CreateIndex
CREATE INDEX "reservations_status_check_in_date_check_out_date_idx" ON "reservations"("status", "check_in_date", "check_out_date");

-- CreateIndex
CREATE INDEX "reservations_created_by_idx" ON "reservations"("created_by");

-- CreateIndex
CREATE UNIQUE INDEX "payments_payment_code_key" ON "payments"("payment_code");

-- CreateIndex
CREATE INDEX "payments_reservation_id_payment_status_idx" ON "payments"("reservation_id", "payment_status");

-- CreateIndex
CREATE INDEX "payments_payment_date_idx" ON "payments"("payment_date");

-- CreateIndex
CREATE INDEX "payments_created_by_idx" ON "payments"("created_by");

-- CreateIndex
CREATE INDEX "additional_charges_reservation_id_idx" ON "additional_charges"("reservation_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_reservation_id_key" ON "invoices"("reservation_id");

-- CreateIndex
CREATE INDEX "invoices_invoice_date_idx" ON "invoices"("invoice_date");

-- CreateIndex
CREATE INDEX "activity_logs_user_id_idx" ON "activity_logs"("user_id");

-- CreateIndex
CREATE INDEX "activity_logs_entity_entity_id_idx" ON "activity_logs"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "activity_logs_created_at_idx" ON "activity_logs"("created_at");

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "additional_charges" ADD CONSTRAINT "additional_charges_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- Constraint dan validasi yang tidak dapat dinyatakan di schema Prisma
-- ============================================================

ALTER TABLE "room_types"
  ADD CONSTRAINT "room_types_capacity_positive_check" CHECK ("capacity" > 0),
  ADD CONSTRAINT "room_types_size_positive_check" CHECK ("size" > 0),
  ADD CONSTRAINT "room_types_price_non_negative_check" CHECK ("price" >= 0);

ALTER TABLE "rooms"
  ADD CONSTRAINT "rooms_floor_non_negative_check" CHECK ("floor" >= 0);

ALTER TABLE "reservations"
  ADD CONSTRAINT "reservations_stay_dates_check" CHECK ("check_out_date" > "check_in_date"),
  ADD CONSTRAINT "reservations_guests_positive_check" CHECK ("number_of_guests" > 0),
  ADD CONSTRAINT "reservations_nights_positive_check" CHECK ("number_of_nights" > 0),
  ADD CONSTRAINT "reservations_room_price_non_negative_check" CHECK ("room_price" >= 0),
  ADD CONSTRAINT "reservations_amounts_non_negative_check" CHECK (
    "subtotal" >= 0
    AND "discount" >= 0
    AND "tax" >= 0
    AND "total_amount" >= 0
    AND "paid_amount" >= 0
    AND "remaining_amount" >= 0
  ),
  ADD CONSTRAINT "reservations_subtotal_check" CHECK (
    "subtotal" = "room_price" * "number_of_nights"
  ),
  ADD CONSTRAINT "reservations_total_amount_check" CHECK (
    "total_amount" = "subtotal" - "discount" + "tax"
  ),
  ADD CONSTRAINT "reservations_remaining_amount_check" CHECK (
    "remaining_amount" = "total_amount" - "paid_amount"
  );

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount_positive_check" CHECK ("amount" > 0);

ALTER TABLE "additional_charges"
  ADD CONSTRAINT "additional_charges_values_check" CHECK (
    "quantity" > 0
    AND "unit_price" >= 0
    AND "total_price" >= 0
    AND "total_price" = "quantity" * "unit_price"
  );

ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_amounts_non_negative_check" CHECK (
    "subtotal" >= 0
    AND "discount" >= 0
    AND "tax" >= 0
    AND "additional_charges" >= 0
    AND "total_amount" >= 0
  ),
  ADD CONSTRAINT "invoices_total_amount_check" CHECK (
    "total_amount" = "subtotal" - "discount" + "tax" + "additional_charges"
  );

-- Exclusion constraint: satu kamar tidak boleh dipakai dua reservasi aktif
-- pada rentang tanggal yang bertabrakan. Daterange memakai batas '[)' sehingga
-- tanggal check-out tidak dihitung sebagai malam menginap. Predicate status
-- membuat reservasi CANCELLED tidak memblokir kamar.
CREATE EXTENSION IF NOT EXISTS "btree_gist";

ALTER TABLE "reservations"
  ADD CONSTRAINT "reservations_no_active_room_overlap"
  EXCLUDE USING gist (
    "room_id" WITH =,
    daterange("check_in_date", "check_out_date", '[)') WITH &&
  )
  WHERE ("status" <> 'CANCELLED');

-- Validasi jumlah tamu terhadap kapasitas tipe kamar.
CREATE OR REPLACE FUNCTION enforce_reservation_capacity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  room_capacity smallint;
BEGIN
  SELECT room_type.capacity
    INTO room_capacity
  FROM rooms room
  JOIN room_types room_type ON room_type.id = room.room_type_id
  WHERE room.id = NEW.room_id;

  IF room_capacity IS NULL THEN
    RAISE EXCEPTION 'Kamar untuk reservasi tidak ditemukan.'
      USING ERRCODE = '23503';
  END IF;

  IF NEW.number_of_guests > room_capacity THEN
    RAISE EXCEPTION 'Jumlah tamu % melebihi kapasitas kamar %.',
      NEW.number_of_guests, room_capacity
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER reservations_capacity_check
BEFORE INSERT OR UPDATE OF room_id, number_of_guests
ON reservations
FOR EACH ROW
EXECUTE FUNCTION enforce_reservation_capacity();

-- Validasi pembayaran sukses tidak boleh melebihi total tagihan.
CREATE OR REPLACE FUNCTION enforce_payment_limit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  reservation_status reservation_status;
  reservation_total numeric(12, 2);
  other_successful_payments numeric(12, 2);
BEGIN
  SELECT status, total_amount
    INTO reservation_status, reservation_total
  FROM reservations
  WHERE id = NEW.reservation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservasi untuk pembayaran tidak ditemukan.'
      USING ERRCODE = '23503';
  END IF;

  IF reservation_status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Pembayaran tidak boleh ditambahkan ke reservasi yang dibatalkan.'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.payment_status = 'SUCCESS' THEN
    SELECT COALESCE(SUM(amount), 0)
      INTO other_successful_payments
    FROM payments
    WHERE reservation_id = NEW.reservation_id
      AND payment_status = 'SUCCESS'
      AND id <> COALESCE(NEW.id, '');

    IF other_successful_payments + NEW.amount > reservation_total THEN
      RAISE EXCEPTION 'Pembayaran melebihi sisa tagihan reservasi.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER payments_limit_check
BEFORE INSERT OR UPDATE OF amount, payment_status, reservation_id
ON payments
FOR EACH ROW
EXECUTE FUNCTION enforce_payment_limit();

-- Sinkronisasi paid_amount dan remaining_amount setelah pembayaran berubah.
CREATE OR REPLACE FUNCTION recalculate_reservation_payment_totals(target_reservation_id text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  successful_total numeric(12, 2);
BEGIN
  SELECT COALESCE(SUM(amount), 0)
    INTO successful_total
  FROM payments
  WHERE reservation_id = target_reservation_id
    AND payment_status = 'SUCCESS';

  UPDATE reservations
  SET paid_amount = successful_total,
      remaining_amount = total_amount - successful_total
  WHERE id = target_reservation_id;
END;
$$;

CREATE OR REPLACE FUNCTION sync_reservation_payment_totals()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM recalculate_reservation_payment_totals(OLD.reservation_id);
  ELSIF TG_OP = 'UPDATE' AND OLD.reservation_id IS DISTINCT FROM NEW.reservation_id THEN
    PERFORM recalculate_reservation_payment_totals(OLD.reservation_id);
    PERFORM recalculate_reservation_payment_totals(NEW.reservation_id);
  ELSE
    PERFORM recalculate_reservation_payment_totals(NEW.reservation_id);
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER payments_sync_totals
AFTER INSERT OR UPDATE OR DELETE
ON payments
FOR EACH ROW
EXECUTE FUNCTION sync_reservation_payment_totals();
