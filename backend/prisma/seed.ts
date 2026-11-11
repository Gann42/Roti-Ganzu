import { compare, hash } from "bcryptjs";

import { prisma } from "../src/lib/prisma.js";

/**
 * Seed data contoh Pohon Inn.
 * Jalankan dengan: npm run db:seed (dari root) atau npx prisma db seed (dari backend).
 * Semua akun, harga, dan nomor kamar di sini adalah data demo, bukan data resmi.
 */

const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const receptionistPassword = process.env.SEED_RECEPTIONIST_PASSWORD;

if (!adminPassword || !receptionistPassword) {
  throw new Error(
    "SEED_ADMIN_PASSWORD dan SEED_RECEPTIONIST_PASSWORD wajib diisi di backend/.env.",
  );
}

if (adminPassword.length < 8 || receptionistPassword.length < 8) {
  throw new Error("Password seed minimal 8 karakter.");
}

const adminEmail = "admin@pohoninn.local";
const receptionistEmail = "resepsionis@pohoninn.local";

const roomTypeSeeds = [
  {
    name: "Superior",
    description:
      "Data contoh: kamar Superior dengan fasilitas dasar untuk dua tamu.",
    capacity: 2,
    size: 24,
    facilities: ["AC", "WiFi", "TV", "Air Panas"],
    price: 350_000,
    image: null,
  },
  {
    name: "Deluxe",
    description:
      "Data contoh: kamar Deluxe dengan area lebih luas dan fasilitas tambahan.",
    capacity: 2,
    size: 32,
    facilities: ["AC", "WiFi", "TV", "Air Panas", "Mini Bar"],
    price: 550_000,
    image: null,
  },
  {
    name: "Executive",
    description:
      "Data contoh: kamar Executive dengan ruang lebih luas untuk tiga tamu.",
    capacity: 3,
    size: 45,
    facilities: ["AC", "WiFi", "TV", "Air Panas", "Mini Bar", "Sofa"],
    price: 850_000,
    image: null,
  },
] as const;

const roomSeeds = [
  { roomNumber: "101", roomTypeName: "Superior", floor: 1 },
  { roomNumber: "102", roomTypeName: "Superior", floor: 1 },
  { roomNumber: "103", roomTypeName: "Superior", floor: 1 },
  { roomNumber: "201", roomTypeName: "Deluxe", floor: 2 },
  { roomNumber: "202", roomTypeName: "Deluxe", floor: 2 },
  { roomNumber: "203", roomTypeName: "Deluxe", floor: 2 },
  { roomNumber: "301", roomTypeName: "Executive", floor: 3 },
  { roomNumber: "302", roomTypeName: "Executive", floor: 3 },
] as const;

async function main() {
  const [adminPasswordHash, receptionistPasswordHash] = await Promise.all([
    hash(adminPassword, 12),
    hash(receptionistPassword, 12),
  ]);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: "Admin Demo Pohon Inn",
      password: adminPasswordHash,
      role: "ADMIN",
      isActive: true,
    },
    create: {
      name: "Admin Demo Pohon Inn",
      email: adminEmail,
      password: adminPasswordHash,
      role: "ADMIN",
      isActive: true,
    },
    select: { id: true, password: true },
  });

  const receptionistUser = await prisma.user.upsert({
    where: { email: receptionistEmail },
    update: {
      name: "Resepsionis Demo Pohon Inn",
      password: receptionistPasswordHash,
      role: "RECEPTIONIST",
      isActive: true,
    },
    create: {
      name: "Resepsionis Demo Pohon Inn",
      email: receptionistEmail,
      password: receptionistPasswordHash,
      role: "RECEPTIONIST",
      isActive: true,
    },
    select: { id: true, password: true },
  });

  // Pastikan hash yang benar-benar tersimpan dapat diverifikasi dengan nilai
  // environment. Pemeriksaan ini tidak mencetak password atau hash.
  const [adminPasswordMatches, receptionistPasswordMatches] = await Promise.all([
    compare(adminPassword, adminUser.password),
    compare(receptionistPassword, receptionistUser.password),
  ]);

  if (!adminPasswordMatches || !receptionistPasswordMatches) {
    throw new Error(
      "Verifikasi seed gagal: hash password akun tidak cocok dengan environment. Periksa SEED_ADMIN_PASSWORD dan SEED_RECEPTIONIST_PASSWORD lalu jalankan seed ulang.",
    );
  }

  console.log("[seed] Verifikasi password akun berhasil.");

  const roomTypes = [];

  for (const roomType of roomTypeSeeds) {
    const savedRoomType = await prisma.roomType.upsert({
      where: { name: roomType.name },
      update: {
        description: roomType.description,
        capacity: roomType.capacity,
        size: roomType.size,
        facilities: [...roomType.facilities],
        price: roomType.price,
        image: roomType.image,
        isActive: true,
      },
      create: {
        name: roomType.name,
        description: roomType.description,
        capacity: roomType.capacity,
        size: roomType.size,
        facilities: [...roomType.facilities],
        price: roomType.price,
        image: roomType.image,
        isActive: true,
      },
    });

    roomTypes.push(savedRoomType);
  }

  const roomTypeByName = new Map(
    roomTypes.map((roomType) => [roomType.name, roomType]),
  );

  for (const room of roomSeeds) {
    const roomType = roomTypeByName.get(room.roomTypeName);

    if (!roomType) {
      throw new Error(`Tipe kamar seed ${room.roomTypeName} tidak ditemukan.`);
    }

    await prisma.room.upsert({
      where: { roomNumber: room.roomNumber },
      update: {
        roomTypeId: roomType.id,
        floor: room.floor,
        status: "AVAILABLE",
        description: `Data contoh kamar ${room.roomNumber}.`,
      },
      create: {
        roomNumber: room.roomNumber,
        roomTypeId: roomType.id,
        floor: room.floor,
        status: "AVAILABLE",
        description: `Data contoh kamar ${room.roomNumber}.`,
      },
    });
  }

  await prisma.guest.upsert({
    where: { identityNumber: "DEMO-KTP-0001" },
    update: {
      fullName: "Tamu Contoh Pohon Inn",
      email: "tamu.contoh@pohoninn.local",
      phone: "081200000001",
      address: "Alamat contoh, bukan alamat resmi.",
    },
    create: {
      fullName: "Tamu Contoh Pohon Inn",
      email: "tamu.contoh@pohoninn.local",
      phone: "081200000001",
      identityNumber: "DEMO-KTP-0001",
      address: "Alamat contoh, bukan alamat resmi.",
    },
  });

  console.log("[seed] Data contoh berhasil disiapkan.");
  console.log(
    `[seed] 2 akun pengguna, ${roomTypes.length} tipe kamar, ${roomSeeds.length} kamar, 1 tamu contoh.`,
  );
}

main()
  .catch((error) => {
    console.error("[seed] Gagal menyiapkan data contoh:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
