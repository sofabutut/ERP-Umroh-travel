"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import Decimal from "decimal.js"
import { ArrowLeft, Ban, CheckCircle2, CircleAlert, Download, Lock, Pencil, Plane, PlaneLanding, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { EmptyState, PageHeader, Section } from "@/components/shared/page-header"
import { PhaseBadge, StatusBadge } from "@/components/shared/status-badge"
import { EditExpenseDialog } from "@/components/office/edit-expense-dialog"
import { exportKloterExpenses } from "@/components/office/kloter-expense-export"
import { Money } from "@/components/shared/money"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Field, SimpleSelect } from "@/components/shared/form-bits"
import { Checkbox } from "@/components/ui/checkbox"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { categoryName, cityName, expenseEditWindow, isMuthowif, kloterOf, kloterPaymentSummary, kloterPnl, PAYMENT_STATE_LABEL, muthowifFundingCheck, muthowifFundings, muthowifHonorOfKloter, opsMuthowifCategory, muthowifOps, personName, settlementBlockers, sweepBlockers, travelOf, walletLabel } from "@/lib/selectors"
import { CITY_ORDER, PIC_POSITIONS, picAccountName, positionDef, positionFullLabel, positionLabel } from "@/lib/positions"
import { AdjustHonorDialog } from "@/components/office/adjust-honor-dialog"
import { KloterInvoiceTab } from "@/components/office/invoice-panel"
import { D, formatMoney, formatNumber } from "@/lib/money"
import { daysBetween, fmtDate, fmtDateTime, inclusiveDays } from "@/lib/dates"
import { kloterArrival, kloterReturn } from "@/lib/airports"
import { lineNet } from "@/lib/accounting"
import { itemCurrency, itemLineOrig, itemLineUsd, itemUnitPrice, missingKloterTimes } from "@/lib/sales"
import type { FlightInfo, KloterStatus, PicPosition } from "@/lib/types"

export default function KloterDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { db, journals, user, actions } = useStore()
  const k = kloterOf(db, id)
  if (!k)
    return (
      <EmptyState title="Kloter tidak ditemukan" description="Mungkin data demo sudah di-reset." action={<Button asChild variant="outline"><Link href="/kantor/kloter">Kembali ke daftar</Link></Button>} />
    )
  const travel = travelOf(db, k.travelId)
  const pnl = kloterPnl(db, journals, k.id)
  const pay = kloterPaymentSummary(db, journals, k.id)
  const blockers = settlementBlockers(db, k.id)
  const write = can(user, "kloter.write")
  const late = k.status === "returned" && k.settlementDueDate && db.today > k.settlementDueDate

  const transitions: { to: KloterStatus; label: string; icon: React.ReactNode; reason?: boolean; destructive?: boolean; show: boolean; desc: string }[] = [
    { to: "confirmed", label: "Konfirmasi kloter", icon: <CheckCircle2 />, show: k.status === "draft" && write, desc: "Syarat: minimal 1 penugasan PIC dan item penjualan berharga." },
    { to: "departed", label: "Tandai berangkat", icon: <Plane />, show: k.status === "confirmed" && write, desc: "Biasanya otomatis oleh job harian pada tanggal tiba." },
    { to: "returned", label: "Tandai pulang", icon: <PlaneLanding />, show: k.status === "departed" && write, desc: "Pendapatan diakui (J-15) dan biaya dipindah ke HPP (J-16). Hitung mundur settlement H+7 dimulai." },
    { to: "settled", label: "Cek settlement", icon: <CheckCircle2 />, show: k.status === "returned" && write, desc: "Semua laporan disetujui dan dana operasional muthowif sudah ditutup." },
    { to: "closed", label: "Tutup kloter", icon: <Lock />, show: k.status === "settled" && write, desc: "Kloter dikunci: tidak bisa menambah pengeluaran atau mengubah penugasan (BR-25)." },
    { to: "cancelled", label: "Batalkan", icon: <Ban />, reason: true, destructive: true, show: (["draft", "confirmed"].includes(k.status) && write) || (k.status === "departed" && can(user, "kloter.cancelDeparted")), desc: "Biaya yang sudah disetujui menjadi rugi kloter (J-26); pembayaran travel menjadi deposit (J-27)." },
  ]

  return (
    <>
      <Link href="/kantor/kloter" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Daftar kloter
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{k.code}</span>
            <StatusBadge status={k.status} />
            {late && <StatusBadge status="overdue" />}
          </span>
        }
        description={`${travel?.name} · ${k.label ?? ""} · landing ${fmtDate(k.arrivalDate)}${k.arrivalTime ? ` ${k.arrivalTime}` : ""}${k.arrivalAirport ? ` ${k.arrivalAirport}` : ""} – takeoff pulang ${fmtDate(k.returnDate)}${k.returnTime ? ` ${k.returnTime}` : ""}${k.returnAirport ? ` ${k.returnAirport}` : ""} (waktu Saudi) · ${k.pax} pax`}
        code="F-K03 · F-26"
        actions={
          <>
            {write && !["returned", "settled", "closed", "cancelled"].includes(k.status) && (
              <Button variant="outline" asChild>
                <Link href={`/kantor/kloter/${k.id}/ubah`}><Pencil /> Ubah</Link>
              </Button>
            )}
            {transitions.filter((t) => t.show).map((t) => (
              <ConfirmDialog
                key={t.to}
                title={`${t.label} ${k.code}?`}
                description={t.desc}
                reason={t.reason}
                reasonLabel="Alasan pembatalan"
                destructive={t.destructive}
                confirmLabel={t.label}
                onConfirm={(r) => actions.transitionKloter(k.id, t.to, r)}
                trigger={
                  <Button variant={t.destructive ? "destructive" : t.to === "closed" || t.to === "confirmed" ? "default" : "secondary"}>
                    {t.icon} {t.label}
                  </Button>
                }
              />
            ))}
          </>
        }
      />

      {missingKloterTimes(k).length > 0 && (
        <div className="mb-4 flex flex-wrap items-start gap-3 rounded-xl border border-warning/50 bg-warning/5 p-4">
          <CircleAlert className="mt-0.5 size-5 text-warning" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Jadwal penerbangan belum lengkap: {missingKloterTimes(k).join(" & ")} belum diisi</p>
            <p className="text-sm text-muted-foreground">Jam boleh dikosongkan saat membuat kloter, tapi wajib dilengkapi (waktu Saudi).</p>
          </div>
          {write && !["returned", "settled", "closed", "cancelled"].includes(k.status) && (
            <Button size="sm" variant="outline" asChild><Link href={`/kantor/kloter/${k.id}/ubah`}><Pencil /> Lengkapi jam</Link></Button>
          )}
        </div>
      )}

      {k.status === "returned" && (
        <div className={`mb-4 flex flex-wrap items-start gap-3 rounded-xl border p-4 ${late ? "border-destructive/40 bg-destructive/5" : "border-warning/50 bg-warning/5"}`}>
          <CircleAlert className={`mt-0.5 size-5 ${late ? "text-destructive" : "text-warning"}`} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              Batas settlement {fmtDate(k.settlementDueDate)} ({late ? `terlambat ${daysBetween(k.settlementDueDate!, db.today)} hari` : `${daysBetween(db.today, k.settlementDueDate!)} hari lagi`})
            </p>
            {blockers.length > 0 ? <ul className="mt-1 list-inside list-disc text-sm text-muted-foreground">{blockers.map((b) => <li key={b}>{b}</li>)}</ul> : <p className="text-sm text-muted-foreground">Semua beres — kloter akan otomatis settled.</p>}
          </div>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <SummaryTile label={pnl.recognized ? "Pendapatan (diakui)" : "Pendapatan (estimasi)"} value={<Money value={pnl.revenue} currency="USD" />} />
        <SummaryTile label="Biaya tercatat" value={<Money value={pnl.cost} currency="USD" />} sub={pnl.pendingSar.greaterThan(0) ? `+ ${formatMoney(pnl.pendingSar, "SAR")} belum disetujui` : undefined} />
        <SummaryTile label="Laba kotor" value={<Money value={pnl.gross} currency="USD" signed />} sub={`Margin ${formatNumber(pnl.margin, 1)}%`} />
        <SummaryTile label="Biaya per pax" value={<Money value={pnl.costPerPax} currency="USD" />} />
        <SummaryTile label={pay.overpaid.greaterThan(0) ? "Lebih bayar travel" : pay.recognized ? "Piutang travel" : "Sisa tagihan travel"} value={<Money value={pay.overpaid.greaterThan(0) ? pay.overpaid : pay.outstanding} currency="USD" />} sub={`Dibayar langsung ${formatMoney(pay.received, "USD")} · ${PAYMENT_STATE_LABEL[pay.state]}`} />
      </div>

      <Tabs defaultValue="summary">
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="summary">Ringkasan</TabsTrigger>
            <TabsTrigger value="assign">Penugasan</TabsTrigger>
            <TabsTrigger value="expenses">Pengeluaran</TabsTrigger>
            <TabsTrigger value="honor">Honor Muthowif</TabsTrigger>
            <TabsTrigger value="invoice">Invoice</TabsTrigger>
            <TabsTrigger value="payments">Pembayaran Travel</TabsTrigger>
            <TabsTrigger value="journal">Jurnal</TabsTrigger>
            <TabsTrigger value="history">Riwayat</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="summary" className="mt-4"><SummaryTab id={k.id} /></TabsContent>
        <TabsContent value="assign" className="mt-4"><AssignTab id={k.id} /></TabsContent>
        <TabsContent value="expenses" className="mt-4"><ExpensesTab id={k.id} /></TabsContent>
        <TabsContent value="honor" className="mt-4"><HonorTab id={k.id} /></TabsContent>
        <TabsContent value="invoice" className="mt-4"><KloterInvoiceTab kloterId={k.id} /></TabsContent>
        <TabsContent value="payments" className="mt-4"><PaymentsTab id={k.id} /></TabsContent>
        <TabsContent value="journal" className="mt-4"><JournalTab id={k.id} /></TabsContent>
        <TabsContent value="history" className="mt-4"><HistoryTab id={k.id} /></TabsContent>
      </Tabs>
    </>
  )
}

function FlightSummary({ title, date, f }: { title: string; date: string; f: { airport?: string; time?: string; flightNo?: string; airline?: string } }) {
  const missing = [!f.airport && "bandara", !f.time && "jam", !f.flightNo && "no. penerbangan"].filter(Boolean)
  return (
    <div className="rounded-lg border p-3 text-sm">
      <p className="text-xs text-muted-foreground">{title}</p>
      <p className="mt-1 font-medium">{fmtDate(date)}{f.time && <span className="num"> · {f.time}</span>}</p>
      <p>{f.airport ?? <span className="text-muted-foreground">Bandara belum diisi</span>}</p>
      <p className="text-muted-foreground">{f.flightNo || "—"}{f.airline && ` · ${f.airline}`}</p>
      {missing.length > 0 && <p className="mt-1 text-xs text-warning-foreground dark:text-warning">Belum diisi: {missing.join(", ")}</p>}
    </div>
  )
}

function SummaryTile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}

function SummaryTab({ id }: { id: string }) {
  const { db, journals } = useStore()
  const k = kloterOf(db, id)!
  const pnl = kloterPnl(db, journals, id)
  const items = db.kloterItems.filter((i) => i.kloterId === id)
  const cats = [...pnl.costByCat.entries()].filter(([, v]) => !v.isZero()).sort((a, b) => b[1].comparedTo(a[1]))
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Penerbangan" description="Waktu Saudi. Dipakai otomatis saat menambah penugasan muthowif." className="lg:col-span-2">
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <FlightSummary title="Kedatangan (landing)" date={k.arrivalDate} f={kloterArrival(k)} />
          <FlightSummary title="Kepulangan (takeoff)" date={k.returnDate} f={kloterReturn(k)} />
        </div>
      </Section>
      <Section title="Item penjualan">
        <table className="w-full text-sm">
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b last:border-0">
                <td className="px-4 py-2">{i.description}<span className="ml-2 text-xs text-muted-foreground">{i.revenueAccountCode}</span></td>
                <td className="num px-2 py-2 text-right text-muted-foreground">{formatNumber(i.qty, 0)} × {formatMoney(itemUnitPrice(i), itemCurrency(i))}</td>
                <td className="px-4 py-2 text-right font-medium">
                  <Money value={itemLineOrig(i)} currency={itemCurrency(i)} />
                  {itemCurrency(i) === "SAR" && <p className="num text-xs font-normal text-muted-foreground">÷ {formatNumber(i.fxRate ?? "3.75")} = {formatMoney(itemLineUsd(i), "USD")}</p>}
                </td>
              </tr>
            ))}
            <tr className="border-t bg-muted/30 font-semibold">
              <td className="px-4 py-2" colSpan={2}>Total tagihan (USD)</td>
              <td className="px-4 py-2 text-right"><Money value={items.reduce((a, i) => a.plus(itemLineUsd(i)), new Decimal(0))} currency="USD" /></td>
            </tr>
          </tbody>
        </table>
        {k.cancelReason && <p className="border-t px-4 py-3 text-sm"><span className="font-medium">Alasan batal:</span> {k.cancelReason}</p>}
        {k.notes && <p className="border-t px-4 py-3 text-sm text-muted-foreground">{k.notes}</p>}
      </Section>
      <Section title="Biaya per kategori" description="1-1700 Biaya Dalam Proses + HPP (USD)">
        {cats.length === 0 ? (
          <EmptyState title="Belum ada biaya disetujui" />
        ) : (
          <ul className="grid gap-2 p-4">
            {cats.map(([cid, v]) => (
              <li key={cid} className="grid gap-1">
                <div className="flex justify-between text-sm"><span>{categoryName(db, cid)}</span><Money value={v} currency="USD" /></div>
                <div className="h-1.5 rounded-full bg-muted" aria-hidden>
                  <div className="h-full rounded-full bg-chart-1" style={{ width: `${pnl.cost.isZero() ? 0 : v.div(pnl.cost).times(100).toNumber()}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

function AssignTab({ id }: { id: string }) {
  const { db, user, actions } = useStore()
  const k = kloterOf(db, id)!
  const write = can(user, "kloter.write") && !["closed", "cancelled"].includes(k.status)
  const order = (p: PicPosition) => PIC_POSITIONS.findIndex((x) => x.key === p)
  const pics = db.picAssignments.filter((a) => a.kloterId === id).sort((a, b) => order(a.position) - order(b.position) || a.startDate.localeCompare(b.startDate))
  const muts = db.muthowifAssignments.filter((a) => a.kloterId === id)
  // v1.6: tidak semua kloter memakai 9 posisi — tampilkan hanya PIC yang ditambahkan Finance
  const groups = CITY_ORDER.map((code) => ({ code, city: db.cities.find((c) => c.code === code), rows: pics.filter((a) => positionDef(a.position)?.cityCode === code) })).filter((g) => g.rows.length)
  return (
    <div className="grid gap-4">
      <Section
        title={`PIC (${pics.length} penugasan)`}
        description="Tambahkan hanya akun PIC yang ikut kloter ini — tidak semua kloter memakai 9 posisi. Tiap akun PIC sudah terikat ke satu posisi (mis. “Rijal Snack Makkah”), jadi cukup pilih akunnya. Tiap posisi satu PIC per rentang tanggal (BR-22). Fee PIC dilaporkan PIC sendiri sebagai pengeluaran kategori “Fee PIC”."
        actions={write && <AddPicDialog kloterId={id} />}
      >
        {pics.length === 0 ? (
          <EmptyState title="Belum ada PIC ditugaskan" description={write ? "Klik “Tambah PIC” lalu centang akun PIC yang ikut kloter ini." : "Finance belum menambahkan PIC untuk kloter ini."} />
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Posisi</th>
                <th className="px-2 py-2 text-left font-medium">PIC (akun)</th>
                <th className="px-2 py-2 text-left font-medium">Tanggal</th>
                <th className="px-4 py-2 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(({ code, city, rows }) => {
                return (
                  <React.Fragment key={code}>
                    <tr className="border-t bg-muted/30">
                      <td colSpan={4} className="px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{city?.name ?? code}</td>
                    </tr>
                    {rows.map((a) => {
                        return (
                          <tr key={a.id} className="border-t">
                            <td className="px-4 py-2 font-medium">{positionLabel(a.position)}</td>
                            <td className="px-2 py-2">
                              <p className="font-medium">{picAccountName(db.persons.find((p) => p.id === a.personId)?.fullName ?? "", a.position)}</p>
                              <p className="text-xs text-muted-foreground">{db.persons.find((p) => p.id === a.personId)?.fullName}</p>
                            </td>
                            <td className="px-2 py-2 whitespace-nowrap">{fmtDate(a.startDate)} – {fmtDate(a.endDate)}</td>
                            <td className="px-4 py-2">
                              <div className="flex justify-end gap-1">
                                {write && <EditDatesDialog assignmentId={a.id} start={a.startDate} end={a.endDate} />}
                                {write && ["draft", "confirmed"].includes(k.status) && (
                                  <ConfirmDialog title="Hapus penugasan?" description={`${personName(db, a.personId)} · ${positionFullLabel(db, a.position)}`} destructive onConfirm={() => actions.removeAssignment(a.id)} trigger={<Button size="icon-sm" variant="ghost" aria-label="Hapus penugasan"><Trash2 /></Button>} />
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                    })}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
        )}
      </Section>
      <Section title="Muthowif" description="Mulai = landing, selesai = terbang pulang (tanggal, jam, no. flight, maskapai) — indikator durasi tugas. Honor muthowif = sisa dana operasional kloter ini." actions={write && <MuthowifDialog kloterId={id} />}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Muthowif</th>
                <th className="px-2 py-2 text-left font-medium">Mulai (landing)</th>
                <th className="px-2 py-2 text-left font-medium">Selesai (pulang)</th>
                <th className="px-2 py-2 text-right font-medium">Durasi</th>
                <th className="px-2 py-2 text-right font-medium">Dana operasional</th>
                <th className="px-2 py-2 text-right font-medium">Honor</th>
                <th className="px-4 py-2 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {muts.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Belum ada muthowif</td></tr>}
              {muts.map((a) => {
                const ops = muthowifOps(db, a.personId, id)
                const hon = muthowifHonorOfKloter(db, a.personId, id)
                return (
                  <tr key={a.id} className="border-t align-top">
                    <td className="px-4 py-2 font-medium">{personName(db, a.personId)}</td>
                    <td className="px-2 py-2"><FlightCell date={a.startDate} f={a.arrival} /></td>
                    <td className="px-2 py-2"><FlightCell date={a.endDate} f={a.departure} /></td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">{flightDuration(a.startDate, a.arrival.time, a.endDate, a.departure.time)}</td>
                    <td className="px-2 py-2 text-right">
                      <Money value={ops.received} currency="SAR" />
                      <p className="text-xs text-muted-foreground">{ops.sweep ? "ditutup" : `sisa ${formatMoney(ops.balance, "SAR", { hideCode: true })}`}</p>
                    </td>
                    <td className="px-2 py-2 text-right">{hon.swept ? <Money value={hon.total} currency="SAR" signed className="font-medium" /> : <span className="text-xs text-muted-foreground">menunggu laporan selesai</span>}</td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end gap-1">
                        {write && <MuthowifDialog kloterId={id} assignmentId={a.id} />}
                        {write && ["draft", "confirmed"].includes(k.status) && (
                          <ConfirmDialog title="Hapus penugasan?" description={personName(db, a.personId)} destructive onConfirm={() => actions.removeAssignment(a.id)} trigger={<Button size="icon-sm" variant="ghost" aria-label="Hapus penugasan"><Trash2 /></Button>} />
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  )
}

function FlightCell({ date, f }: { date: string; f: FlightInfo }) {
  return (
    <div className="whitespace-nowrap">
      <p>{fmtDate(date)}{f.time && <span className="num ml-1 font-medium">{f.time}</span>}</p>
      <p className="text-xs text-muted-foreground">{f.flightNo || "—"}{f.airline && ` · ${f.airline}`}</p>
    </div>
  )
}

function flightDuration(sd: string, st: string, ed: string, et: string) {
  if (!st || !et) return `${inclusiveDays(sd, ed)} hari`
  const ms = Date.parse(`${ed}T${et}:00Z`) - Date.parse(`${sd}T${st}:00Z`)
  if (!(ms > 0)) return "—"
  const h = Math.floor(ms / 3_600_000)
  return `${Math.floor(h / 24)} hari ${h % 24} jam`
}

/** v1.7: Finance cukup memilih akun PIC (posisi melekat di akun, mis. "Rijal Snack Makkah"). Boleh beberapa sekaligus. */
function AddPicDialog({ kloterId }: { kloterId: string }) {
  const { db, actions } = useStore()
  const k = kloterOf(db, kloterId)!
  const [open, setOpen] = React.useState(false)
  const [picked, setPicked] = React.useState<string[]>([])
  const [start, setStart] = React.useState(k.arrivalDate)
  const [end, setEnd] = React.useState(k.returnDate)
  const accounts = db.persons.filter((p) => p.personType === "pic" && p.isActive)
  const inKloter = db.picAssignments.filter((a) => a.kloterId === kloterId)
  const order = (p?: PicPosition) => (p ? PIC_POSITIONS.findIndex((x) => x.key === p) : 99)
  const groups = CITY_ORDER.map((code) => ({
    code,
    city: db.cities.find((c) => c.code === code),
    rows: accounts.filter((p) => positionDef(p.picPosition)?.cityCode === code).sort((a, b) => order(a.picPosition) - order(b.picPosition) || a.fullName.localeCompare(b.fullName)),
  })).filter((g) => g.rows.length)
  const noPos = accounts.filter((p) => !p.picPosition)
  const toggle = (id: string, on: boolean) => setPicked((x) => (on ? [...x, id] : x.filter((y) => y !== id)))
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setPicked([]); setStart(k.arrivalDate); setEnd(k.returnDate) } }}>
      <DialogTrigger asChild><Button size="sm"><Plus /> Tambah PIC</Button></DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Tambah PIC – {k.code}</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Centang akun PIC yang ikut kloter ini. Posisi sudah melekat di akunnya, jadi tidak perlu dipilih lagi.</p>
        <div className="grid max-h-[50vh] gap-3 overflow-y-auto pr-1">
          {groups.map((g) => (
            <div key={g.code}>
              <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.city?.name ?? g.code}</p>
              <ul className="grid gap-1">
                {g.rows.map((p) => {
                  const mine = inKloter.find((a) => a.personId === p.id)
                  const holder = inKloter.find((a) => a.position === p.picPosition && a.personId !== p.id)
                  const disabled = Boolean(mine || holder)
                  return (
                    <li key={p.id}>
                      <label className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${disabled ? "opacity-60" : "cursor-pointer hover:bg-muted"}`}>
                        <Checkbox checked={picked.includes(p.id) || Boolean(mine)} disabled={disabled} onCheckedChange={(v) => toggle(p.id, v === true)} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{personName(db, p.id)}</span>
                          <span className="block text-xs text-muted-foreground">{p.fullName} · {positionFullLabel(db, p.picPosition)}</span>
                        </span>
                        {mine && <span className="text-xs text-muted-foreground">sudah ditugaskan</span>}
                        {!mine && holder && <span className="text-xs text-muted-foreground">posisi dipegang {personName(db, holder.personId)}</span>}
                      </label>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          {accounts.length === 0 && <p className="text-sm text-muted-foreground">Belum ada akun PIC aktif. Tambahkan di Master › Orang.</p>}
          {noPos.length > 0 && <p className="text-xs text-warning-foreground dark:text-warning">{noPos.length} akun PIC belum punya posisi ({noPos.map((p) => p.fullName).join(", ")}) — atur di Master › Orang.</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mulai" required><Input type="date" value={start} min={k.arrivalDate} max={k.returnDate} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="Selesai" required><Input type="date" value={end} min={start} max={k.returnDate} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button disabled={!picked.length} onClick={() => { if (actions.addPicAssignment({ kloterId, personIds: picked, startDate: start, endDate: end }).ok) setOpen(false) }}>
            Tambahkan {picked.length > 0 ? `${picked.length} PIC` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


/** Tambah / ubah penugasan muthowif: mulai (landing) & selesai (pulang) lengkap dengan jam, no. flight, maskapai. */
function MuthowifDialog({ kloterId, assignmentId }: { kloterId: string; assignmentId?: string }) {
  const { db, actions } = useStore()
  const k = kloterOf(db, kloterId)!
  const existing = db.muthowifAssignments.find((a) => a.id === assignmentId)
  const [open, setOpen] = React.useState(false)
  const [person, setPerson] = React.useState(existing?.personId ?? "")
  const [start, setStart] = React.useState(existing?.startDate ?? k.arrivalDate)
  // v1.9: penugasan baru otomatis terisi dari penerbangan kloter (bisa diubah)
  const kArr: FlightInfo = { time: k.arrivalTime ?? "", flightNo: k.arrivalFlightNo ?? "", airline: k.arrivalAirline ?? "" }
  const kDep: FlightInfo = { time: k.returnTime ?? "", flightNo: k.returnFlightNo ?? "", airline: k.returnAirline ?? "" }
  const [arr, setArr] = React.useState<FlightInfo>(existing?.arrival ?? kArr)
  const [end, setEnd] = React.useState(existing?.endDate ?? k.returnDate)
  const [dep, setDep] = React.useState<FlightInfo>(existing?.departure ?? kDep)
  const [reason, setReason] = React.useState("")
  const reached = ["returned", "settled", "closed"].includes(k.status)
  const reset = () => {
    setPerson(existing?.personId ?? "")
    setStart(existing?.startDate ?? k.arrivalDate)
    setArr(existing?.arrival ?? kArr)
    setEnd(existing?.endDate ?? k.returnDate)
    setDep(existing?.departure ?? kDep)
    setReason("")
  }
  const complete = person && start && end && arr.time && arr.flightNo.trim() && arr.airline.trim() && dep.time && dep.flightNo.trim() && dep.airline.trim()
  function save() {
    const payload = { startDate: start, arrival: arr, endDate: end, departure: dep }
    const r = existing ? actions.updateMuthowifAssignment(existing.id, payload, reason) : actions.addMuthowifAssignment({ kloterId, personId: person, ...payload })
    if (r.ok) setOpen(false)
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset() }}>
      <DialogTrigger asChild>{existing ? <Button size="icon-sm" variant="ghost" aria-label="Ubah data penerbangan"><Pencil /></Button> : <Button size="sm"><Plus /> Tambah muthowif</Button>}</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{existing ? "Ubah penugasan muthowif" : "Penugasan muthowif"} – {k.code}</DialogTitle></DialogHeader>
        <div className="grid gap-4">
          <Field label="Muthowif" required>
            <SimpleSelect value={person} onChange={setPerson} disabled={!!existing} options={db.persons.filter((p) => p.personType === "muthowif" && (p.isActive || p.id === existing?.personId)).map((p) => ({ value: p.id, label: p.fullName }))} />
          </Field>
          {!existing && <p className="-mt-1 rounded-md bg-info/10 px-3 py-2 text-xs">Tanggal, jam, no. flight & maskapai otomatis diambil dari penerbangan kloter{k.arrivalAirport || k.returnAirport ? ` (${[k.arrivalAirport && "landing " + k.arrivalAirport, k.returnAirport && "pulang " + k.returnAirport].filter(Boolean).join(", ")})` : ""}. Ubah kalau muthowif ini memakai penerbangan lain.</p>}
          <FlightFields title="Mulai — landing" date={start} onDate={setStart} f={arr} onChange={setArr} timeLabel="Jam landing" />
          <FlightFields title="Selesai — terbang pulang" date={end} minDate={start} onDate={setEnd} f={dep} onChange={setDep} timeLabel="Jam take-off" />
          {reached && existing && <Field label="Alasan perubahan" required hint="Kloter sudah pulang (BR-26)"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
          <p className="text-sm text-muted-foreground">Durasi tugas: <b className="text-foreground">{start && end ? flightDuration(start, arr.time, end, dep.time) : "—"}</b> · Honor = sisa dana operasional kloter ini.</p>
        </div>
        <DialogFooter><Button disabled={!complete} onClick={save}>Simpan</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FlightFields({ title, date, minDate, onDate, f, onChange, timeLabel }: { title: string; date: string; minDate?: string; onDate: (v: string) => void; f: FlightInfo; onChange: (f: FlightInfo) => void; timeLabel: string }) {
  return (
    <fieldset className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <Field label="Tanggal" required><Input type="date" value={date} min={minDate} onChange={(e) => onDate(e.target.value)} /></Field>
      <Field label={timeLabel} required><Input type="time" value={f.time} onChange={(e) => onChange({ ...f, time: e.target.value })} /></Field>
      <Field label="No. flight" required><Input value={f.flightNo} placeholder="mis. SV 817" onChange={(e) => onChange({ ...f, flightNo: e.target.value })} /></Field>
      <Field label="Maskapai" required><Input value={f.airline} placeholder="mis. Saudia" onChange={(e) => onChange({ ...f, airline: e.target.value })} /></Field>
    </fieldset>
  )
}

function EditDatesDialog({ assignmentId, start, end }: { assignmentId: string; start: string; end: string }) {
  const { actions } = useStore()
  const [open, setOpen] = React.useState(false)
  const [s, setS] = React.useState(start)
  const [e, setE] = React.useState(end)
  const [reason, setReason] = React.useState("")
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="Ubah tanggal penugasan"><Pencil /></Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Ubah tanggal penugasan</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mulai"><Input type="date" value={s} onChange={(x) => setS(x.target.value)} /></Field>
          <Field label="Selesai"><Input type="date" value={e} onChange={(x) => setE(x.target.value)} /></Field>
          <Field label="Alasan" hint="Wajib jika kloter sudah pulang (BR-26)" className="sm:col-span-2"><Input value={reason} onChange={(x) => setReason(x.target.value)} /></Field>
        </div>
        <DialogFooter><Button onClick={() => { if (actions.updateAssignmentDates(assignmentId, s, e, reason).ok) setOpen(false) }}>Simpan & hitung ulang honor</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ExpensesTab({ id }: { id: string }) {
  const { db, user } = useStore()
  const [who, setWho] = React.useState("all")
  const [cat, setCat] = React.useState("all")
  const [phase, setPhase] = React.useState("all")
  const matchPhase = (e: (typeof db.expenses)[0]) => phase === "all" || (phase === "none" ? !e.reportPhase : e.reportPhase === phase)
  const exps = db.expenses.filter((e) => e.kloterId === id && (who === "all" || e.personId === who) && (cat === "all" || e.categoryId === cat) && matchPhase(e))
  const vps = db.vendorPayments.filter((v) => v.kloterId === id)
  const vaa = db.vendorAllocations.filter((v) => v.kloterId === id)
  const fund = muthowifFundings(db, { kloterId: id }).filter((t) => t.status === "confirmed")
  const check = muthowifFundingCheck(db, id)
  const opsCat = opsMuthowifCategory(db)
  const people = [...new Set(db.expenses.filter((e) => e.kloterId === id).map((e) => e.personId))]
  const win = expenseEditWindow(db, id)
  const phaseTotal = (p: "arrival" | "return") => db.expenses.filter((e) => e.kloterId === id && e.reportPhase === p && !["cancelled", "disallowed"].includes(e.status)).reduce((a, e) => a.plus(D(e.amountSar)), new Decimal(0))
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryTile label="Pelaporan kedatangan (PIC)" value={<Money value={phaseTotal("arrival")} currency="SAR" />} />
        <SummaryTile label="Pelaporan kepulangan (PIC)" value={<Money value={phaseTotal("return")} currency="SAR" />} />
        <SummaryTile label="Dana ke muthowif (dicatat PIC)" value={<Money value={check.reduce((a, c) => a.plus(c.picRecorded), new Decimal(0))} currency="SAR" />} sub={check.some((c) => !c.gap.isZero()) ? "Ada selisih dengan input muthowif — cek di bawah" : "Biaya kloter memakai angka PIC"} />
      </div>
      <Section
        title="Pengeluaran lapangan"
        description={win.lockDate ? (win.locked ? `Masa koreksi berakhir ${fmtDate(win.lockDate)} (H+3 kepulangan).` : `Laporan yang sudah diajukan/disetujui bisa dikoreksi sampai ${fmtDate(win.lockDate)} (H+3 kepulangan).`) : "Laporan yang sudah diajukan/disetujui bisa dikoreksi sampai H+3 setelah jamaah pulang."}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => exportKloterExpenses(db, id, user?.name)}><Download /> Unduh Excel</Button>
            <SimpleSelect className="w-44" value={phase} onChange={setPhase} options={[{ value: "all", label: "Semua pelaporan" }, { value: "arrival", label: "Kedatangan" }, { value: "return", label: "Kepulangan" }, { value: "none", label: "Muthowif (tanpa fase)" }]} />
            <SimpleSelect className="w-44" value={who} onChange={setWho} options={[{ value: "all", label: "Semua orang" }, ...people.map((p) => ({ value: p, label: personName(db, p) }))]} />
            <SimpleSelect className="w-44" value={cat} onChange={setCat} options={[{ value: "all", label: "Semua kategori" }, ...db.categories.filter((c) => !c.isSystem || c.id === opsCat?.id).map((c) => ({ value: c.id, label: c.name }))]} />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">No.</th>
                <th className="px-2 py-2 text-left font-medium">Tanggal</th>
                <th className="px-2 py-2 text-left font-medium">Orang · Kota</th>
                <th className="px-2 py-2 text-left font-medium">Pelaporan</th>
                <th className="px-2 py-2 text-left font-medium">Kategori · Keterangan</th>
                <th className="px-2 py-2 text-left font-medium">Nota</th>
                <th className="px-2 py-2 text-right font-medium">Jumlah</th>
                <th className="px-2 py-2 text-left font-medium">Status</th>
                <th className="px-4 py-2 text-right font-medium"><span className="sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              {exps.length === 0 && <tr><td colSpan={9} className="px-4 py-6 text-center text-muted-foreground">Belum ada pengeluaran</td></tr>}
              {exps.map((e) => (
                <tr key={e.id} className="border-t">
                  <td className="px-4 py-2 font-mono text-xs">{e.docNo}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{fmtDate(e.expenseDate)}</td>
                  <td className="px-2 py-2">{e.picPosition ? picAccountName(personName(db, e.personId), e.picPosition) : personName(db, e.personId)}<p className="text-xs text-muted-foreground">{isMuthowif(db, e.personId) ? "Muthowif · " : ""}{cityName(db, e.cityId)}</p></td>
                  <td className="px-2 py-2">{e.reportPhase ? <PhaseBadge phase={e.reportPhase} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                  <td className="px-2 py-2">{e.categoryId === opsCat?.id ? "Dana ke Muthowif" : categoryName(db, e.categoryId)}{e.muthowifPersonId && <span className="text-xs text-muted-foreground"> → {personName(db, e.muthowifPersonId)}</span>}<p className="text-xs text-muted-foreground">{e.description}</p>{e.editCount ? <p className="text-xs text-warning-foreground dark:text-warning">Dikoreksi {e.lastEditedBy}: {e.lastEditReason}</p> : null}</td>
                  <td className="px-2 py-2 text-xs">{e.hasReceipt ? `${e.photoCount} foto` : <span className="text-warning-foreground dark:text-warning">Tanpa nota</span>}</td>
                  <td className="px-2 py-2 text-right"><Money value={e.amountSar} currency="SAR" /></td>
                  <td className="px-2 py-2"><div className="flex flex-wrap gap-1"><StatusBadge status={e.status} />{e.editCount ? <StatusBadge status="edited" /> : null}</div></td>
                  <td className="px-4 py-2 text-right"><EditExpenseDialog expense={e} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="Dana operasional muthowif" description="PIC memberi uang cash ke muthowif lalu mencatatnya sebagai pengeluaran “Dana ke Muthowif” (dasar biaya kloter). Muthowif menginput sendiri dana yang diterimanya (dasar saldo operasional; sisanya pindah ke dompet honor). Selisih keduanya perlu dicek.">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Muthowif</th>
              <th className="px-2 py-2 text-right font-medium">Dicatat PIC</th>
              <th className="px-2 py-2 text-right font-medium">Diinput muthowif</th>
              <th className="px-4 py-2 text-right font-medium">Selisih</th>
            </tr>
          </thead>
          <tbody>
            {check.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">Belum ada muthowif di kloter ini</td></tr>}
            {check.map((c) => (
              <tr key={c.personId} className="border-t">
                <td className="px-4 py-2">{personName(db, c.personId)}</td>
                <td className="px-2 py-2 text-right"><Money value={c.picRecorded} currency="SAR" /></td>
                <td className="px-2 py-2 text-right"><Money value={c.muthowifRecorded} currency="SAR" /></td>
                <td className="px-4 py-2 text-right">{c.gap.isZero() ? <StatusBadge status="approved" label="Cocok" /> : <span className="inline-flex flex-col items-end gap-1"><Money value={c.gap} currency="SAR" signed /><StatusBadge status="revision" label="Perlu dicek" /></span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {fund.length > 0 && (
          <div className="border-t px-4 py-3 text-xs text-muted-foreground">
            Termasuk transfer lama (sebelum v1.9): {fund.map((t) => `${t.docNo} ${walletLabel(db, t.fromWalletId)} → ${walletLabel(db, t.toWalletId)} ${formatMoney(t.amountSar, "SAR")}`).join(" · ")}
          </div>
        )}
      </Section>
      <Section title="Dibayar langsung dari kantor" description="Bayar vendor (J-12) & alokasi uang muka vendor (J-29)">
        <table className="w-full text-sm">
          <tbody>
            {vps.length + vaa.length === 0 && <tr><td className="px-4 py-6 text-center text-muted-foreground">Tidak ada</td></tr>}
            {vps.map((v) => (
              <tr key={v.id} className="border-b last:border-0">
                <td className="px-4 py-2 font-mono text-xs">{v.docNo}</td>
                <td className="px-2 py-2">{fmtDate(v.paymentDate)}</td>
                <td className="px-2 py-2">{db.vendors.find((x) => x.id === v.vendorId)?.name}<p className="text-xs text-muted-foreground">{categoryName(db, v.categoryId)} · {v.description}</p></td>
                <td className="px-4 py-2 text-right"><Money value={v.amountOrig} currency={v.currency} /></td>
              </tr>
            ))}
            {vaa.map((v) => (
              <tr key={v.id} className="border-b last:border-0">
                <td className="px-4 py-2 font-mono text-xs">{v.docNo}</td>
                <td className="px-2 py-2">{fmtDate(v.allocationDate)}</td>
                <td className="px-2 py-2">{db.vendors.find((x) => x.id === v.vendorId)?.name}<p className="text-xs text-muted-foreground">Alokasi uang muka · {categoryName(db, v.categoryId)}</p></td>
                <td className="px-4 py-2 text-right"><Money value={v.amountOrig} currency={v.currency} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </div>
  )
}

function HonorTab({ id }: { id: string }) {
  const { db, user, actions } = useStore()
  const muts = db.muthowifAssignments.filter((a) => a.kloterId === id)
  const pays = db.honorPayments.filter((h) => h.kloterId === id)
  return (
    <div className="grid gap-4">
      <Section title="Dompet muthowif" description="Dana operasional dikunci ke kloter ini dan langsung menjadi biaya kloter. Muthowif tidak mengembalikan dana: setelah laporannya selesai & masa koreksi H+3 kepulangan lewat, seluruh sisa operasional otomatis pindah ke dompet honor (= honor muthowif). Finance bisa mengoreksi honor bila sisa terlalu besar/kecil.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Muthowif</th>
                <th className="px-2 py-2 text-right font-medium">Diterima</th>
                <th className="px-2 py-2 text-right font-medium">Terpakai</th>
                <th className="px-2 py-2 text-right font-medium">Sisa → honor</th>
                <th className="px-2 py-2 text-right font-medium">Koreksi</th>
                <th className="px-2 py-2 text-right font-medium">Honor</th>
                <th className="px-4 py-2 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {muts.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Belum ada muthowif</td></tr>}
              {muts.map((a) => {
                const ops = muthowifOps(db, a.personId, id)
                const hon = muthowifHonorOfKloter(db, a.personId, id)
                const blockers = sweepBlockers(db, a.personId, id)
                const remaining = ops.received.minus(ops.returned).minus(ops.spent)
                return (
                  <tr key={a.id} className="border-t align-top">
                    <td className="px-4 py-2">
                      <p className="font-medium">{personName(db, a.personId)}</p>
                      <p className="text-xs text-muted-foreground">{ops.sweep ? `Ditutup ${fmtDate(ops.sweep.sweepDate)} · ${ops.sweep.docNo}` : `Belum ditutup: ${blockers.join(", ") || "menunggu proses"}`}</p>
                    </td>
                    <td className="px-2 py-2 text-right"><Money value={ops.received} currency="SAR" hideCode /></td>
                    <td className="px-2 py-2 text-right"><Money value={ops.spent} currency="SAR" hideCode />{!ops.returned.isZero() && <p className="text-[11px] text-muted-foreground">+ dikembalikan {formatMoney(ops.returned, "SAR", { hideCode: true })} (data lama)</p>}</td>
                    <td className="px-2 py-2 text-right"><Money value={ops.sweep ? hon.sweep : remaining} currency="SAR" hideCode signed />{!ops.sweep && <p className="text-[11px] text-muted-foreground">berjalan</p>}</td>
                    <td className="px-2 py-2 text-right">{hon.adjustments.isZero() ? <span className="text-muted-foreground">—</span> : <Money value={hon.adjustments} currency="SAR" hideCode signed />}</td>
                    <td className="px-2 py-2 text-right font-semibold">{hon.swept ? <Money value={hon.total} currency="SAR" signed /> : <span className="text-xs font-normal text-muted-foreground">belum</span>}</td>
                    <td className="px-4 py-2 text-right">{hon.swept && can(user, "honor.approve") && <AdjustHonorDialog personId={a.personId} kloterId={id} current={hon.total} />}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {(db.muthowifHonorAdjustments ?? []).some((x) => x.kloterId === id) && (
          <ul className="divide-y border-t text-sm">
            {db.muthowifHonorAdjustments.filter((x) => x.kloterId === id).map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
                <span className="font-mono text-xs">{x.docNo}</span>
                <span>{personName(db, x.personId)} — {x.reason}</span>
                <span className="text-xs text-muted-foreground">{fmtDate(x.adjDate)} · {x.createdBy}</span>
                <Money value={x.amountSar} currency="SAR" signed className="ml-auto font-medium" />
              </li>
            ))}
          </ul>
        )}
      </Section>
      {pays.length > 0 && (
      <Section title="Pembayaran honor (data lama)" description="Honor PIC sudah dihapus sejak revisi v1.8 — daftar ini hanya riwayat sebelum revisi.">
        <table className="w-full text-sm">
          <tbody>
            {pays.map((h) => (
              <tr key={h.id} className="border-b last:border-0">
                <td className="px-4 py-2 font-mono text-xs">{h.docNo}</td>
                <td className="px-2 py-2">{fmtDate(h.paymentDate)}</td>
                <td className="px-2 py-2">{personName(db, h.payeePersonId)}<p className="text-xs text-muted-foreground">{h.method === "cash" ? `tunai oleh ${h.createdBy}` : h.method}</p></td>
                <td className="px-2 py-2 text-right"><Money value={h.amountSar} currency="SAR" /></td>
                <td className="px-2 py-2"><div className="flex flex-wrap gap-1"><StatusBadge status={h.status} />{h.payeeAckStatus && <StatusBadge status={h.payeeAckStatus} label={h.payeeAckStatus === "pending" ? "Menunggu konfirmasi muthowif" : undefined} />}</div></td>
                <td className="px-4 py-2 text-right">
                  {h.status === "requested" && can(user, "honor.approve") && (
                    <ConfirmDialog title={`Setujui honor ${h.docNo}?`} description={`${personName(db, h.payeePersonId)} · ${formatMoney(h.amountSar, "SAR")}. Jurnal HPP honor akan dibuat.`} onConfirm={() => actions.decideHonor(h.id, true)} trigger={<Button size="sm">Setujui</Button>} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      )}
    </div>
  )
}

function PaymentsTab({ id }: { id: string }) {
  const { db, journals, user } = useStore()
  const pay = kloterPaymentSummary(db, journals, id)
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Section title="Penerimaan dari travel" actions={can(user, "receipt.write") && <Button size="sm" asChild><Link href={`/kantor/penerimaan-travel?kloter=${id}`}><Plus /> Catat penerimaan</Link></Button>}>
        <table className="w-full text-sm">
          <tbody>
            {pay.receipts.length === 0 && <tr><td className="px-4 py-6 text-center text-muted-foreground">Belum ada pembayaran</td></tr>}
            {pay.receipts.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="px-4 py-2 font-mono text-xs">{r.docNo}</td>
                <td className="px-2 py-2">{fmtDate(r.receiptDate)}</td>
                <td className="px-2 py-2 text-muted-foreground">{r.note ?? "Pembayaran"} · {r.bankReference}</td>
                <td className="px-4 py-2 text-right font-medium"><Money value={r.amountUsd} currency="USD" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Posisi pembayaran" actions={<span className="text-xs font-medium">{PAYMENT_STATE_LABEL[pay.state]}</span>}>
        <dl className="grid gap-2 p-4 text-sm">
          <Row label="Total tagihan" v={pay.total} />
          <Row label="Dibayar langsung" v={pay.received} />
          {pay.recognized && <Row label="Dipotong dari deposit" v={pay.fromDeposit} />}
          {pay.overpaid.greaterThan(0) ? <Row label="Lebih bayar" v={pay.overpaid} strong /> : <Row label={pay.recognized ? "Sisa piutang" : "Sisa tagihan"} v={pay.outstanding} strong />}
          <p className="text-xs text-muted-foreground">
            {pay.recognized
              ? "Jamaah sudah pulang: tagihan sudah jadi pendapatan, dibayar dari dibayar di muka → deposit → sisanya piutang."
              : `Sebelum pulang, pembayaran dicatat sebagai dibayar di muka (saldo ${formatMoney(pay.prepaid, "USD")}).${pay.coveredByDeposit.greaterThan(0) ? ` Deposit travel ${formatMoney(pay.coveredByDeposit, "USD")} akan otomatis menutup sisa saat pulang.` : ""}${pay.overpaid.greaterThan(0) ? " Kelebihan pindah ke deposit saat pulang." : ""}`}
          </p>
        </dl>
      </Section>
    </div>
  )
}

function Row({ label, v, strong }: { label: string; v: Decimal; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "border-t pt-2 font-semibold" : ""}`}>
      <dt className={strong ? "" : "text-muted-foreground"}>{label}</dt>
      <dd><Money value={v} currency="USD" /></dd>
    </div>
  )
}

function JournalTab({ id }: { id: string }) {
  const { journals } = useStore()
  const rows = journals.filter((e) => e.lines.some((l) => l.kloterId === id))
  return (
    <Section title="Jurnal terkait kloter" description="Semua jurnal yang punya dimensi kloter ini">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left font-medium">No. jurnal</th>
              <th className="px-2 py-2 text-left font-medium">Tanggal</th>
              <th className="px-2 py-2 text-left font-medium">Aturan</th>
              <th className="px-2 py-2 text-left font-medium">Memo</th>
              <th className="px-4 py-2 text-right font-medium">USD (kloter)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className="border-t">
                <td className="px-4 py-2"><Link href={`/kantor/akuntansi/jurnal/${e.id}`} className="font-mono text-xs hover:underline">{e.entryNo}</Link></td>
                <td className="px-2 py-2 whitespace-nowrap">{fmtDate(e.entryDate)}</td>
                <td className="px-2 py-2 font-mono text-xs">{e.ruleCode}</td>
                <td className="px-2 py-2">{e.memo}</td>
                <td className="px-4 py-2 text-right"><Money value={e.lines.filter((l) => l.kloterId === id).reduce((a, l) => a.plus(D(l.debitUsd)), new Decimal(0))} currency="USD" hideCode /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

function HistoryTab({ id }: { id: string }) {
  const { db } = useStore()
  const k = kloterOf(db, id)!
  const hist = db.kloterHistory.filter((h) => h.kloterId === id).sort((a, b) => b.at.localeCompare(a.at))
  const logs = db.auditLogs.filter((l) => l.recordLabel.includes(k.code))
  void lineNet
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Riwayat status">
        <ol className="grid gap-0 p-4">
          {hist.map((h) => (
            <li key={h.id} className="relative border-l pb-4 pl-4 last:pb-0">
              <span className="absolute top-1 -left-1.5 size-3 rounded-full border-2 border-background bg-chart-1" aria-hidden />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {h.from && <StatusBadge status={h.from} />}
                {h.from && <span aria-hidden>→</span>}
                <StatusBadge status={h.to} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{fmtDateTime(h.at)} · {h.by}</p>
              {h.reason && <p className="text-xs">{h.reason}</p>}
            </li>
          ))}
        </ol>
      </Section>
      <Section title="Audit log">
        <ul className="divide-y">
          {logs.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">Tidak ada catatan</li>}
          {logs.map((l) => (
            <li key={l.id} className="px-4 py-2 text-sm">
              <p>{l.note ?? l.action}</p>
              <p className="text-xs text-muted-foreground">{fmtDateTime(l.at)} · {l.userName} · {l.tableName}</p>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
