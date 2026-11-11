import { compare } from "bcryptjs";

import { prisma } from "../src/lib/prisma.js";

/**
 * Memeriksa apakah hash password akun seed di database masih cocok dengan
 * SEED_ADMIN_PASSWORD / SEED_RECEPTIONIST_PASSWORD di backend/.env.
 *
 * Script ini hanya mencetak status boolean dan tidak pernah mencetak password,
 * hash, token, atau connection string.
 */

const accounts = [
  {
    email: "admin@pohoninn.local",
    role: "ADMIN",
    password: process.env.SEED_ADMIN_PASSWORD,
    envName: "SEED_ADMIN_PASSWORD",
  },
  {
    email: "resepsionis@pohoninn.local",
    role: "RECEPTIONIST",
    password: process.env.SEED_RECEPTIONIST_PASSWORD,
    envName: "SEED_RECEPTIONIST_PASSWORD",
  },
] as const;

async function main() {
  let failed = 0;

  for (const account of accounts) {
    if (!account.password) {
      console.log(
        `FAIL ${account.email} reason=${account.envName}_MISSING`,
      );
      failed += 1;
      continue;
    }

    const user = await prisma.user.findFirst({
      where: {
        email: {
          equals: account.email,
          mode: "insensitive",
        },
      },
      select: {
        password: true,
        role: true,
        isActive: true,
      },
    });

    if (!user) {
      console.log(`FAIL ${account.email} reason=USER_NOT_FOUND`);
      failed += 1;
      continue;
    }

    const passwordMatches = await compare(account.password, user.password);
    const roleMatches = user.role === account.role;
    const passed = passwordMatches && roleMatches && user.isActive;

    console.log(
      [
        passed ? "PASS" : "FAIL",
        `EMAIL=${account.email}`,
        `ROLE=${user.role}`,
        `ROLE_MATCHES=${roleMatches}`,
        `ACTIVE=${user.isActive}`,
        `PASSWORD_MATCHES_ENV=${passwordMatches}`,
      ].join(" "),
    );

    if (!passed) {
      failed += 1;
    }
  }

  if (failed > 0) {
    console.error(
      "[auth-check] Ada akun yang tidak cocok. Periksa nilai SEED_* di backend/.env, lalu jalankan npm run db:seed untuk menyelaraskan hash.",
    );
    process.exitCode = 1;
    return;
  }

  console.log("[auth-check] Semua akun seed cocok dengan environment.");
}

main()
  .catch((error: unknown) => {
    console.error(
      "[auth-check] Gagal memeriksa akun:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
