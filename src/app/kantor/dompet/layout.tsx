"use client"

import { SubNav } from "@/components/office/sub-nav"
import { useStore } from "@/lib/store"
import { untaggedIntakes } from "@/lib/selectors"

export default function DompetLayout({ children }: { children: React.ReactNode }) {
  const { db } = useStore()
  const untagged = untaggedIntakes(db).length
  return (
    <>
      <SubNav
        items={[
          { href: "/kantor/dompet", label: "Saldo semua dompet", exact: true },
          { href: "/kantor/dompet/dana-masuk", label: `Dana masuk lapangan${untagged ? ` (${untagged})` : ""}` },
          ...(db.transfers.length ? [{ href: "/kantor/dompet/transfer", label: "Riwayat transfer (lama)" }] : []),
        ]}
      />
      {children}
    </>
  )
}
