"use client"

import * as React from "react"
import { CheckCheck, ClipboardCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, FieldTitle } from "@/components/field/field-bits"
import { useMe } from "@/components/field/use-me"
import { EmptyState } from "@/components/shared/page-header"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { ReceiptPhoto } from "@/components/shared/receipt-photo"
import { useStore } from "@/lib/store"
import { categoryName, cityName, kloterOf, personName } from "@/lib/selectors"
import { fmtDate } from "@/lib/dates"
import { formatMoney, sum } from "@/lib/money"

/** P-07: PIC mereview laporan muthowif di kloternya, per baris atau "Lanjutkan semua" (F-43). */
export default function ReviewPage() {
  const { db, actions } = useStore()
  const { person, isPic } = useMe()
  const [open, setOpen] = React.useState<string | null>(null)
  if (!person) return null
  if (!isPic) return <EmptyState title="Hanya untuk PIC" />
  const lines = db.expenses.filter((e) => e.status === "submitted" && db.persons.find((p) => p.id === e.personId)?.personType === "muthowif" && db.picAssignments.some((a) => a.kloterId === e.kloterId && a.personId === person.id))
  // v1.6: laporan muthowif tidak dibagi kedatangan/kepulangan → satu kelompok per kloter
  const keyOf = (e: (typeof lines)[0]) => `${e.kloterId}|${e.personId}`
  const groups = [...new Set(lines.map(keyOf))].map((key) => ({ key, rows: lines.filter((e) => keyOf(e) === key) }))
  return (
    <>
      <FieldTitle title="Review laporan muthowif" sub="Teruskan ke Finance atau kembalikan untuk diperbaiki." code="P-07" />
      {groups.length === 0 && <EmptyState icon={<ClipboardCheck />} title="Tidak ada laporan menunggu review" />}
      <div className="grid gap-5">
        {groups.map((g) => {
          const e0 = g.rows[0]
          return (
            <section key={g.key}>
              <div className="mb-2 flex items-end justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{personName(db, e0.personId)}</h2>
                  <p className="text-xs text-muted-foreground">{kloterOf(db, e0.kloterId)?.code} · {g.rows.length} baris · {formatMoney(sum(g.rows, (r) => r.amountSar), "SAR")}</p>
                </div>
                <ConfirmDialog title={`Lanjutkan semua (${g.rows.length}) ke Finance?`} onConfirm={() => actions.picReview(g.rows.map((r) => r.id), "continue")} trigger={<Button size="sm" className="h-10"><CheckCheck /> Lanjutkan semua</Button>} />
              </div>
              <div className="grid gap-2">
                {g.rows.map((e) => (
                  <Card key={e.id} className="grid gap-3 p-3">
                    <button type="button" className="flex items-start justify-between gap-2 text-left" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
                      <div>
                        <p className="text-sm font-medium">{categoryName(db, e.categoryId)} · {cityName(db, e.cityId)}</p>
                        <p className="text-xs text-muted-foreground">{fmtDate(e.expenseDate)} — {e.description}</p>
                        {!e.hasReceipt && <p className="text-xs text-warning-foreground dark:text-warning">Tanpa nota: {e.noReceiptReason}</p>}
                        {e.editCount ? <p className="text-xs text-warning-foreground dark:text-warning">Dikoreksi muthowif: {e.lastEditReason}</p> : null}
                      </div>
                      <span className="num font-semibold">{formatMoney(e.amountSar, "SAR", { hideCode: true })}</span>
                    </button>
                    {open === e.id && <ReceiptPhoto expense={e} className="min-h-56" />}
                    <div className="grid grid-cols-2 gap-2">
                      <ConfirmDialog title="Kembalikan ke muthowif?" reason reasonLabel="Apa yang perlu diperbaiki?" confirmLabel="Kembalikan" onConfirm={(r) => actions.picReview([e.id], "return", r)} trigger={<Button variant="outline" className="h-11">Kembalikan</Button>} />
                      <Button className="h-11" onClick={() => actions.picReview([e.id], "continue")}>Lanjutkan</Button>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}
