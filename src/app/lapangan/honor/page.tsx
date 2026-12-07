"use client"

import Link from "next/link"
import { HandCoins } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, FieldTitle } from "@/components/field/field-bits"
import { useMe } from "@/components/field/use-me"
import { EmptyState } from "@/components/shared/page-header"
import { StatusBadge } from "@/components/shared/status-badge"
import { useStore } from "@/lib/store"
import { muthowifHonorLedger, muthowifOps, sweepBlockers } from "@/lib/selectors"
import { Money } from "@/components/shared/money"
import { D, formatMoney, formatNumber } from "@/lib/money"
import { fmtDate } from "@/lib/dates"

/** P-08 (PIC): dihapus sejak v1.8 — fee PIC = pengeluaran kategori "Fee PIC".
 *  M-07 (muthowif, v1.5): dompet honor = sisa dompet operasional tiap kloter + koreksi Finance. */
export default function HonorPage() {
  const { db } = useStore()
  const { person, wallet, isPic, kloters, bal } = useMe()
  if (!person || !wallet || !bal) return null

  if (!isPic) {
    const honor = muthowifHonorLedger(db, person.id)
    const mineK = kloters.filter((k) => db.muthowifAssignments.some((a) => a.kloterId === k.id && a.personId === person.id))
    return (
      <>
        <FieldTitle title="Dompet honor" sub="Honor = sisa dompet operasional tiap kloter. Masuk otomatis saat laporan kloter selesai; Finance bisa mengoreksi." code="M-07" />
        <section className="mb-4 rounded-2xl bg-primary p-5 text-primary-foreground" aria-label="Saldo dompet honor">
          <p className="text-sm opacity-80">Saldo dompet honor</p>
          <p className="num mt-1 text-4xl font-bold tracking-tight">{formatMoney(honor.balance, "SAR")}</p>
        </section>
        {mineK.length === 0 && <EmptyState icon={<HandCoins />} title="Belum ada penugasan" />}
        <div className="grid gap-3">
          {mineK.map((k) => {
            const ops = muthowifOps(db, person.id, k.id)
            const rows = honor.rows.filter((r) => r.kloterId === k.id)
            const total = rows.reduce((a, r) => a.plus(r.amount), D(0))
            const blockers = sweepBlockers(db, person.id, k.id)
            return (
              <Card key={k.id} className="grid gap-2">
                <div className="flex items-center justify-between"><span className="font-mono text-sm font-semibold">{k.code}</span><StatusBadge status={k.status} /></div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <Box label="Dana diterima" v={formatNumber(ops.received)} />
                  <Box label="Terpakai" v={formatNumber(ops.spent.plus(ops.returned))} />
                  <Box label={ops.sweep ? "Honor" : "Sisa berjalan"} v={formatNumber(ops.sweep ? total : ops.balance)} strong />
                </div>
                {!ops.sweep && <p className="text-xs text-muted-foreground">Belum ditutup: {blockers.join(", ") || "menunggu proses"}.</p>}
                {rows.map((r) => (
                  <div key={r.key} className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
                    <span className="min-w-0">{r.kind === "sweep" ? "Sisa operasional" : r.description}<span className="block text-xs text-muted-foreground">{fmtDate(r.date)} · {r.docNo}</span></span>
                    <Money value={r.amount} currency="SAR" hideCode signed className="font-medium" />
                  </div>
                ))}
              </Card>
            )
          })}
        </div>
      </>
    )
  }

  // v1.8: honor PIC dihapus — fee PIC dicatat sendiri sebagai pengeluaran kategori "Fee PIC" di laporan kloter.
  return (
    <>
      <FieldTitle title="Honor" code="P-08" />
      <EmptyState
        icon={<HandCoins />}
        title="Ambil honor PIC sudah tidak dipakai"
        description="Fee PIC sekarang dicatat sebagai pengeluaran kloter dengan kategori “Fee PIC” (PIC Airport & PIC Hotel). PIC Snack dan PIC Catering tidak memakai fee."
        action={<Button asChild className="h-11"><Link href="/lapangan/pengeluaran/baru">Tambah pengeluaran</Link></Button>}
      />
    </>
  )
}

function Box({ label, v, strong }: { label: string; v: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl py-2 ${strong ? "bg-primary/5 ring-1 ring-primary/20" : "bg-muted"}`}>
      <p className={`num text-sm ${strong ? "font-bold" : "font-medium"}`}>{v}</p>
      <p className="text-muted-foreground">{label}</p>
    </div>
  )
}
