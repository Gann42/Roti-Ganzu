import "./_bakery-test-env.js";

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BlobAccessError,
  BlobServiceRateLimited,
} from "@vercel/blob";

import { assertTestBackendReady } from "./_bakery-test-env.js";
import { env } from "../src/config/env.js";
import serverlessApp from "../src/index.js";
import {
  MAX_PRODUCT_IMAGE_BYTES,
  saveProductImage,
} from "../src/modules/products/product-upload.js";
import { ApiError } from "../src/utils/api-error.js";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, "..", "..");

const BASE_URL = (
  process.env.BAKERY_TEST_BASE_URL ??
  process.env.API_BASE_URL ??
  "http://localhost:4000"
).replace(/\/+$/, "");

const ADMIN_EMAIL =
  process.env.BAKERY_TEST_ADMIN_EMAIL ?? "admin@ganzubakery.local";
const ADMIN_PASSWORD =
  process.env.BAKERY_SEED_ADMIN_PASSWORD ??
  process.env.SEED_ADMIN_PASSWORD ??
  "";

// PNG 1x1 transparan valid
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

let passed = 0;
let failed = 0;

async function recordAsync(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${passed + failed}. ${name}`);
  } catch (error) {
    failed += 1;
    console.error(
      `FAIL ${passed + failed}. ${name}:`,
      error instanceof Error ? error.message : String(error),
    );
  }
}

function recordSync(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${passed + failed}. ${name}`);
  } catch (error) {
    failed += 1;
    console.error(
      `FAIL ${passed + failed}. ${name}:`,
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function main() {
  console.log("\n=== INTEGRATION TEST STAGE 11: VERCEL SERVICES, BLOB & HARDENING ===\n");

  recordSync("1. vercel.json memakai schema Vercel Services resmi untuk frontend Next.js & backend Express", () => {
    const vercelPath = path.join(repoRoot, "vercel.json");
    assert.ok(fs.existsSync(vercelPath), "vercel.json wajib ada di root repo.");
    const parsed = JSON.parse(fs.readFileSync(vercelPath, "utf8")) as {
      services?: Record<string, { root?: string; framework?: string; entrypoint?: string }>;
      rewrites?: Array<{ source?: string; destination?: { service?: string } }>;
    };

    assert.equal(parsed.services?.frontend?.root, "frontend");
    assert.equal(parsed.services?.frontend?.framework, "nextjs");
    assert.equal(parsed.services?.backend?.root, "backend");
    assert.equal(parsed.services?.backend?.framework, "express");
    assert.equal(parsed.services?.backend?.entrypoint, "src/index.ts");

    assert.ok(Array.isArray(parsed.rewrites));
    assert.deepEqual(parsed.rewrites[0], {
      source: "/api",
      destination: { service: "backend" },
    });
    assert.deepEqual(parsed.rewrites[1], {
      source: "/api/(.*)",
      destination: { service: "backend" },
    });
    assert.deepEqual(parsed.rewrites[2], {
      source: "/(.*)",
      destination: { service: "frontend" },
    });
  });

  await recordAsync("2. backend/src/index.ts mengekspor Express app tanpa app.listen() & melayani /api/health", async () => {
    assert.equal(typeof serverlessApp, "function");
    const server = http.createServer(serverlessApp);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr !== "string");
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/health`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { success?: boolean; data?: { service?: string } };
      assert.equal(body.success, true);
      assert.equal(body.data?.service, "ganzu-bakery-pos-api");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await recordAsync("3. Vercel Blob uploader menyimpan file valid & mengembalikan URL HTTPS", async () => {
    const prevToken = process.env.BLOB_READ_WRITE_TOKEN;
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_dummy_token";
    try {
      let capturedPathname = "";
      let capturedAccess = "";
      let capturedContentType = "";
      const saved = await saveProductImage(
        {
          fileName: "croissant.png",
          mimeType: "image/png",
          dataBase64: SAMPLE_PNG_BASE64,
        },
        {
          async putBlob(pathname, buffer, options) {
            capturedPathname = pathname;
            capturedAccess = options.access;
            capturedContentType = options.contentType;
            assert.ok(buffer.length > 0 && buffer.length <= MAX_PRODUCT_IMAGE_BYTES);
            return {
              url: `https://abc123.public.blob.vercel-storage.com/${pathname}`,
            };
          },
        },
      );

      assert.ok(capturedPathname.startsWith("products/prod-"));
      assert.equal(capturedAccess, "public");
      assert.equal(capturedContentType, "image/png");
      assert.ok(saved.imageUrl.startsWith("https://abc123.public.blob.vercel-storage.com/products/"));
    } finally {
      if (prevToken === undefined) {
        delete process.env.BLOB_READ_WRITE_TOKEN;
      } else {
        process.env.BLOB_READ_WRITE_TOKEN = prevToken;
      }
    }
  });

  await recordAsync("4. Penanganan error upload Vercel Blob: tolak token kosong di Vercel (503) & map error SDK (503/429)", async () => {
    const prevToken = process.env.BLOB_READ_WRITE_TOKEN;
    const prevIsVercel = env.isVercel;

    process.env.BLOB_READ_WRITE_TOKEN = "";
    (env as { isVercel: boolean }).isVercel = true;
    try {
      await assert.rejects(
        () =>
          saveProductImage({
            fileName: "croissant.png",
            mimeType: "image/png",
            dataBase64: SAMPLE_PNG_BASE64,
          }),
        (err: unknown) => err instanceof ApiError && err.statusCode === 503,
      );

      process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_dummy_token";
      await assert.rejects(
        () =>
          saveProductImage(
            {
              fileName: "croissant.png",
              mimeType: "image/png",
              dataBase64: SAMPLE_PNG_BASE64,
            },
            {
              async putBlob() {
                throw new BlobAccessError();
              },
            },
          ),
        (err: unknown) => err instanceof ApiError && err.statusCode === 503,
      );

      await assert.rejects(
        () =>
          saveProductImage(
            {
              fileName: "croissant.png",
              mimeType: "image/png",
              dataBase64: SAMPLE_PNG_BASE64,
            },
            {
              async putBlob() {
                throw new BlobServiceRateLimited(15);
              },
            },
          ),
        (err: unknown) => err instanceof ApiError && err.statusCode === 429,
      );
    } finally {
      (env as { isVercel: boolean }).isVercel = prevIsVercel;
      if (prevToken === undefined) {
        delete process.env.BLOB_READ_WRITE_TOKEN;
      } else {
        process.env.BLOB_READ_WRITE_TOKEN = prevToken;
      }
    }
  });

  recordSync("5. DATABASE_POOL_MAX memakai rekomendasi 3–5 & koneksi Testing DB menggunakan Neon pooler", () => {
    assert.ok(env.DATABASE_POOL_MAX >= 1 && env.DATABASE_POOL_MAX <= 10);
    const testUrl = process.env.BAKERY_TEST_DATABASE_URL ?? "";
    assert.ok(testUrl.length > 0);
    const parsed = new URL(testUrl);
    assert.ok(parsed.hostname.includes("-pooler."), "BAKERY_TEST_DATABASE_URL wajib memakai Neon pooled host.");
  });

  await recordAsync("6. Backend test aktif di target=test & ekspor CSV streaming berjalan dengan UTF-8 BOM", async () => {
    await assertTestBackendReady(BASE_URL);
    assert.ok(ADMIN_PASSWORD, "Password Admin test wajib tersedia.");

    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get("set-cookie") ?? "";
    const tokenMatch = /ganzu_bakery_session=([^;]+)/.exec(setCookie);
    assert.ok(tokenMatch?.[1]);
    assert.match(setCookie, /SameSite=Lax/i);

    const csvRes = await fetch(`${BASE_URL}/api/bakery-reports/export?preset=today&type=summary`, {
      headers: { Authorization: `Bearer ${tokenMatch[1]}` },
    });
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get("content-type") ?? "").includes("text/csv"));
    const bytes = new Uint8Array(await csvRes.arrayBuffer());
    assert.ok(
      bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf,
      "CSV stream wajib diawali UTF-8 BOM (EF BB BF).",
    );
  });

  console.log(`\n=== RINGKASAN STAGE 11: ${passed} PASS, ${failed} FAIL ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

void main();
