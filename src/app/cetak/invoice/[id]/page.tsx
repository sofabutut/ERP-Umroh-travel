"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { toast } from "sonner"
import { ArrowLeft, FileDown, Loader2, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/shared/page-header"
import { InvoiceSheet } from "@/components/office/invoice-sheet"
import { useStore } from "@/lib/store"
import { downloadInvoiceDocx, invoiceOutdated } from "@/lib/invoice"
import { travelOf } from "@/lib/selectors"

/** F-70: pratinjau invoice + cetak / simpan PDF (browser) + unduh Word dari template asli. */
export default function InvoicePrintPage() {
  const { id } = useParams<{ id: string }>()
  const { db } = useStore()
  const [busy, setBusy] = React.useState(false)
  const inv = (db.invoices ?? []).find((x) => x.id === id)
  if (!inv) return <div className="p-6"><EmptyState title="Invoice tidak ditemukan" action={<Button asChild variant="outline"><Link href="/kantor/invoice">Daftar invoice</Link></Button>} /></div>
  const travelName = travelOf(db, inv.travelId)?.name ?? "—"
  const outdated = inv.status === "issued" && invoiceOutdated(db, inv)

  async function word() {
    setBusy(true)
    try {
      await downloadInvoiceDocx(inv!, travelName)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal membuat file Word")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-dvh bg-muted/60 print:bg-white">
      <style>{`@page { size: A4; margin: 0 } @media print { html, body { background: #fff !important } .invoice-sheet { width: 210mm !important; max-width: none !important; } }`}</style>
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-2 backdrop-blur print:hidden">
        <Button variant="ghost" size="sm" asChild><Link href={`/kantor/kloter/${inv.kloterId}`}><ArrowLeft /> Kloter</Link></Button>
        <p className="min-w-0 flex-1 truncate text-sm"><span className="font-mono font-semibold">{inv.docNo}</span> · {travelName}{inv.status === "void" && <span className="ml-2 font-medium text-destructive">Dibatalkan: {inv.voidReason}</span>}</p>
        <Button variant="outline" size="sm" onClick={word} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <FileDown />} Unduh Word</Button>
        <Button size="sm" onClick={() => window.print()}><Printer /> Cetak / Simpan PDF</Button>
      </header>
      {outdated && (
        <p className="mx-auto mt-3 max-w-[210mm] rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-sm print:hidden">
          Item atau kurs kloter sudah berubah sejak invoice ini dibuat. Invoice tetap memakai data saat dibuat — batalkan lalu buat ulang dari tab Invoice di kloter bila perlu.
        </p>
      )}
      <main className="p-4 print:p-0">
        <InvoiceSheet inv={inv} travelName={travelName} />
      </main>
      <p className="pb-6 text-center text-xs text-muted-foreground print:hidden">Saat menyimpan PDF dari dialog cetak, pilih ukuran A4, margin “None”, dan centang “Background graphics”.</p>
    </div>
  )
}
