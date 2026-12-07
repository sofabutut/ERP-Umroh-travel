"use client"

import Link from "next/link"
import { ChevronRight, FileText, ImageOff, Pencil, Plus, Send, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, FieldTitle } from "@/components/field/field-bits"
import { useMe } from "@/components/field/use-me"
import { EmptyState } from "@/components/shared/page-header"
import { StatusBadge } from "@/components/shared/status-badge"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useStore } from "@/lib/store"
import { categoryName, cityName, expenseEditWindow, muthowifFundings, reportStatus, walletLabel } from "@/lib/selectors"
import { PHASE_LABEL, PHASES, picAccountName } from "@/lib/positions"
import { fmtDate, fmtDateShort, fmtDateTime } from "@/lib/dates"
import { formatMoney, sum } from "@/lib/money"
import type { Expense, Kloter, ReportPhase } from "@/lib/types"
import { cn } from "@/lib/utils"

/** P-06 Laporan kloter. PIC: dikelompokkan Pelaporan Kedatangan & Kepulangan, diajukan terpisah (F-42).
 *  Muthowif (v1.6): satu laporan pengeluaran per kloter, tanpa kedatangan/kepulangan.
 *  Dana PIC → muthowif otomatis jadi pengeluaran kloter, tampil di sini tanpa perlu dilaporkan. */
export default function LaporanKloterPage() {
  const { db } = useStore()
  const { person, isPic, kloters, active } = useMe()
  if (!person) return null
  // kloter yang punya pengeluaran saya + kloter aktif tempat saya ditugaskan
  const list = kloters.filter((k) => active.some((a) => a.id === k.id) || db.expenses.some((e) => e.kloterId === k.id && e.personId === person.id))
  return (
    <>
      <FieldTitle title="Laporan kloter" sub={isPic ? "Pelaporan kedatangan & kepulangan diajukan terpisah. Laporan PIC langsung ke Finance." : "Satu laporan pengeluaran per kloter. Direview PIC dulu, lalu Finance (BR-49)."} code="P-06" />
      {list.length === 0 && <EmptyState icon={<FileText />} title="Belum ada kloter atau pengeluaran untuk dilaporkan" />}
      <div className="grid gap-4">
        {list.map((k) => {
          const mine = db.expenses.filter((e) => e.kloterId === k.id && e.personId === person.id && e.status !== "cancelled")
          const fund = isPic ? muthowifFundings(db, { kloterId: k.id, fromPersonId: person.id }) : []
          const win = expenseEditWindow(db, k.id)
          return (
            <Card key={k.id} className="grid gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-2 font-semibold"><span className="font-mono">{k.code}</span><StatusBadge status={k.status} /></p>
                  <p className="text-xs text-muted-foreground">{k.label ? `${k.label} · ` : ""}{fmtDate(k.arrivalDate)} – {fmtDate(k.returnDate)}{k.settlementDueDate && k.status === "returned" ? ` · batas laporan ${fmtDate(k.settlementDueDate)}` : ""}</p>
                </div>
                <div className="text-right"><p className="text-xs text-muted-foreground">Total</p><p className="num font-semibold">{formatMoney(sum(mine, (e) => e.amountSar).plus(sum(fund.filter((t) => t.status === "confirmed"), (t) => t.amountSar)), "SAR")}</p></div>
              </div>
              {win.lockDate && <p className={cn("rounded-lg px-3 py-1.5 text-xs", win.locked ? "bg-muted text-muted-foreground" : "bg-info/10")}>{win.locked ? `Masa koreksi berakhir ${fmtDate(win.lockDate)}.` : `Laporan yang sudah diajukan/disetujui masih bisa dikoreksi sampai ${fmtDate(win.lockDate)} (H+3 kepulangan).`}</p>}
              {isPic ? PHASES.map((ph) => <PhaseBlock key={ph} k={k} phase={ph} personId={person.id} canAdd={active.some((a) => a.id === k.id)} />) : <PhaseBlock k={k} personId={person.id} canAdd={active.some((a) => a.id === k.id)} />}
              {fund.length > 0 && <FundingBlock rows={fund} />}
            </Card>
          )
        })}
      </div>
      {list.length > 0 && (
        <Button asChild variant="outline" className="mt-4 h-11 w-full"><Link href="/lapangan/pengeluaran/baru"><Plus /> Tambah pengeluaran</Link></Button>
      )}
    </>
  )
}

/** Dana yang dikirim PIC ke muthowif: langsung biaya kloter (kategori Dana Operasional Muthowif). */
function FundingBlock({ rows }: { rows: ReturnType<typeof muthowifFundings> }) {
  const { db } = useStore()
  return (
    <section className="grid gap-2 rounded-xl border border-dashed p-3" aria-label="Dana operasional muthowif">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Transfer lama ke muthowif</h3>
        <span className="num text-sm font-semibold">{formatMoney(sum(rows.filter((t) => t.status === "confirmed"), (t) => t.amountSar), "SAR")}</span>
      </div>
      <p className="text-xs text-muted-foreground">Arsip sistem lama (sebelum v1.9). Sekarang uang cash ke muthowif dicatat sebagai pengeluaran kategori “Dana ke Muthowif”.</p>
      <ul className="divide-y rounded-xl border">
        {rows.map((t) => (
          <li key={t.id} className="flex min-h-12 items-center gap-3 px-3 py-2">
            <UserRound className="size-4 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{walletLabel(db, t.toWalletId)} <span className="font-normal text-muted-foreground">· {fmtDateShort((t.respondedAt ?? t.requestedAt).slice(0, 10))}</span></p>
              <p className="truncate text-xs text-muted-foreground">{t.docNo}{t.note ? ` · ${t.note}` : ""}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="num text-sm font-semibold">{formatMoney(t.amountSar, "SAR", { hideCode: true })}</span>
              <StatusBadge status={t.status} label={t.status === "confirmed" ? "Otomatis tercatat" : undefined} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function PhaseBlock({ k, phase, personId, canAdd }: { k: Kloter; phase?: ReportPhase; personId: string; canAdd: boolean }) {
  const { db, actions } = useStore()
  const inPhase = (p?: ReportPhase) => !phase || (p ?? "arrival") === phase
  const mine = db.expenses.filter((e) => e.kloterId === k.id && e.personId === personId && e.status !== "cancelled" && inPhase(e.reportPhase)).sort((a, b) => a.expenseDate.localeCompare(b.expenseDate))
  const toSubmit = mine.filter((e) => e.status === "draft" || e.status === "revision")
  const submitted = mine.filter((e) => e.status !== "draft" && e.status !== "revision")
  const reports = db.expenseReports.filter((r) => r.kloterId === k.id && r.personId === personId && inPhase(r.phase))
  const noReceipt = toSubmit.filter((e) => !e.hasReceipt).length
  // muthowif: tanpa kedatangan/kepulangan
  const label = phase ? PHASE_LABEL[phase] : null
  const title = label ? `Pelaporan ${label}` : "Laporan pengeluaran"
  const what = label ? label.toLowerCase() : "laporan"
  return (
    <section className="grid gap-3 rounded-xl border p-3" aria-label={title}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="num text-sm font-semibold">{formatMoney(sum(mine, (e) => e.amountSar), "SAR")}</span>
      </div>
      <div className="grid grid-cols-4 gap-2 text-center text-xs">
        <Stat label="Draft" v={mine.filter((e) => e.status === "draft").length} />
        <Stat label="Revisi" v={mine.filter((e) => e.status === "revision").length} warn />
        <Stat label="Diproses" v={mine.filter((e) => e.status === "submitted" || e.status === "reviewed").length} />
        <Stat label="Disetujui" v={mine.filter((e) => e.status === "approved").length} />
      </div>

      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">Belum diajukan — periksa sebelum kirim ({toSubmit.length})</p>
        {toSubmit.length === 0 ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Tidak ada draft{label ? ` ${what}` : ""}.{" "}
            {canAdd && <Link href="/lapangan/pengeluaran/baru" className="font-medium text-info">Tambah pengeluaran</Link>}
          </p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {toSubmit.map((e) => <Row key={e.id} e={e} editable />)}
            <li className="flex items-center justify-between px-3 py-2 text-sm font-semibold"><span>Subtotal diajukan</span><span className="num">{formatMoney(sum(toSubmit, (e) => e.amountSar), "SAR")}</span></li>
          </ul>
        )}
      </div>

      {toSubmit.length > 0 && (
        <ConfirmDialog
          title={label ? `Ajukan pelaporan ${what} ${k.code}?` : `Ajukan laporan pengeluaran ${k.code}?`}
          description={`${toSubmit.length} pengeluaran, total ${formatMoney(sum(toSubmit, (e) => e.amountSar), "SAR")}${noReceipt ? `, ${noReceipt} baris tanpa nota` : ""}. Setelah diajukan, perubahan lewat fitur koreksi (sampai H+3 setelah jamaah pulang) atau saat dikembalikan untuk revisi.${k.status === "settled" ? " Kloter akan kembali ke status Pulang (laporan susulan)." : ""}`}
          confirmLabel={label ? `Ajukan ${what}` : "Ajukan laporan"}
          onConfirm={() => actions.submitReport(personId, k.id, phase)}
          trigger={<Button className="h-12 text-base"><Send /> Ajukan {what} ({toSubmit.length})</Button>}
        />
      )}

      {submitted.length > 0 && (
        <details className="group border-t pt-3">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Sudah diajukan ({submitted.length}) · {formatMoney(sum(submitted, (e) => e.amountSar), "SAR")}</span>
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
          </summary>
          <ul className="mt-2 divide-y rounded-xl border">
            {submitted.map((e) => <Row key={e.id} e={e} />)}
          </ul>
        </details>
      )}

      {reports.length > 0 && (
        <div className="border-t pt-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Riwayat {label ? `laporan ${what}` : "laporan"}</p>
          <ul className="grid gap-1 text-sm">
            {reports.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs">{r.docNo}</span>
                <span className="text-xs text-muted-foreground">{fmtDateTime(r.submittedAt)}</span>
                <StatusBadge status={reportStatus(db, r)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function Row({ e, editable }: { e: Expense; editable?: boolean }) {
  const { db } = useStore()
  const who = e.picPosition ? picAccountName(db.persons.find((p) => p.id === e.personId)?.fullName ?? "", e.picPosition) : null
  return (
    <li>
      <Link href={`/lapangan/pengeluaran/${e.id}`} className={cn("flex min-h-14 items-center gap-3 px-3 py-2", e.status === "revision" && "bg-warning/10")}>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{categoryName(db, e.categoryId)} <span className="font-normal text-muted-foreground">· {cityName(db, e.cityId)} · {fmtDateShort(e.expenseDate)}</span></p>
          {e.editCount ? <p className="text-xs text-warning-foreground dark:text-warning">Dikoreksi: {e.lastEditReason}</p> : null}
          <p className="truncate text-xs text-muted-foreground">{who ? `${who} · ` : ""}{e.description}</p>
          {!e.hasReceipt && <p className="flex items-center gap-1 text-xs text-warning-foreground dark:text-warning"><ImageOff className="size-3" /> Tanpa nota: {e.noReceiptReason}</p>}
          {e.status === "revision" && e.decisionNote && <p className="text-xs font-medium text-warning-foreground dark:text-warning">Catatan {e.returnedBy === "pic" ? "PIC" : "Finance"}: {e.decisionNote}</p>}
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="num text-sm font-semibold">{formatMoney(e.amountSar, "SAR", { hideCode: true })}</span>
          <StatusBadge status={e.status} />
        </div>
        {editable ? <Pencil className="size-4 text-muted-foreground" aria-label="Ubah" /> : <ChevronRight className="size-4 text-muted-foreground" aria-hidden />}
      </Link>
    </li>
  )
}

function Stat({ label, v, warn }: { label: string; v: number; warn?: boolean }) {
  return (
    <div className={`rounded-xl bg-muted py-2 ${warn && v > 0 ? "bg-warning/15" : ""}`}>
      <p className="num text-lg font-semibold">{v}</p>
      <p className="text-muted-foreground">{label}</p>
    </div>
  )
}
