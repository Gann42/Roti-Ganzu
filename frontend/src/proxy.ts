import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const LEGACY_HOTEL_PREFIXES = [
  "/dashboard/rooms",
  "/dashboard/room-types",
  "/dashboard/guests",
  "/dashboard/reservations",
  "/dashboard/payments",
  "/dashboard/invoices",
  "/dashboard/check-in",
  "/dashboard/check-out",
] as const;

/**
 * Isolasi route halaman legacy Hotel pada runtime/build GANZU BAKERY POS.
 * Kode halaman Hotel tidak dihapus, tetapi akses URL langsung mengembalikan 404
 * kecuali NEXT_PUBLIC_ENABLE_LEGACY_HOTEL_ROUTES="true".
 */
export function proxy(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_ENABLE_LEGACY_HOTEL_ROUTES === "true") {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const blocked = LEGACY_HOTEL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (blocked) {
    return NextResponse.rewrite(
      new URL("/_bakery_legacy_route_disabled", request.url),
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/rooms/:path*",
    "/dashboard/room-types/:path*",
    "/dashboard/guests/:path*",
    "/dashboard/reservations/:path*",
    "/dashboard/payments/:path*",
    "/dashboard/invoices/:path*",
    "/dashboard/check-in/:path*",
    "/dashboard/check-out/:path*",
  ],
};
