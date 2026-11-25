/**
 * Helper untuk pembuatan string CSV yang kompatibel penuh dengan Microsoft Excel
 * sekaligus melindungi dari CSV Formula Injection (DDE / spreadsheet formula execution).
 * Menggunakan UTF-8 Byte Order Mark (\uFEFF), pembatas koma, dan escaping standar RFC 4180.
 */

const FORMULA_INJECTION_PATTERN = /^[\t\r ]*[=+\-@]|^[\t\r]/;

export function sanitizeCsvText(value: string): string {
  if (FORMULA_INJECTION_PATTERN.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function generateCsv(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
): string {
  const escapeCell = (
    cell: string | number | boolean | null | undefined,
  ): string => {
    if (cell === null || cell === undefined) {
      return '""';
    }

    // Lindungi nilai teks dari CSV Formula Injection (=, +, -, @, tab, CR)
    // sambil membiarkan nilai numerik asli (typeof cell === "number") tetap numerik.
    const str =
      typeof cell === "string" ? sanitizeCsvText(cell) : String(cell);

    if (
      str.includes('"') ||
      str.includes(",") ||
      str.includes("\n") ||
      str.includes("\r")
    ) {
      return `"${str.replace(/"/g, '""')}"`;
    }

    return `"${str}"`;
  };

  const headerLine = headers.map(escapeCell).join(",");
  const rowLines = rows.map((row) => row.map(escapeCell).join(","));

  // Sertakan UTF-8 BOM agar Microsoft Excel di Windows mendeteksi encoding UTF-8 secara otomatis
  return "\uFEFF" + [headerLine, ...rowLines].join("\r\n");
}
