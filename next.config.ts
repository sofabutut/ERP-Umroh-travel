import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Fase mock: auth/role masih dicek di browser (RoleGate + localStorage) dan hampir semua
    // page "use client", jadi saat render server isi page belum dirender -> Next memunculkan
    // insight "could not validate ... instant navigation". Validasi hanya untuk segmen yang
    // explicit export `instant`. Kembalikan ke default ("warning") saat guard pindah ke server.
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
