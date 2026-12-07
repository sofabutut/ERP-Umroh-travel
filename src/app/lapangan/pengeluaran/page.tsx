"use client"

import Link from "next/link"
import { ChevronRight, ImageOff, Plus, ReceiptText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, FieldTitle } from "@/components/field/field-bits"
import { useMe } from "@/components/field/use-me"
import { EmptyState } from "@/components/shared/page-header"
import { PhaseBadge, StatusBadge } from "@/components/shared/status-badge"
import { useStore } from "@/lib/store"
import { categoryName, muthowifFundings } from "@/lib/selectors"
import { fmtDateShort } from "@/lib/dates"
import { formatMoney, sum } from "@/lib/money"
import { cn } from "@/lib/utils"

/** P-05 / M-04: dikelompokkan per kloter, total per kategori, revisi disorot kuning. */
export default function PengeluaranSayaPage() {
  const { db } = useStore()
  const { person, isPic } = useMe()
  if (!person) return null
  const mine = db.expenses.filter((e) => e.personId === person.id && e.status !== "cancelled").sort((a, b) => b.expenseDate.localeCompare(a.expenseDate))
  const byKloter = [...new Set(mine.map((e) => e.kloterId))].map((kid) => ({ k: db.kloters.find((x) => x.id === kid)!, rows: mine.filter((e) => e.kloterId === kid) })).sort((a, b) => b.k.arrivalDate.localeCompare(a.k.arrivalDate))
  return (
    <>
      <FieldTitle title="Pengeluaran saya" code="P-05" />
      {mine.length === 0 && <EmptyState icon={<ReceiptText />} title="Belum ada pengeluaran" action={<Button asChild className="h-11"><Link href="/lapangan/pengeluaran/baru"><Plus /> Tambah pengeluaran</Link></Button>} />}
      <div className="grid gap-5">
        {byKloter.map(({ k, rows }) => {
          const cats = [...new Set(rows.map((r) => r.categoryId))].map((c) => ({ c, t: sum(rows.filter((r) => r.categoryId === c), (r) => r.amountSar) }))
          const drafts = rows.filter((r) => r.status === "draft" || r.status === "revision").length
          // dana PIC → muthowif: otomatis pengeluaran kloter, tidak perlu dilaporkan
          const fund = isPic ? muthowifFundings(db, { kloterId: k.id, fromPersonId: person.id, includePending: false }) : []
          return (
            <section key={k.id}>
              <div className="mb-2 flex items-end justify-between">
                <div>
                  <h2 className="flex items-center gap-2 font-semibold"><span className="font-mono text-sm">{k.code}</span><StatusBadge status={k.status} /></h2>
                  <p className="text-xs text-muted-foreground">Total {formatMoney(sum(rows, (r) => r.amountSar), "SAR")}</p>
                </div>
                {drafts > 0 && <Link href="/lapangan/laporan" className="text-sm font-medium text-info">Ajukan ({drafts}) →</Link>}
              </div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {cats.map((c) => <span key={c.c} className="rounded-full bg-muted px-2.5 py-1 text-xs">{categoryName(db, c.c)} <b className="num">{formatMoney(c.t, "SAR", { hideCode: true })}</b></span>)}
                {fund.length > 0 && <Link href="/lapangan/laporan" className="rounded-full bg-info/10 px-2.5 py-1 text-xs">Transfer lama ke muthowif <b className="num">{formatMoney(sum(fund, (t) => t.amountSar), "SAR", { hideCode: true })}</b></Link>}
              </div>
              <Card className="divide-y p-0">
                {rows.map((e) => (
                  <Link key={e.id} href={`/lapangan/pengeluaran/${e.id}`} className={cn("flex min-h-14 items-center gap-3 px-4 py-3", e.status === "revision" && "bg-warning/10")}>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium">{categoryName(db, e.categoryId)} <span className="font-normal text-muted-foreground">· {fmtDateShort(e.expenseDate)}</span><PhaseBadge phase={e.reportPhase} className="text-[10px]" /></p>
                      <p className="truncate text-xs text-muted-foreground">{e.description}</p>
                      {e.status === "revision" && <p className="mt-0.5 text-xs font-medium text-warning-foreground dark:text-warning">{e.decisionNote}</p>}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="num text-sm font-semibold">{formatMoney(e.amountSar, "SAR", { hideCode: true })}</span>
                      <span className="flex items-center gap-1">{!e.hasReceipt && <ImageOff className="size-3.5 text-muted-foreground" aria-label="tanpa nota" />}<StatusBadge status={e.status} /></span>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </Link>
                ))}
              </Card>
            </section>
          )
        })}
      </div>
    </>
  )
}
