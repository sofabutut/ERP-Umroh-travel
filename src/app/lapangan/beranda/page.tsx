"use client"

import Link from "next/link"
import { ArrowDownToLine, ArrowRight, ChevronRight, CircleAlert, FileText, HandCoins, Inbox, Plus, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/field/field-bits"
import { useMe } from "@/components/field/use-me"
import { Money } from "@/components/shared/money"
import { StatusBadge } from "@/components/shared/status-badge"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useStore } from "@/lib/store"
import { kloterOf, muthowifHonorLedger, muthowifOps, travelOf } from "@/lib/selectors"
import { picAccountName, positionFullLabel } from "@/lib/positions"
import { fmtDate, fmtDateShort } from "@/lib/dates"
import { formatMoney, sum } from "@/lib/money"
import Decimal from "decimal.js"

/** P-01 / M-01 Beranda. PIC: satu dompet. Muthowif (v1.5): dompet operasional (per kloter) + dompet honor.
 *  SAR saja, tanpa harga jual (4.3-6). */
export default function BerandaPage() {
  const { db, actions } = useStore()
  const { person, wallet, isPic, active, kloters, bal } = useMe()
  if (!person || !wallet || !bal) return null
  const revisions = db.expenses.filter((e) => e.personId === person.id && e.status === "revision")
  const drafts = db.expenses.filter((e) => e.personId === person.id && e.status === "draft")
  const honorAck = db.honorPayments.filter((h) => h.payeePersonId === person.id && h.payeeAckStatus === "pending" && h.status === "requested")
  const toReview = isPic ? db.expenses.filter((e) => e.status === "submitted" && db.persons.find((p) => p.id === e.personId)?.personType === "muthowif" && db.picAssignments.some((a) => a.kloterId === e.kloterId && a.personId === person.id)) : []

  // ---- muthowif: dompet operasional per kloter (yang belum ditutup) & dompet honor ----
  const opsList = !isPic ? kloters.map((k) => ({ k, ops: muthowifOps(db, person.id, k.id) })).filter((x) => !x.ops.sweep && (active.some((a) => a.id === x.k.id) || !x.ops.received.isZero())) : []
  const opsTotal = opsList.reduce((a, x) => a.plus(x.ops.balance), new Decimal(0))
  const honor = !isPic ? muthowifHonorLedger(db, person.id) : null
  // akun PIC per tanggung jawab di kloter aktif, mis. "Rijal Snack"
  const myAccounts = isPic ? [...new Set(db.picAssignments.filter((a) => a.personId === person.id && active.some((k) => k.id === a.kloterId)).map((a) => a.position))] : []

  return (
    <div className="grid gap-4">
      {isPic ? (
        <section className="rounded-2xl bg-primary p-5 text-primary-foreground" aria-label="Saldo dompet">
          <p className="text-sm opacity-80">Saldo dompet</p>
          <p className="num mt-1 text-4xl font-bold tracking-tight">{formatMoney(bal.balance, "SAR")}</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-90">
            <span>Tersedia <b className="num">{formatMoney(bal.available, "SAR", { hideCode: true })}</b></span>
          </div>
          {bal.balance.isNegative() && <p className="mt-3 rounded-lg bg-white/15 px-3 py-2 text-sm">Saldo minus = Anda menalangi dengan uang pribadi. Catat dana dari kantor di menu Dana masuk saat Anda menerimanya.</p>}
          {myAccounts.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Akun tanggung jawab">
              {myAccounts.map((p) => <span key={p} className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">{picAccountName(person.fullName, p)}</span>)}
            </div>
          )}
        </section>
      ) : (
        <div className="grid gap-3">
          <section className="rounded-2xl bg-primary p-5 text-primary-foreground" aria-label="Dompet operasional">
            <p className="text-sm opacity-80">Dompet operasional</p>
            <p className="num mt-1 text-4xl font-bold tracking-tight">{formatMoney(opsTotal, "SAR")}</p>
            <p className="mt-1 text-xs opacity-80">Dana per kloter untuk pengeluaran jamaah. Sisa saat laporan selesai otomatis pindah ke dompet honor.</p>
            {opsList.length > 0 && (
              <ul className="mt-3 grid gap-1.5">
                {opsList.map(({ k, ops }) => (
                  <li key={k.id} className="rounded-lg bg-white/15 px-3 py-2 text-sm">
                    <div className="flex items-center justify-between gap-2"><span className="font-mono font-semibold">{k.code}</span><span className="num font-semibold">{formatMoney(ops.balance, "SAR", { hideCode: true })}</span></div>
                    <p className="num text-xs opacity-85">diterima {formatMoney(ops.received, "SAR", { hideCode: true })} · terpakai {formatMoney(ops.spent, "SAR", { hideCode: true })}{!ops.returned.isZero() && ` · dikembalikan ${formatMoney(ops.returned, "SAR", { hideCode: true })}`}</p>
                  </li>
                ))}
              </ul>
            )}
            {opsTotal.isNegative() && <p className="mt-3 rounded-lg bg-white/15 px-3 py-2 text-sm">Saldo minus = Anda menalangi. Kekurangannya akan memotong dompet honor saat kloter ditutup.</p>}
          </section>
          <Link href="/lapangan/honor" className="flex items-center gap-4 rounded-2xl border bg-card p-5" aria-label="Dompet honor">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted-foreground">Dompet honor</p>
              <p className="num mt-1 text-3xl font-bold tracking-tight">{formatMoney(honor!.balance, "SAR")}</p>
              {honor!.rows.length > 0 ? (
                <p className="mt-1 truncate text-xs text-muted-foreground">Terakhir: {kloterOf(db, honor!.rows.at(-1)!.kloterId)?.code} {honor!.rows.at(-1)!.amount.isNegative() ? "−" : "+"}{formatMoney(honor!.rows.at(-1)!.amount.abs(), "SAR", { hideCode: true })} ({honor!.rows.at(-1)!.kind === "sweep" ? "sisa operasional" : "koreksi Finance"})</p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">Belum ada honor. Terisi dari sisa dompet operasional tiap kloter.</p>
              )}
            </div>
            <ArrowRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <QuickLink href="/lapangan/pengeluaran/baru" icon={<Plus />} label="Pengeluaran" primary />
        <QuickLink href="/lapangan/dana-masuk" icon={<Inbox />} label="Dana masuk" />
        {isPic ? <QuickLink href="/lapangan/laporan" icon={<FileText />} label="Laporan" /> : <QuickLink href="/lapangan/honor" icon={<HandCoins />} label="Dompet honor" />}
      </div>

      {honorAck.map((h) => (
        <Card key={h.id} className="border-warning/50 bg-warning/5">
          <p className="font-semibold">Konfirmasi honor {db.kloters.find((k) => k.id === h.kloterId)?.code}</p>
          <p className="text-sm text-muted-foreground">{h.createdBy} mencatat sudah membayar honor Anda <b className="text-foreground">{formatMoney(h.amountSar, "SAR")}</b> tunai pada {fmtDate(h.paymentDate)}.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <ConfirmDialog title="Belum menerima honor?" description="Finance akan mengecek ke PIC." reason reasonLabel="Keterangan" destructive confirmLabel="Kirim" onConfirm={(r) => actions.ackHonor(h.id, false, r)} trigger={<Button variant="outline" className="h-11">Belum terima</Button>} />
            <ConfirmDialog title={`Sudah terima ${formatMoney(h.amountSar, "SAR")}?`} onConfirm={() => actions.ackHonor(h.id, true)} trigger={<Button className="h-11">Sudah terima</Button>} />
          </div>
        </Card>
      ))}

      {(revisions.length > 0 || toReview.length > 0 || drafts.length > 0) && (
        <div className="grid gap-2">
          {revisions.length > 0 && <Alert href="/lapangan/pengeluaran" tone="warning" text={`${revisions.length} pengeluaran perlu diperbaiki`} />}
          {toReview.length > 0 && <Alert href="/lapangan/review" tone="info" text={`${toReview.length} pengeluaran muthowif menunggu review Anda`} />}
          {drafts.length > 0 && <Alert href="/lapangan/laporan" tone="muted" text={`${drafts.length} pengeluaran draft belum diajukan`} />}
        </div>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold">Kloter aktif</h2>
        {active.length === 0 && <p className="text-sm text-muted-foreground">Tidak ada kloter aktif.</p>}
        <ul className="grid gap-2">
          {active.map((k) => {
            const assigns = db.picAssignments.filter((a) => a.kloterId === k.id && a.personId === person.id)
            const mth = db.muthowifAssignments.find((a) => a.kloterId === k.id && a.personId === person.id)
            const due = k.status === "returned" && k.settlementDueDate
            return (
              <li key={k.id}>
                <Card className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-semibold"><span className="font-mono">{k.code}</span><StatusBadge status={k.status} /></p>
                    <p className="truncate text-xs text-muted-foreground">{travelOf(db, k.travelId)?.code} · {fmtDateShort(k.arrivalDate)} – {fmtDate(k.returnDate)} · {k.pax} pax</p>
                    {isPic ? (
                      <ul className="mt-1 grid gap-0.5 text-xs">
                        {assigns.map((a) => <li key={a.id}><b>{picAccountName(person.fullName, a.position)}</b> <span className="text-muted-foreground">· {positionFullLabel(db, a.position)} · {fmtDateShort(a.startDate)}–{fmtDateShort(a.endDate)}</span></li>)}
                      </ul>
                    ) : (
                      mth && <p className="text-xs text-muted-foreground">Landing {fmtDateShort(mth.startDate)} {mth.arrival.time} {mth.arrival.flightNo} · pulang {fmtDateShort(mth.endDate)} {mth.departure.time} {mth.departure.flightNo}</p>
                    )}
                    {due && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-warning-foreground dark:text-warning"><CircleAlert className="size-3.5" /> Batas laporan {fmtDate(k.settlementDueDate)}</p>}
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      </section>

      {!isPic && honor!.rows.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold">Riwayat dompet honor</h2>
          <Card className="divide-y p-0">
            {[...honor!.rows].reverse().slice(0, 5).map((r) => (
              <div key={r.key} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>{kloterOf(db, r.kloterId)?.code} <span className="text-muted-foreground">· {r.kind === "sweep" ? "sisa operasional" : "koreksi Finance"} · {fmtDate(r.date)}</span></span>
                <Money value={r.amount} currency="SAR" signed />
              </div>
            ))}
          </Card>
        </section>
      )}
      <Link href="/lapangan/dompet" className="flex min-h-11 items-center justify-center gap-2 text-sm text-muted-foreground"><ArrowDownToLine className="size-4" /> Lihat riwayat dompet {isPic ? "" : "operasional"}</Link>
    </div>
  )
}

function QuickLink({ href, icon, label, primary }: { href: string; icon: React.ReactNode; label: string; primary?: boolean }) {
  return (
    <Link href={href} className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center text-xs font-medium [&_svg]:size-6 ${primary ? "border-primary bg-primary/5" : "bg-card"}`}>
      {icon}
      {label}
    </Link>
  )
}

function Alert({ href, text, tone }: { href: string; text: string; tone: "warning" | "info" | "muted" }) {
  const c = { warning: "border-warning/50 bg-warning/10", info: "border-info/30 bg-info/10", muted: "bg-card" }[tone]
  return (
    <Link href={href} className={`flex min-h-12 items-center justify-between rounded-xl border px-4 text-sm font-medium ${c}`}>
      {text}
      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
    </Link>
  )
}
