"use client"

import { useParams } from "next/navigation"
import { PageHeader, EmptyState } from "@/components/shared/page-header"
import { KloterForm } from "@/components/office/kloter-form"
import { useStore } from "@/lib/store"

export default function UbahKloterPage() {
  const { id } = useParams<{ id: string }>()
  const { db } = useStore()
  const k = db.kloters.find((x) => x.id === id)
  if (!k) return <EmptyState title="Kloter tidak ditemukan" />
  return (
    <>
      <PageHeader title={`Ubah ${k.code}`} description="Tanggal & item hanya bisa diubah sebelum kloter pulang (BR-26)." code="F-K02" />
      <KloterForm kloter={k} />
    </>
  )
}
