"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Check, Keyboard, RotateCcw, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/office/kbd"
import { EmptyState, PageHeader, Section } from "@/components/shared/page-header"
import { PhaseBadge, StatusBadge } from "@/components/shared/status-badge"
import { EditExpenseDialog } from "@/components/office/edit-expense-dialog"
import { Money } from "@/components/shared/money"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { ReceiptPhoto } from "@/components/shared/receipt-photo"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { categoryName, cityName, isMuthowif, kloterOf, personName, reportStatus } from "@/lib/selectors"
import { safeRate } from "@/lib/accounting"
import { D, formatMoney, sum } from "@/lib/money"
import { fmtDate, fmtDateTime } from "@/lib/dates"
import { cn } from "@/lib/utils"
import { PHASE_LABEL, picAccountName } from "@/lib/positions"
import type { ReportPhase } from "@/lib/types"

/** F-A02: kiri daftar baris, kanan foto nota besar. Pintasan: A setujui, R revisi, D tidak diakui, ↑/↓ pindah baris. */
export default function ApprovalDetailPage() {
  const { reportId } = useParams<{ reportId: string }>()
  const { db, user, actions } = useStore()
  const report = db.expenseReports.find((r) => r.id === reportId)
  const lines = db.expenses.filter((e) => e.reportId === reportId && e.status !== "cancelled")
  const [idx, setIdx] = React.useState(0)
  const [dialog, setDialog] = React.useState<null | "revision" | "disallow">(null)
  const [photo, setPhoto] = React.useState(0)
  const current = lines[Math.min(idx, lines.length - 1)]
  const canAct = (e: (typeof lines)[0] | undefined) => !!e && can(user, "expense.approve") && (e.status === "reviewed" || (e.status === "submitted" && !isMuthowif(db, e.personId)))

  React.useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (dialog || (ev.target as HTMLElement)?.closest("input,textarea,[role=dialog],[role=alertdialog]")) return
      if (ev.key === "ArrowDown" || ev.key === "ArrowRight") {
        setIdx((i) => Math.min(i + 1, lines.length - 1))
        setPhoto(0)
        ev.preventDefault()
      } else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") {
        setIdx((i) => Math.max(i - 1, 0))
        setPhoto(0)
        ev.preventDefault()
      } else if (!canAct(current)) return
      else if (ev.key.toLowerCase() === "a") {
        if (actions.financeDecide([current.id], "approve").ok) setIdx((i) => Math.min(i + 1, lines.length - 1))
      } else if (ev.key.toLowerCase() === "r") setDialog("revision")
      else if (ev.key.toLowerCase() === "d") setDialog("disallow")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  if (!report || !lines.length) return <EmptyState title="Laporan tidak ditemukan" action={<Button asChild variant="outline"><Link href="/kantor/approval">Kembali</Link></Button>} />
  const k = kloterOf(db, report.kloterId)!
  const remaining = lines.filter((l) => canAct(l))
  const phases = [...new Set(lines.map((l) => l.reportPhase).filter(Boolean))] as ReportPhase[]
  const muth = isMuthowif(db, report.personId)
  const rate = current ? safeRate(db, "SAR", current.expenseDate) : null

  return (
    <>
      <Link href="/kantor/approval" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Antrian approval</Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2">Laporan {report.docNo} <StatusBadge status={reportStatus(db, report)} /></span>}
        description={`${personName(db, report.personId)} (${muth ? "muthowif" : "PIC"}) · ${k.code} · ${phases.length ? "Pelaporan " + phases.map((p) => PHASE_LABEL[p].toLowerCase()).join(" & ") : "Laporan pengeluaran (tanpa kedatangan/kepulangan)"} · diajukan ${fmtDateTime(report.submittedAt)}${[...new Set(lines.map((l) => l.picPosition).filter(Boolean))].length ? " · " + [...new Set(lines.map((l) => l.picPosition).filter(Boolean))].map((p) => picAccountName(personName(db, report.personId), p)).join(", ") : ""}`}
        code="F-A02"
        actions={
          remaining.length > 0 && (
            <ConfirmDialog
              title={`Setujui ${remaining.length} baris tersisa?`}
              description={`Total ${formatMoney(sum(remaining, (l) => l.amountSar), "SAR")}. Jurnal dibuat dengan tanggal masing-masing pengeluaran (BR-51).`}
              onConfirm={() => actions.financeDecide(remaining.map((l) => l.id), "approve")}
              trigger={<Button><Check /> Setujui semua yang tersisa</Button>}
            />
          )
        }
      />
      <p className="mb-3 hidden items-center gap-2 text-xs text-muted-foreground md:flex">
        <Keyboard className="size-3.5" /> Pintasan: <Kbd>A</Kbd> setujui · <Kbd>R</Kbd> revisi · <Kbd>D</Kbd> tidak diakui · <Kbd>↑</Kbd><Kbd>↓</Kbd> baris
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Section title={`${lines.length} baris · ${formatMoney(sum(lines, (l) => l.amountSar), "SAR")}`}>
          <ul role="listbox" aria-label="Baris pengeluaran" className="divide-y">
            {lines.map((e, i) => (
              <li key={e.id} role="option" aria-selected={i === idx}>
                <button onClick={() => { setIdx(i); setPhoto(0) }} className={cn("flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/50", i === idx && "bg-muted ring-2 ring-ring/40 ring-inset")}>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">{categoryName(db, e.categoryId)} <span className="font-normal text-muted-foreground">· {cityName(db, e.cityId)}</span><PhaseBadge phase={e.reportPhase} /></p>
                    <p className="truncate text-xs text-muted-foreground">{fmtDate(e.expenseDate)} · {e.description}</p>
                    {e.decisionNote && <p className="mt-1 text-xs text-warning-foreground dark:text-warning">Catatan: {e.decisionNote}</p>}
                    {e.editCount ? <p className="mt-1 text-xs text-warning-foreground dark:text-warning">Dikoreksi {e.lastEditedBy}: {e.lastEditReason}</p> : null}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Money value={e.amountSar} currency="SAR" className="text-sm font-semibold" />
                    <div className="flex gap-1">{!e.hasReceipt && <StatusBadge status="revision" label="Tanpa nota" />}<StatusBadge status={e.status} /></div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Section>
        {current && (
          <div className="grid h-fit gap-4 lg:sticky lg:top-20">
            <Section title={<span className="font-mono">{current.docNo}</span>} actions={<div className="flex items-center gap-2"><EditExpenseDialog expense={current} size="button" />{current.editCount ? <StatusBadge status="edited" /> : null}<StatusBadge status={current.status} /></div>}>
              <div className="grid gap-3 p-4">
                <ReceiptPhoto expense={current} index={photo} vendor={db.vendors.find((v) => v.id === current.vendorId)?.name} className="min-h-72" />
                {current.photoCount > 1 && (
                  <div className="flex gap-1">
                    {Array.from({ length: current.photoCount }, (_, i) => (
                      <Button key={i} size="xs" variant={i === photo ? "default" : "outline"} onClick={() => setPhoto(i)}>Foto {i + 1}</Button>
                    ))}
                  </div>
                )}
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Jumlah</dt><dd className="font-semibold"><Money value={current.amountSar} currency="SAR" /></dd></div>
                  <div><dt className="text-xs text-muted-foreground">Nilai USD (kurs BI {fmtDate(current.expenseDate)})</dt><dd>{rate ? formatMoney(D(current.amountSar).times(D(rate)), "USD") : <span className="text-destructive">Kurs belum ada</span>}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Kategori</dt><dd>{categoryName(db, current.categoryId)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Kota</dt><dd>{cityName(db, current.cityId)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Pelaporan</dt><dd>{current.reportPhase ? PHASE_LABEL[current.reportPhase] : "— (muthowif)"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Posisi</dt><dd>{current.picPosition ? picAccountName(personName(db, current.personId), current.picPosition) : "—"}</dd></div>
                  <div className="col-span-2"><dt className="text-xs text-muted-foreground">Keterangan</dt><dd>{current.description}</dd></div>
                  {current.reviewedBy && <div className="col-span-2"><dt className="text-xs text-muted-foreground">Review PIC</dt><dd>{current.reviewedBy}</dd></div>}
                  {current.editCount ? <div className="col-span-2"><dt className="text-xs text-muted-foreground">Koreksi terakhir ({current.editCount}×)</dt><dd>{current.lastEditedBy} · {fmtDateTime(current.lastEditedAt!)} — {current.lastEditReason}</dd></div> : null}
                </dl>
              </div>
              {canAct(current) && (
                <div className="flex flex-wrap gap-2 border-t p-4">
                  <Button onClick={() => { if (actions.financeDecide([current.id], "approve").ok) setIdx((i) => Math.min(i + 1, lines.length - 1)) }}><Check /> Setujui <Kbd className="ml-1 bg-primary-foreground/15 text-primary-foreground">A</Kbd></Button>
                  <Button variant="outline" onClick={() => setDialog("revision")}><RotateCcw /> Revisi <Kbd className="ml-1">R</Kbd></Button>
                  <Button variant="destructive" onClick={() => setDialog("disallow")}><X /> Tidak diakui <Kbd className="ml-1">D</Kbd></Button>
                </div>
              )}
            </Section>
          </div>
        )}
      </div>
      {current && (
        <>
          <ConfirmDialog open={dialog === "revision"} onOpenChange={(o) => !o && setDialog(null)} title={`Kembalikan ${current.docNo} untuk revisi?`} description="Pembuat bisa memperbaiki lalu mengajukan ulang." reason reasonLabel="Catatan untuk pembuat" confirmLabel="Kembalikan" onConfirm={(r) => { const res = actions.financeDecide([current.id], "revision", r); if (res.ok) setDialog(null); return res }} />
          <ConfirmDialog open={dialog === "disallow"} onOpenChange={(o) => !o && setDialog(null)} title={`Tandai ${current.docNo} tidak diakui?`} description={`${formatMoney(current.amountSar, "SAR")} tidak menjadi biaya perusahaan dan tetap menjadi tanggungan ${personName(db, current.personId)} di dompetnya (BR-50a).`} reason destructive confirmLabel="Tidak diakui" onConfirm={(r) => { const res = actions.financeDecide([current.id], "disallow", r); if (res.ok) setDialog(null); return res }} />
        </>
      )}
    </>
  )
}
