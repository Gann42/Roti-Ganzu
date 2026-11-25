import { assertTestBackendReady } from "./_bakery-test-env.js";

import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import "../src/config/env.js";
import { isBakeryDatabaseConfigured } from "../src/lib/bakery-prisma.js";
import { AUTH_COOKIE_NAME } from "../src/modules/auth/auth.cookies.js";
import {
  createCategorySchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
} from "../src/modules/categories/category.schema.js";
import { PRODUCT_UPLOAD_DIR } from "../src/modules/products/product-upload.js";
import {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  uploadProductImageSchema,
} from "../src/modules/products/product.schema.js";
import {
  createSupplierSchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
} from "../src/modules/suppliers/supplier.schema.js";

/**
 * Smoke & Integration Test Tahap 3 — Master Data GANZU BAKERY POS
 * (Kategori Produk, Manajemen Produk + Upload Gambar, dan Manajemen Supplier).
 *
 * Aman dijalankan baik sebelum maupun sesudah BAKERY_DATABASE_URL dikonfigurasi,
 * dan tidak pernah menyentuh atau memodifikasi database Hotel lama.
 */

const baseUrl =
  process.env.BAKERY_TEST_BASE_URL ??
  process.env.AUTH_TEST_BASE_URL ??
  "http://localhost:4000";

const bakeryReady = isBakeryDatabaseConfigured();

const adminEmail = bakeryReady
  ? "admin@ganzubakery.local"
  : "admin@pohoninn.local";
const cashierEmail = bakeryReady
  ? "kasir@ganzubakery.local"
  : "resepsionis@pohoninn.local";
const adminPassword = bakeryReady
  ? (process.env.BAKERY_SEED_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD)
  : process.env.SEED_ADMIN_PASSWORD;
const cashierPassword = bakeryReady
  ? (process.env.BAKERY_SEED_CASHIER_PASSWORD ??
    process.env.SEED_RECEPTIONIST_PASSWORD)
  : process.env.SEED_RECEPTIONIST_PASSWORD;

// Valid 1x1 PNG (transparent pixel) untuk verifikasi upload & static serving.
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

let passed = 0;
let failed = 0;
const failures: string[] = [];

function recordSync(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${passed + failed}. ${name}`);
  } catch (error) {
    failed += 1;
    failures.push(
      `${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
    console.error(`FAIL ${passed + failed}. ${name}`);
    console.error(
      `  ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function recordAsync(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${passed + failed}. ${name}`);
  } catch (error) {
    failed += 1;
    failures.push(
      `${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
    console.error(`FAIL ${passed + failed}. ${name}`);
    console.error(
      `  ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function loginCookie(email: string, password: string) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const setCookie = res.headers.get("set-cookie") ?? "";
  const body = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    data?: Record<string, unknown>;
  };

  const match = setCookie.match(new RegExp(`${AUTH_COOKIE_NAME}=([^;]+)`));
  return {
    status: res.status,
    token: match?.[1] ?? null,
    body,
  };
}

async function apiRequest(
  endpoint: string,
  options: { method?: string; token?: string | null; body?: unknown } = {},
) {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.token) {
    headers.Cookie = `${AUTH_COOKIE_NAME}=${options.token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const body = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    data?: unknown;
    meta?: Record<string, unknown>;
  };

  return {
    status: res.status,
    body,
  };
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== SMOKE & INTEGRATION TEST TAHAP 3: MASTER DATA GANZU BAKERY POS ===\n",
  );

  // ------------------------------------------------------------------
  // 1. UNIT VALIDASI SCHEMA ZOD (Kategori, Produk, Supplier, Upload)
  // ------------------------------------------------------------------
  recordSync("Validasi Zod kategori (create, update, status)", () => {
    const ok = createCategorySchema.safeParse({
      name: "Bread",
      description: "Roti panggang harian",
      isActive: true,
    });
    assert.equal(ok.success, true);

    const shortName = createCategorySchema.safeParse({ name: "A" });
    assert.equal(shortName.success, false);

    assert.equal(updateCategorySchema.safeParse({ name: "Pastry" }).success, true);
    assert.equal(
      updateCategoryStatusSchema.safeParse({ isActive: false }).success,
      true,
    );
    assert.equal(
      updateCategoryStatusSchema.safeParse({ isActive: "yes" }).success,
      false,
    );
  });

  recordSync("Validasi Zod supplier (create, update, status)", () => {
    const ok = createSupplierSchema.safeParse({
      name: "PT Tepung Nusantara",
      contactPerson: "Hendra",
      phone: "081210001001",
      email: "ORDER@TEPUNG.LOCAL",
      address: "Jl. Industri No. 12",
      notes: "Kirim setiap Senin",
    });
    assert.equal(ok.success, true);
    if (ok.success) {
      assert.equal(ok.data.email, "order@tepung.local");
    }

    const badEmail = createSupplierSchema.safeParse({
      name: "CV Mentega",
      phone: "081210001002",
      email: "bukan-email",
    });
    assert.equal(badEmail.success, false);

    const badPhone = createSupplierSchema.safeParse({
      name: "CV Mentega",
      phone: "abc",
    });
    assert.equal(badPhone.success, false);

    assert.equal(
      updateSupplierSchema.safeParse({
        name: "CV Mentega Prima",
        phone: "+62 812-1000-1002",
      }).success,
      true,
    );
    assert.equal(
      updateSupplierStatusSchema.safeParse({ isActive: true }).success,
      true,
    );
  });

  recordSync("Validasi Zod produk & upload gambar (SKU uppercase, harga, stok)", () => {
    const ok = createProductSchema.safeParse({
      name: "Classic Butter Croissant",
      sku: "gb-ps-001",
      barcode: "899001000001",
      categoryId: "cat-1",
      costPrice: 11000,
      sellingPrice: 22000,
      stock: 20,
      minStock: 5,
      imageUrl: "/uploads/products/sample.png",
    });
    assert.equal(ok.success, true);
    if (ok.success) {
      assert.equal(ok.data.sku, "GB-PS-001");
    }

    assert.equal(
      createProductSchema.safeParse({
        name: "Roti Gagal",
        sku: "INVALID SKU!!",
        categoryId: "cat-1",
        costPrice: 5000,
        sellingPrice: 10000,
        stock: 5,
        minStock: 2,
      }).success,
      false,
    );

    assert.equal(
      createProductSchema.safeParse({
        name: "Roti Harga Nol",
        sku: "GB-001",
        categoryId: "cat-1",
        costPrice: -100,
        sellingPrice: 0,
        stock: -1,
        minStock: 2,
      }).success,
      false,
    );

    assert.equal(
      updateProductSchema.safeParse({
        name: "Pain au Chocolat",
        sku: "GB-PS-002",
        categoryId: "cat-1",
        costPrice: 12000,
        sellingPrice: 25000,
        stock: 15,
        minStock: 4,
      }).success,
      true,
    );

    assert.equal(
      updateProductStatusSchema.safeParse({ isActive: false }).success,
      true,
    );

    assert.equal(
      uploadProductImageSchema.safeParse({
        fileName: "croissant.png",
        mimeType: "image/png",
        dataBase64: SAMPLE_PNG_BASE64,
      }).success,
      true,
    );

    assert.equal(
      uploadProductImageSchema.safeParse({
        fileName: "script.exe",
        mimeType: "application/octet-stream",
        dataBase64: SAMPLE_PNG_BASE64,
      }).success,
      false,
    );
  });

  // ------------------------------------------------------------------
  // 2. LIVE HTTP: AUTH, RBAC, UPLOAD GAMBAR, VALIDASI & ISOLASI DB
  // ------------------------------------------------------------------
  await recordAsync("GET / menampilkan endpoint categories, products, dan suppliers", async () => {
    const res = await apiRequest("/");
    assert.equal(res.status, 200);
    const data = res.body.data as Record<string, unknown>;
    assert.equal(data.categories, "/api/categories");
    assert.equal(data.products, "/api/products");
    assert.equal(data.suppliers, "/api/suppliers");
  });

  await recordAsync("Endpoint master data tanpa autentikasi ditolak (401)", async () => {
    const [cats, prods, sups] = await Promise.all([
      apiRequest("/api/categories"),
      apiRequest("/api/products"),
      apiRequest("/api/suppliers"),
    ]);
    assert.equal(cats.status, 401);
    assert.equal(prods.status, 401);
    assert.equal(sups.status, 401);
  });

  if (!adminPassword || !cashierPassword) {
    throw new Error(
      "Password akun seed tidak ditemukan di environment untuk menjalankan live test.",
    );
  }

  let adminToken: string | null = null;
  let cashierToken: string | null = null;

  await recordAsync("Login Admin dan Kasir berhasil untuk pengujian RBAC Tahap 3", async () => {
    const [adminLogin, cashierLogin] = await Promise.all([
      loginCookie(adminEmail, adminPassword),
      loginCookie(cashierEmail, cashierPassword),
    ]);
    assert.equal(adminLogin.status, 200);
    assert.ok(adminLogin.token);
    assert.equal(cashierLogin.status, 200);
    assert.ok(cashierLogin.token);
    adminToken = adminLogin.token;
    cashierToken = cashierLogin.token;
  });

  await recordAsync("Kasir diizinkan melihat GET /api/categories dan GET /api/products (200)", async () => {
    const [cats, prods] = await Promise.all([
      apiRequest("/api/categories", { token: cashierToken }),
      apiRequest("/api/products", { token: cashierToken }),
    ]);
    assert.equal(cats.status, 200);
    assert.equal(prods.status, 200);
  });

  await recordAsync("Kasir ditolak mengelola kategori (POST/PUT/PATCH/DELETE -> 403)", async () => {
    const [post, put, patch, del] = await Promise.all([
      apiRequest("/api/categories", {
        method: "POST",
        token: cashierToken,
        body: { name: "Test" },
      }),
      apiRequest("/api/categories/test-id", {
        method: "PUT",
        token: cashierToken,
        body: { name: "Test" },
      }),
      apiRequest("/api/categories/test-id/status", {
        method: "PATCH",
        token: cashierToken,
        body: { isActive: false },
      }),
      apiRequest("/api/categories/test-id", {
        method: "DELETE",
        token: cashierToken,
      }),
    ]);
    assert.equal(post.status, 403);
    assert.equal(put.status, 403);
    assert.equal(patch.status, 403);
    assert.equal(del.status, 403);
  });

  await recordAsync("Kasir ditolak mengelola produk & upload gambar (403)", async () => {
    const [post, put, patch, del, upload] = await Promise.all([
      apiRequest("/api/products", {
        method: "POST",
        token: cashierToken,
        body: { name: "Roti" },
      }),
      apiRequest("/api/products/test-id", {
        method: "PUT",
        token: cashierToken,
        body: { name: "Roti" },
      }),
      apiRequest("/api/products/test-id/status", {
        method: "PATCH",
        token: cashierToken,
        body: { isActive: false },
      }),
      apiRequest("/api/products/test-id", {
        method: "DELETE",
        token: cashierToken,
      }),
      apiRequest("/api/products/upload-image", {
        method: "POST",
        token: cashierToken,
        body: {
          fileName: "test.png",
          mimeType: "image/png",
          dataBase64: SAMPLE_PNG_BASE64,
        },
      }),
    ]);
    assert.equal(post.status, 403);
    assert.equal(put.status, 403);
    assert.equal(patch.status, 403);
    assert.equal(del.status, 403);
    assert.equal(upload.status, 403);
  });

  await recordAsync("Kasir ditolak mengakses seluruh endpoint supplier (GET/POST/DELETE -> 403)", async () => {
    const [get, post, del] = await Promise.all([
      apiRequest("/api/suppliers", { token: cashierToken }),
      apiRequest("/api/suppliers", {
        method: "POST",
        token: cashierToken,
        body: { name: "Supplier", phone: "0812345678" },
      }),
      apiRequest("/api/suppliers/test-id", {
        method: "DELETE",
        token: cashierToken,
      }),
    ]);
    assert.equal(get.status, 403);
    assert.equal(post.status, 403);
    assert.equal(del.status, 403);
  });

  await recordAsync("Admin menerima validasi Zod 422 untuk input kategori, produk, dan supplier tidak valid", async () => {
    const [badCat, badProd, badSup] = await Promise.all([
      apiRequest("/api/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "X" },
      }),
      apiRequest("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "A",
          sku: "BAD SKU!",
          categoryId: "",
          costPrice: -1,
          sellingPrice: 0,
        },
      }),
      apiRequest("/api/suppliers", {
        method: "POST",
        token: adminToken,
        body: { name: "A", phone: "xyz", email: "invalid" },
      }),
    ]);
    assert.equal(badCat.status, 422);
    assert.equal(badProd.status, 422);
    assert.equal(badSup.status, 422);
  });

  await recordAsync("Upload gambar produk menolak file palsu (magic bytes tidak cocok -> 400)", async () => {
    const spoofed = await apiRequest("/api/products/upload-image", {
      method: "POST",
      token: adminToken,
      body: {
        fileName: "fake.png",
        mimeType: "image/png",
        dataBase64: Buffer.from("bukan file gambar png asli").toString("base64"),
      },
    });
    assert.equal(spoofed.status, 400);
  });

  await recordAsync("Admin dapat mengunggah gambar produk PNG valid (201) dan file tersaji di /uploads/products/*", async () => {
    const uploaded = await apiRequest("/api/products/upload-image", {
      method: "POST",
      token: adminToken,
      body: {
        fileName: "croissant-smoke.png",
        mimeType: "image/png",
        dataBase64: SAMPLE_PNG_BASE64,
      },
    });

    assert.equal(uploaded.status, 201);
    const data = uploaded.body.data as {
      imageUrl: string;
      fileName: string;
      mimeType: string;
    };
    assert.ok(data.imageUrl.startsWith("/uploads/products/"));
    assert.equal(data.mimeType, "image/png");

    try {
      const staticRes = await fetch(`${baseUrl}${data.imageUrl}`);
      assert.equal(staticRes.status, 200);
      assert.ok(
        (staticRes.headers.get("content-type") ?? "").includes("image/png"),
      );
    } finally {
      // Hapus file uji agar workspace tetap bersih.
      await fs
        .unlink(path.join(PRODUCT_UPLOAD_DIR, data.fileName))
        .catch(() => undefined);
    }
  });

  if (!bakeryReady) {
    // Mode sebelum BAKERY_DATABASE_URL diisi: verifikasi proteksi DB Hotel lama!
    await recordAsync("GET master data mengembalikan bakeryDatabaseReady=false tanpa menyentuh DB Hotel", async () => {
      const [cats, prods, sups] = await Promise.all([
        apiRequest("/api/categories", { token: adminToken }),
        apiRequest("/api/products", { token: adminToken }),
        apiRequest("/api/suppliers", { token: adminToken }),
      ]);
      assert.equal(cats.status, 200);
      assert.equal(cats.body.meta?.bakeryDatabaseReady, false);
      assert.equal(prods.status, 200);
      assert.equal(prods.body.meta?.bakeryDatabaseReady, false);
      assert.equal(sups.status, 200);
      assert.equal(sups.body.meta?.bakeryDatabaseReady, false);
    });

    await recordAsync("Proteksi DB Hotel aktif: POST kategori, produk, dan supplier diblokir (503) sebelum BAKERY_DATABASE_URL diisi", async () => {
      const [catRes, prodRes, supRes] = await Promise.all([
        apiRequest("/api/categories", {
          method: "POST",
          token: adminToken,
          body: { name: "Bread Test", description: "Uji proteksi DB" },
        }),
        apiRequest("/api/products", {
          method: "POST",
          token: adminToken,
          body: {
            name: "Croissant Uji",
            sku: "GB-TEST-001",
            categoryId: "cat-dummy",
            costPrice: 10000,
            sellingPrice: 20000,
            stock: 10,
            minStock: 3,
          },
        }),
        apiRequest("/api/suppliers", {
          method: "POST",
          token: adminToken,
          body: {
            name: "PT Uji Proteksi",
            phone: "081234567890",
          },
        }),
      ]);
      assert.equal(catRes.status, 503);
      assert.equal(prodRes.status, 503);
      assert.equal(supRes.status, 503);
    });
  } else {
    // Mode live PostgreSQL Bakery: uji CRUD penuh + validasi relasi + pembersihan data uji!
    const stamp = Date.now();
    let createdCatId = "";
    let createdSupId = "";
    let createdProdId = "";

    await recordAsync("CRUD Live DB Bakery: Tambah, edit, dan cegah duplikasi kategori", async () => {
      const created = await apiRequest("/api/categories", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Test Bread ${stamp}`,
          description: "Kategori uji Tahap 3",
          isActive: true,
        },
      });
      assert.equal(created.status, 201);
      createdCatId = (created.body.data as { id: string }).id;

      const dup = await apiRequest("/api/categories", {
        method: "POST",
        token: adminToken,
        body: { name: `test bread ${stamp}` },
      });
      assert.equal(dup.status, 409);

      const updated = await apiRequest(`/api/categories/${createdCatId}`, {
        method: "PUT",
        token: adminToken,
        body: {
          name: `Test Bread Edited ${stamp}`,
          description: "Deskripsi diperbarui",
          isActive: true,
        },
      });
      assert.equal(updated.status, 200);
    });

    await recordAsync("CRUD Live DB Bakery: Tambah & edit supplier", async () => {
      const created = await apiRequest("/api/suppliers", {
        method: "POST",
        token: adminToken,
        body: {
          name: `PT Supplier Uji ${stamp}`,
          contactPerson: "Budi",
          phone: "081299998888",
          email: `supplier-${stamp}@ganzubakery.local`,
          address: "Jl. Uji Bakery No. 1",
          notes: "Catatan uji",
        },
      });
      assert.equal(created.status, 201);
      createdSupId = (created.body.data as { id: string }).id;

      const updated = await apiRequest(`/api/suppliers/${createdSupId}`, {
        method: "PUT",
        token: adminToken,
        body: {
          name: `PT Supplier Uji Updated ${stamp}`,
          contactPerson: "Budi Santoso",
          phone: "081299998888",
          isActive: true,
        },
      });
      assert.equal(updated.status, 200);
    });

    await recordAsync("CRUD Live DB Bakery: Tambah produk, cek duplikasi SKU/barcode, dan privasi modal bagi Kasir", async () => {
      const sku = `GB-T3-${stamp}`;
      const barcode = `8999${String(stamp).slice(-8)}`;

      const created = await apiRequest("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Croissant Uji ${stamp}`,
          sku,
          barcode,
          categoryId: createdCatId,
          supplierId: createdSupId,
          costPrice: 12000,
          sellingPrice: 25000,
          stock: 15,
          minStock: 5,
          isActive: true,
        },
      });
      assert.equal(created.status, 201);
      createdProdId = (created.body.data as { id: string }).id;

      const dupSku = await apiRequest("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Duplikat SKU",
          sku,
          categoryId: createdCatId,
          costPrice: 10000,
          sellingPrice: 20000,
          stock: 5,
          minStock: 2,
        },
      });
      assert.equal(dupSku.status, 409);

      const cashierView = await apiRequest(`/api/products/${createdProdId}`, {
        token: cashierToken,
      });
      assert.equal(cashierView.status, 200);
      assert.equal(
        (cashierView.body.data as { costPrice: number | null }).costPrice,
        null,
      );
    });

    await recordAsync("Validasi hapus: kategori & supplier berelasi ditolak (409), lalu cleanup bersih", async () => {
      const blockedCat = await apiRequest(`/api/categories/${createdCatId}`, {
        method: "DELETE",
        token: adminToken,
      });
      assert.equal(blockedCat.status, 409);

      const blockedSup = await apiRequest(`/api/suppliers/${createdSupId}`, {
        method: "DELETE",
        token: adminToken,
      });
      assert.equal(blockedSup.status, 409);

      const delProd = await apiRequest(`/api/products/${createdProdId}`, {
        method: "DELETE",
        token: adminToken,
      });
      assert.equal(delProd.status, 200);

      const delCat = await apiRequest(`/api/categories/${createdCatId}`, {
        method: "DELETE",
        token: adminToken,
      });
      assert.equal(delCat.status, 200);

      const delSup = await apiRequest(`/api/suppliers/${createdSupId}`, {
        method: "DELETE",
        token: adminToken,
      });
      assert.equal(delSup.status, 200);
    });
  }

  console.log("\n==============================================================");
  console.log(`Hasil Smoke Test Tahap 3: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error("\nDaftar kegagalan:");
    for (const item of failures) {
      console.error(` - ${item}`);
    }
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("[bakery-stage3-test] Error fatal:", error);
  process.exit(1);
});
