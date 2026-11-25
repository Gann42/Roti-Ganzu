import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { ApiError } from "../../utils/api-error.js";
import type { UploadProductImageInput } from "./product.schema.js";

export const PRODUCT_UPLOAD_DIR = path.resolve(
  process.cwd(),
  "uploads",
  "products",
);

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const mimeToExtension: Record<UploadProductImageInput["mimeType"], string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function matchesMagicBytes(
  buffer: Buffer,
  mimeType: UploadProductImageInput["mimeType"],
): boolean {
  if (buffer.length < 12) return false;

  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}

export async function saveProductImage(input: UploadProductImageInput) {
  // Bersihkan prefix data URL bila dikirim oleh klien.
  const normalizedBase64 = input.dataBase64.replace(
    /^data:image\/[a-zA-Z0-9.+-]+;base64,/,
    "",
  );

  let buffer: Buffer;
  try {
    buffer = Buffer.from(normalizedBase64, "base64");
  } catch {
    throw ApiError.badRequest("Data base64 gambar tidak valid.");
  }

  if (buffer.length === 0) {
    throw ApiError.badRequest("File gambar kosong.");
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    throw ApiError.badRequest(
      "Ukuran gambar terlalu besar. Maksimal ukuran file adalah 2 MB.",
    );
  }

  if (!matchesMagicBytes(buffer, input.mimeType)) {
    throw ApiError.badRequest(
      "Isi file tidak sesuai dengan format gambar JPG, PNG, atau WEBP.",
    );
  }

  await fs.mkdir(PRODUCT_UPLOAD_DIR, { recursive: true });

  const ext = mimeToExtension[input.mimeType];
  const uniqueName = `prod-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const fullPath = path.join(PRODUCT_UPLOAD_DIR, uniqueName);

  await fs.writeFile(fullPath, buffer);

  return {
    imageUrl: `/uploads/products/${uniqueName}`,
    fileName: uniqueName,
    size: buffer.length,
    mimeType: input.mimeType,
  };
}
