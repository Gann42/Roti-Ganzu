export const HOTEL_TIME_ZONE = "Asia/Jakarta";

/**
 * Tanggal operasional hotel (Asia/Jakarta) dalam format YYYY-MM-DD.
 * Dipakai agar pergantian hari mengikuti WIB, bukan UTC.
 */
export function getHotelDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HOTEL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${value("year")}-${value("month")}-${value("day")}`;
}

/**
 * Menambah/mengurangi hari pada string tanggal YYYY-MM-DD tanpa terpengaruh
 * zona waktu lokal server.
 */
export function addHotelDays(dateString: string, days: number): string {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

/**
 * Awal hari operasional hotel dalam bentuk timestamp UTC.
 * Asia/Jakarta selalu UTC+7 dan tidak memakai daylight saving.
 */
export function hotelDateStart(dateString: string): Date {
  return new Date(`${dateString}T00:00:00.000+07:00`);
}

/**
 * Representasi tanggal kalender untuk kolom PostgreSQL bertipe DATE.
 * Prisma memetakan DATE ke JavaScript Date pada pukul 00:00 UTC.
 */
export function hotelDateOnly(dateString: string): Date {
  return new Date(`${dateString}T00:00:00.000Z`);
}
