"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import { Lock, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FieldTitle, Card } from "@/components/field/field-bits"
import { ExpenseForm } from "@/components/field/expense-form"
import { EmptyState } from "@/components/shared/page-header"
import { PhaseBadge, StatusBadge } from "@/components/shared/status-badge"
import { ReceiptPhoto } from "@/components/shared/receipt-photo"
import { useStore } from "@/lib/store"
import { categoryName, cityName, expenseEditWindow, kloterOf, POST_SUBMIT_EDITABLE } from "@/lib/selectors"
import { fmtDate, fmtDateTime } from "@/lib/dates"
import { formatMoney } from "@/lib/money"

const EVENT_LABEL = { create: "Dibuat", submit: "Diajukan", review: "Diteruskan PIC", approve: "Disetujui Finance", revision: "Dikembalikan", disallow: "Tidak diakui", resubmit: "Diajukan ulang", cancel: "Dibatalkan", update: "Diubah", edit: "Dikoreksi" } as const

export default function UbahPengeluaranPage() {
  const { id } = useParams<{ id: string }>()
  const { db, user } = useStore()
  const [correcting, setCorrecting] = React.useState(false)
  const e = db.expenses.find((x) => x.id === id)
  // F-04: data milik orang lain = 404
  if (!e || e.personId !== user?.personId) return <EmptyState title="Pengeluaran tidak ditemukan" />
  const editable = e.status === "draft" || e.status === "revision"
  // v1.6: yang sudah diajukan / disetujui masih bisa dikoreksi sampai H+3 setelah kepulangan
  const win = expenseEditWindow(db, e.kloterId)
  const canCorrect = POST_SUBMIT_EDITABLE.includes(e.status) && !win.locked
  const events = db.expenseEvents.filter((x) => x.expenseId === e.id)
  return (
    <>
      <FieldTitle title={editable ? "Ubah pengeluaran" : correcting ? "Koreksi pengeluaran" : "Detail pengeluaran"} back="/lapangan/pengeluaran" sub={e.docNo} code="P-04" />
      {editable || (correcting && canCorrect) ? (
        <ExpenseForm key={`${e.id}-${e.editCount ?? 0}`} expense={e} onDone={() => setCorrecting(false)} />
      ) : (
        <div className="grid gap-4">
          <Card className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="num text-3xl font-bold">{formatMoney(e.amountSar, "SAR")}</span>
              <span className="flex flex-wrap justify-end gap-1">{e.editCount ? <StatusBadge status="edited" /> : null}<StatusBadge status={e.status} /></span>
            </div>
            <p className="flex flex-wrap items-center gap-1.5 text-sm">{categoryName(db, e.categoryId)} · {cityName(db, e.cityId)} · {kloterOf(db, e.kloterId)?.code} <PhaseBadge phase={e.reportPhase} prefix /></p>
            <p className="text-sm text-muted-foreground">{fmtDate(e.expenseDate)} — {e.description}</p>
            {e.decisionNote && <p className="rounded-lg bg-muted px-3 py-2 text-sm">Catatan: {e.decisionNote}</p>}
            {e.lastEditReason && <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm">Koreksi terakhir oleh {e.lastEditedBy}: {e.lastEditReason}</p>}
          </Card>
          {POST_SUBMIT_EDITABLE.includes(e.status) && (
            canCorrect ? (
              <Card className="grid gap-2">
                <p className="text-sm text-muted-foreground">Ada salah input atau angka janggal? Koreksi masih dibuka{win.lockDate ? ` sampai ${fmtDate(win.lockDate)}` : " sampai H+3 setelah jamaah pulang"}. Baris yang dikoreksi perlu disetujui ulang.</p>
                <Button variant="outline" className="h-11" onClick={() => setCorrecting(true)}><Pencil /> Koreksi pengeluaran</Button>
              </Card>
            ) : (
              <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground"><Lock className="size-4" /> Masa koreksi sudah berakhir{win.lockDate ? ` (${fmtDate(win.lockDate)}, H+3 kepulangan)` : ""}.</p>
            )
          )}
          <ReceiptPhoto expense={e} />
          <Card>
            <p className="mb-2 text-sm font-semibold">Riwayat</p>
            <ol className="grid gap-2 text-sm">
              {events.map((ev) => (
                <li key={ev.id} className="grid gap-0.5">
                  <div className="flex justify-between gap-2"><span>{EVENT_LABEL[ev.action]} · {ev.actor}</span><span className="text-xs text-muted-foreground">{fmtDateTime(ev.at)}</span></div>
                  {ev.note && <p className="text-xs text-muted-foreground">{ev.note}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </>
  )
}
