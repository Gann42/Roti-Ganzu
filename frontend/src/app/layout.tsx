import type { Metadata, Viewport } from "next";

import { ToastProvider } from "@/components/ui/toast";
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
    "GANZU BAKERY",
    "Bakery POS",
    "Point of Sale",
    "Kasir Toko Roti",
    "Next.js",
    "Express",
    "Prisma",
    "PostgreSQL",
  ],
};

export const viewport: Viewport = {
  themeColor: "#3e2418",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="scroll-smooth" data-scroll-behavior="smooth">
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
