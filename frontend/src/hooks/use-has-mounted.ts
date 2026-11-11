"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/**
 * Mengembalikan false saat render server dan true setelah hydration.
 * Dipakai untuk konten yang hanya boleh dihitung di browser, misalnya tanggal
 * hari ini, tanpa memicu setState di dalam effect.
 */
export function useHasMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
