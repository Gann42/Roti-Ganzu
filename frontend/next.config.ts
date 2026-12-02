import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
  // Izinkan HMR dan dev asset saat halaman dibuka lewat 127.0.0.1.
  // Tanpa ini Next.js memblokir WebSocket dev dari origin tersebut.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
