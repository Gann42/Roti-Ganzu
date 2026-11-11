import type { RoomStatus } from "@/types/room";

export const ROOM_STATUS_VALUES: RoomStatus[] = [
  "AVAILABLE",
  "OCCUPIED",
  "CLEANING",
  "MAINTENANCE",
];

export interface RoomStatusOption {
  value: RoomStatus;
  label: string;
  description: string;
  badgeClassName: string;
  dotClassName: string;
}

export const roomStatusOptions: Record<RoomStatus, RoomStatusOption> = {
  AVAILABLE: {
    value: "AVAILABLE",
    label: "Tersedia",
    description: "Kamar siap dijual dan dapat dipakai untuk reservasi baru.",
    badgeClassName:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClassName: "bg-emerald-500",
  },
  OCCUPIED: {
    value: "OCCUPIED",
    label: "Terisi",
    description: "Tamu sedang menginap. Check-out sebelum mengubah status.",
    badgeClassName:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    dotClassName: "bg-blue-500",
  },
  CLEANING: {
    value: "CLEANING",
    label: "Dibersihkan",
    description: "Kamar sedang dibersihkan dan belum siap dijual.",
    badgeClassName:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClassName: "bg-amber-500",
  },
  MAINTENANCE: {
    value: "MAINTENANCE",
    label: "Perawatan",
    description: "Kamar dalam perawatan dan tidak dapat dipesan.",
    badgeClassName:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClassName: "bg-rose-500",
  },
};

export const reservationStatusLabels: Record<
  "PENDING" | "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED",
  string
> = {
  PENDING: "Menunggu",
  CONFIRMED: "Dikonfirmasi",
  CHECKED_IN: "Check-in",
  CHECKED_OUT: "Check-out",
  CANCELLED: "Dibatalkan",
};

export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
