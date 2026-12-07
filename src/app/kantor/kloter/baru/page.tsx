"use client"

import { PageHeader } from "@/components/shared/page-header"
import { KloterForm } from "@/components/office/kloter-form"

export default function KloterBaruPage() {
  return (
    <>
      <PageHeader title="Kloter baru" description="Kloter dibuat sebagai draft. Tambahkan penugasan PIC & muthowif setelah tersimpan." code="F-K02 · F-20" />
      <KloterForm />
    </>
  )
}
