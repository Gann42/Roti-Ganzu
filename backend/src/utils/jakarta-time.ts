import { ApiError } from "./api-error.js";

export const ASIA_JAKARTA_TIMEZONE = "Asia/Jakarta";
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;

export type ReportPreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "this_month"
  | "custom";

/**
 * Mengonversi Date ke tanggal YYYY-MM-DD pada zona waktu Asia/Jakarta (WIB / UTC+7).
 */
export function formatJakartaDate(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Format timestamp ramah baca untuk CSV / ekspor dalam zona waktu Asia/Jakarta.
 */
export function formatJakartaDateTime(date: Date): string {
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  const ss = String(shifted.getUTCSeconds()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}:${ss} WIB`;
}

/**
 * Menambahkan/mengurangi hari pada tanggal YYYY-MM-DD (kalender kalender WIB).
 */
export function addDaysJakarta(dateStr: string, deltaDays: number): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, "0");
  const d = String(base.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Mengubah rentang tanggal YYYY-MM-DD Asia/Jakarta menjadi batas UTC inklusif.
 */
export function jakartaDateRangeToUtc(startDate: string, endDate: string): {
  gte: Date;
  lte: Date;
} {
  if (startDate > endDate) {
    throw ApiError.badRequest(
      "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
    );
  }

  const gte = new Date(`${startDate}T00:00:00.000+07:00`);
  const lte = new Date(`${endDate}T23:59:59.999+07:00`);

  if (Number.isNaN(gte.getTime()) || Number.isNaN(lte.getTime())) {
    throw ApiError.badRequest("Format rentang tanggal tidak valid.");
  }

  const diffDays = Math.ceil((lte.getTime() - gte.getTime()) / 86_400_000);
  if (diffDays > 366) {
    throw ApiError.badRequest(
      "Rentang tanggal laporan maksimal 366 hari per permintaan.",
    );
  }

  return { gte, lte };
}

/**
 * Mengembalikan batas awal hari ini (00:00:00.000 WIB) dalam objek Date UTC.
 */
export function jakartaStartOfTodayUtc(now: Date = new Date()): Date {
  const today = formatJakartaDate(now);
  return new Date(`${today}T00:00:00.000+07:00`);
}

/**
 * Mengubah filter tanggal opsional YYYY-MM-DD (startDate dan/atau endDate)
 * ke rentang UTC inklusif berdasarkan zona waktu Asia/Jakarta (WIB / UTC+07:00).
 */
export function jakartaDateBoundsToUtc(
  startDate?: string,
  endDate?: string,
): { gte?: Date; lte?: Date } | undefined {
  if (!startDate && !endDate) {
    return undefined;
  }

  if (startDate && endDate && startDate > endDate) {
    throw ApiError.badRequest(
      "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
    );
  }

  const gte = startDate
    ? new Date(`${startDate}T00:00:00.000+07:00`)
    : undefined;
  const lte = endDate ? new Date(`${endDate}T23:59:59.999+07:00`) : undefined;

  if (
    (gte && Number.isNaN(gte.getTime())) ||
    (lte && Number.isNaN(lte.getTime()))
  ) {
    throw ApiError.badRequest("Format rentang tanggal tidak valid.");
  }

  return {
    ...(gte ? { gte } : {}),
    ...(lte ? { lte } : {}),
  };
}

/**
 * Menghasilkan daftar seluruh tanggal YYYY-MM-DD secara berurutan dari startDate s.d. endDate.
 */
export function enumerateJakartaDates(
  startDate: string,
  endDate: string,
): string[] {
  const dates: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = addDaysJakarta(cursor, 1);
  }
  return dates;
}

/**
 * Menyelesaikan preset periode laporan berdasarkan tanggal hari ini di Asia/Jakarta.
 */
export function resolveJakartaReportRange(
  preset: ReportPreset,
  customStart?: string,
  customEnd?: string,
  now: Date = new Date(),
): {
  preset: ReportPreset;
  startDate: string;
  endDate: string;
  gte: Date;
  lte: Date;
} {
  const today = formatJakartaDate(now);
  let startDate: string;
  let endDate: string;

  switch (preset) {
    case "today":
      startDate = today;
      endDate = today;
      break;
    case "yesterday": {
      const yest = addDaysJakarta(today, -1);
      startDate = yest;
      endDate = yest;
      break;
    }
    case "7d":
      startDate = addDaysJakarta(today, -6);
      endDate = today;
      break;
    case "30d":
      startDate = addDaysJakarta(today, -29);
      endDate = today;
      break;
    case "this_month":
      startDate = `${today.slice(0, 7)}-01`;
      endDate = today;
      break;
    case "custom":
      if (!customStart || !customEnd) {
        throw ApiError.badRequest(
          "Tanggal mulai dan tanggal akhir wajib diisi untuk rentang khusus.",
        );
      }
      startDate = customStart;
      endDate = customEnd;
      break;
  }

  const { gte, lte } = jakartaDateRangeToUtc(startDate, endDate);
  return { preset, startDate, endDate, gte, lte };
}
