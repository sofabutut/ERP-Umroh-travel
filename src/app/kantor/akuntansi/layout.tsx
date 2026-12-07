"use client"

import { SubNav } from "@/components/office/sub-nav"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"

export default function AkuntansiLayout({ children }: { children: React.ReactNode }) {
  const { user } = useStore()
  return (
    <>
      <SubNav
        items={[
          { href: "/kantor/akuntansi/jurnal", label: "Jurnal", exact: true },
          ...(can(user, "journal.write") ? [{ href: "/kantor/akuntansi/jurnal/baru", label: "Jurnal manual" }] : []),
          { href: "/kantor/akuntansi/periode", label: "Periode & tutup buku" },
          { href: "/kantor/akuntansi/revaluasi", label: "Revaluasi kurs" },
          { href: "/kantor/master/akun", label: "Chart of Accounts" },
        ]}
      />
      {children}
    </>
  )
}
