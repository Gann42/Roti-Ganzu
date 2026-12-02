import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import {
  BlobAccessError,
  BlobContentTypeNotAllowedError,
  BlobError,
  BlobFileTooLargeError,
  BlobServiceNotAvailable,
  BlobServiceRateLimited,
  BlobStoreNotFoundError,
  BlobStoreSuspendedError,
  put,
} from "@vercel/blob";

import { env } from "../../config/env.js";
import { ApiError } from "../../utils/api-error.js";
import type { UploadProductImageInput } from "./product.schema.js";

export const PRODUCT_UPLOAD_DIR = path.resolve(
  process.cwd(),
  "uploads",
  "products",
);

export const MAX_PRODUCT_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB (aman di bawah batas 4.5 MB Vercel Functions)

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

export function decodeAndValidateProductImage(input: UploadProductImageInput): {
  buffer: Buffer;
  uniqueName: string;
} {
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

  if (buffer.length > MAX_PRODUCT_IMAGE_BYTES) {
    throw ApiError.badRequest(
      "Ukuran gambar terlalu besar. Maksimal ukuran file adalah 2 MB.",
    );
  }

  if (!matchesMagicBytes(buffer, input.mimeType)) {
    throw ApiError.badRequest(
      "Isi file tidak sesuai dengan format gambar JPG, PNG, atau WEBP.",
    );
  }

  const ext = mimeToExtension[input.mimeType];
  const uniqueName = `prod-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;

  return { buffer, uniqueName };
}

function mapBlobUploadError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (error instanceof BlobFileTooLargeError) {
    return ApiError.badRequest(
      "Ukuran gambar ditolak oleh penyimpanan Blob karena melebihi batas.",
    );
  }

  if (error instanceof BlobContentTypeNotAllowedError) {
    return ApiError.badRequest(
      "Format gambar tidak diizinkan oleh penyimpanan Blob.",
    );
  }

  if (error instanceof BlobServiceRateLimited) {
    return ApiError.tooManyRequests(
      "Layanan penyimpanan gambar sedang padat. Silakan coba beberapa saat lagi.",
    );
  }

  if (
    error instanceof BlobAccessError ||
    error instanceof BlobStoreNotFoundError ||
    error instanceof BlobStoreSuspendedError ||
    error instanceof BlobServiceNotAvailable ||
    error instanceof BlobError
  ) {
    return new ApiError(
      503,
      "Layanan penyimpanan gambar Vercel Blob gagal memproses unggahan. Periksa BLOB_READ_WRITE_TOKEN dan status Blob Store.",
    );
  }

  return new ApiError(
    503,
    "Gagal mengunggah gambar produk ke Vercel Blob. Silakan coba lagi.",
  );
}

export interface ProductBlobUploader {
  (
    pathname: string,
    body: Buffer,
    options: {
      access: "public";
      addRandomSuffix: boolean;
      contentType: string;
      token: string;
    },
  ): Promise<{ url: string }>;
}

export async function saveProductImage(
  input: UploadProductImageInput,
  deps?: { putBlob?: ProductBlobUploader },
) {
  const { buffer, uniqueName } = decodeAndValidateProductImage(input);

  const blobToken = (
    process.env.BLOB_READ_WRITE_TOKEN ??
    env.BLOB_READ_WRITE_TOKEN ??
    ""
  ).trim();

  if (blobToken) {
    const putBlob: ProductBlobUploader = deps?.putBlob ?? put;
    try {
      const blob = await putBlob(`products/${uniqueName}`, buffer, {
        access: "public",
        addRandomSuffix: false,
        contentType: input.mimeType,
        token: blobToken,
      });

      if (!blob?.url || !/^https:\/\//i.test(blob.url)) {
        throw new ApiError(
          503,
          "Respons Vercel Blob tidak mengembalikan URL HTTPS yang valid.",
        );
      }

      return {
        imageUrl: blob.url,
        fileName: uniqueName,
        size: buffer.length,
        mimeType: input.mimeType,
      };
    } catch (error) {
      console.error("[upload] Gagal mengunggah gambar ke Vercel Blob:", error);
      throw mapBlobUploadError(error);
    }
  }

  // Di Vercel / production, dilarang fallback ke filesystem sementara karena aset akan hilang.
  if (env.isVercel || env.NODE_ENV === "production") {
    throw new ApiError(
      503,
      "Penyimpanan gambar Vercel Blob (BLOB_READ_WRITE_TOKEN) belum dikonfigurasi.",
    );
  }

  // Pengembangan & regression test lokal offline tetap dapat menyimpan di uploads/products.
  await fs.mkdir(PRODUCT_UPLOAD_DIR, { recursive: true });
  const fullPath = path.join(PRODUCT_UPLOAD_DIR, uniqueName);
  await fs.writeFile(fullPath, buffer);

  return {
    imageUrl: `/uploads/products/${uniqueName}`,
    fileName: uniqueName,
    size: buffer.length,
    mimeType: input.mimeType,
  };
}
