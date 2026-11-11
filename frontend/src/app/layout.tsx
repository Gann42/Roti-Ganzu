import type { Metadata, Viewport } from "next";

import { siteConfig } from "@/config/site";
import { AuthProvider } from "@/features/auth";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: {
    default: siteConfig.title,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  keywords: [
    "hotel management",
    "Pohon Inn",
    "Next.js",
    "Express",
    "Prisma",
    "PostgreSQL",
  ],
};

export const viewport: Viewport = {
  themeColor: "#2f5d46",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="scroll-smooth">
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
