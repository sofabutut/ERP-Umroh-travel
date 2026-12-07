"use client"

import { SubNav } from "@/components/office/sub-nav"

export default function KasBankLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SubNav
        items={[
          { href: "/kantor/kas-bank", label: "Buku Kas & Bank", exact: true },
          { href: "/kantor/kas-bank/tukar-valuta", label: "Tukar Valuta" },
          { href: "/kantor/kas-bank/bayar-vendor", label: "Bayar Vendor" },
          { href: "/kantor/kas-bank/alokasi", label: "Alokasi Uang Muka Vendor" },
          { href: "/kantor/kas-bank/biaya-kantor", label: "Biaya Kantor" },
        ]}
      />
      {children}
    </>
  )
}
