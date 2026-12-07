"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"
import { CircleAlert, Eye, FileDown, FilePlus2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { EmptyState, Section } from "@/components/shared/page-header"
import { Field } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { kloterOf, travelOf } from "@/lib/selectors"
import { buildInvoiceContent, downloadInvoiceDocx, invoiceOutdated } from "@/lib/invoice"
import { missingKloterTimes } from "@/lib/sales"
import { formatMoney, formatNumber } from "@/lib/money"
import { fmtDate } from "@/lib/dates"
import type { Invoice } from "@/lib/types"

/** Tombol unduh Word dari template asli. */
export function InvoiceWordButton({ inv, size = "sm" }: { inv: Invoice; size?: "sm" | "icon-sm" }) {
  const { db } = useStore()
  const [busy, setBusy] = React.useState(false)
  async function go() {
    setBusy(true)
    try {
      await downloadInvoiceDocx(inv, travelOf(db, inv.travelId)?.name ?? "—")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal membuat file Word")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size={size} variant="outline" onClick={go} disabled={busy} aria-label="Unduh Word">
      {busy ? <Loader2 className="animate-spin" /> : <FileDown />}
      {size === "sm" && "Word"}
    </Button>
  )
}

export function InvoiceActions({ inv }: { inv: Invoice }) {
  const { user, actions } = useStore()
  return (
    <div className="flex flex-wrap justify-end gap-1">
      <Button size="sm" variant="outline" asChild>
        <Link href={`/cetak/invoice/${inv.id}`} target="_blank"><Eye /> Lihat / PDF</Link>
      </Button>
      <InvoiceWordButton inv={inv} />
      {inv.status === "issued" && can(user, "receipt.write") && (
        <ConfirmDialog
          title={`Batalkan invoice ${inv.docNo}?`}
          description="Invoice ditandai BATAL dan tidak bisa diaktifkan lagi. Setelah itu Anda bisa membuat invoice baru untuk kloter ini. Tidak ada jurnal yang berubah — invoice hanya dokumen penagihan."
          reason
          reasonLabel="Alasan pembatalan"
          destructive
          confirmLabel="Batalkan invoice"
          onConfirm={(r) => actions.voidInvoice(inv.id, r ?? "")}
          trigger={<Button size="sm" variant="ghost" className="text-destructive">Batalkan</Button>}
        />
      )}
    </div>
  )
}

/** Tab Invoice di detail kloter. */
export function KloterInvoiceTab({ kloterId }: { kloterId: string }) {
  const { db, user } = useStore()
  const k = kloterOf(db, kloterId)!
  const invoices = (db.invoices ?? []).filter((x) => x.kloterId === kloterId)
  const active = invoices.find((x) => x.status === "issued")
  const write = can(user, "receipt.write")
  return (
    <div className="grid gap-4">
      <Section
        title="Invoice ke travel"
        description="Dibuat otomatis dari item penjualan kloter memakai template Word kantor (CONTOH INVOICE 4BROTHERS). Invoice hanya dokumen penagihan — tidak membuat jurnal; pembayaran tetap dicatat di Penerimaan Travel."
        actions={write && !active && k.status !== "cancelled" && <CreateInvoiceDialog kloterId={kloterId} />}
      >
        {invoices.length === 0 ? (
          <EmptyState title="Belum ada invoice" description={write ? "Klik “Buat invoice” — nomor, item, kurs, dan total terisi otomatis dari data kloter." : "Finance belum membuat invoice untuk kloter ini."} />
        ) : (
          <ul className="divide-y">
            {invoices.map((inv) => (
              <li key={inv.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono font-semibold">{inv.docNo}</span>
                    <StatusBadge status={inv.status === "issued" ? "active" : "cancelled"} label={inv.status === "issued" ? "Terbit" : "Batal"} />
                    <span className="text-muted-foreground">{fmtDate(inv.invoiceDate)} · {inv.createdBy}</span>
                  </p>
                  <p className="mt-0.5 text-sm">
                    <Money value={inv.totalUsd} currency="USD" className="font-semibold" />
                    <span className="text-xs text-muted-foreground"> · {inv.lines.length} item{inv.totalSar !== "0.00" ? ` · termasuk ${formatMoney(inv.totalSar, "SAR")} ÷ ${formatNumber(inv.sarPerUsd)}` : ""}</span>
                  </p>
                  {inv.status === "void" && <p className="text-xs text-destructive">Dibatalkan {inv.voidedBy}: {inv.voidReason}</p>}
                  {inv.status === "issued" && invoiceOutdated(db, inv) && (
                    <p className="flex items-center gap-1 text-xs text-warning-foreground dark:text-warning"><CircleAlert className="size-3.5" /> Item/kurs kloter sudah berubah sejak invoice dibuat — batalkan lalu buat ulang bila perlu.</p>
                  )}
                </div>
                <InvoiceActions inv={inv} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

function CreateInvoiceDialog({ kloterId }: { kloterId: string }) {
  const { db, actions } = useStore()
  const [open, setOpen] = React.useState(false)
  const [date, setDate] = React.useState(db.today)
  const k = kloterOf(db, kloterId)!
  const c = buildInvoiceContent(db, k)
  const missing = missingKloterTimes(k)
  const travel = travelOf(db, k.travelId)
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setDate(db.today) }}>
      <DialogTrigger asChild><Button size="sm"><FilePlus2 /> Buat invoice</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Buat invoice {k.code}</DialogTitle>
          <DialogDescription>Kepada {travel?.name}. Nomor invoice dibuat otomatis (YY-MM/{travel?.code}/urut).</DialogDescription>
        </DialogHeader>
        <Field label="Tanggal invoice" required><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <dl className="grid gap-1.5 rounded-lg bg-muted/60 p-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Item USD</dt><dd><Money value={c.totalUsdItems} currency="USD" /></dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Item SAR</dt><dd><Money value={c.totalSar} currency="SAR" /></dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Kurs (1 USD =)</dt><dd className="num">{formatNumber(c.sarPerUsd)} SAR</dd></div>
          <div className="flex justify-between border-t pt-1.5 font-semibold"><dt>Total</dt><dd><Money value={c.totalUsd} currency="USD" /></dd></div>
        </dl>
        {c.lines.length === 0 && <p className="text-sm text-destructive">Kloter belum punya item penjualan.</p>}
        {missing.length > 0 && <p className="text-sm text-warning-foreground dark:text-warning">Perhatian: {missing.join(" & ")} belum diisi — invoice hanya menampilkan tanggal. Lengkapi dulu di “Ubah kloter” bila perlu.</p>}
        <DialogFooter>
          <Button
            disabled={!c.lines.length || !date}
            onClick={() => {
              const r = actions.createInvoice(kloterId, date)
              if (r.ok) {
                setOpen(false)
                if (r.id) window.open(`/cetak/invoice/${r.id}`, "_blank")
              }
            }}
          >
            Buat & lihat invoice
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
