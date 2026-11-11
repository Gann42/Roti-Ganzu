const apiBaseUrl = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"
).replace(/\/+$/, "");

export const siteConfig = {
  name: "Pohon Inn",
  title: "Pohon Inn · Hotel Management System",
  description:
    "Fondasi monorepo Hotel Management System Pohon Inn: Next.js, Express, Prisma, dan PostgreSQL.",
  apiBaseUrl,
  apiHealthUrl: `${apiBaseUrl}/health`,
} as const;

export const mainNavigation = [
  { label: "Fondasi", href: "#fondasi" },
  { label: "Arsitektur", href: "#arsitektur" },
  { label: "Modul", href: "#modul" },
] as const;
