"use client"

import * as React from "react"
import Link from "next/link"
import { CheckCircle2, ChevronRight, Inbox, XCircle } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { EmptyState, PageHeader, Section } from "@/components/shared/page-header"
import { PhaseBadge, StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { entitlements, isMuthowif, kloterOf, pendingFinanceExpenses, personName, untaggedIntakes, walletLabel } from "@/lib/selectors"
import { formatMoney, sum } from "@/lib/money"
import { daysBetween, fmtDate } from "@/lib/dates"
import type { ReportPhase } from "@/lib/types"

function Age({ from, today }: { from: string; today: string }) {
  const d = daysBetween(from.slice(0, 10), today)
  return <StatusBadge status={d >= 3 ? "rejected" : d >= 1 ? "revision" : "pending"} label={d === 0 ? "hari ini" : `${d} hari`} />
}

export default function ApprovalPage() {
  const { db, user, actions } = useStore()
  const pend = pendingFinanceExpenses(db)
  const groups = new Map<string, typeof pend>()
  for (const e of pend) groups.set(e.reportId ?? `${e.kloterId}-${e.personId}`, [...(groups.get(e.reportId ?? `${e.kloterId}-${e.personId}`) ?? []), e])
  const reports = [...groups.entries()]
    .map(([rid, lines]) => ({ rid, lines, report: db.expenseReports.find((r) => r.id === rid), oldest: lines.map((l) => l.createdAt).sort()[0] }))
    .sort((a, b) => a.oldest.localeCompare(b.oldest))
  const waitingPic = db.expenses.filter((e) => e.status === "submitted" && db.persons.find((p) => p.id === e.personId)?.personType === "muthowif")
  const honors = db.honorPayments.filter((h) => h.status === "requested").sort((a, b) => a.paymentDate.localeCompare(b.paymentDate))
  const untagged = untaggedIntakes(db)
  const canApprove = can(user, "expense.approve")

  return (
    <>
      <PageHeader title="Antrian approval" description="Urut dari yang paling lama menunggu. Pengeluaran baru menjadi biaya setelah disetujui Finance." code="F-A01 · F-44" />
      <Tabs defaultValue="exp">
        <TabsList>
          <TabsTrigger value="exp">Pengeluaran ({pend.length})</TabsTrigger>
          <TabsTrigger value="honor">Honor ({honors.length})</TabsTrigger>
          <TabsTrigger value="ret">Rekening dana PIC ({untagged.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="exp" className="mt-4 grid gap-4">
          <Section title="Laporan menunggu keputusan Finance">
            {reports.length === 0 ? (
              <EmptyState icon={<Inbox />} title="Antrian kosong" description="Semua laporan sudah diproses." />
            ) : (
              <ul className="divide-y">
                {reports.map((r) => {
                  const k = kloterOf(db, r.lines[0].kloterId)
                  const phases = [...new Set(r.lines.map((l) => l.reportPhase).filter(Boolean))] as ReportPhase[]
                  const edited = r.lines.filter((l) => l.editCount).length
                  const muth = isMuthowif(db, r.lines[0].personId)
                  return (
                    <li key={r.rid}>
                      <Link href={`/kantor/approval/${r.rid}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-muted/50">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                            {personName(db, r.lines[0].personId)} <span className="text-muted-foreground">· {muth ? "Muthowif" : "PIC"} · {k?.code}</span>
                            {phases.map((p) => <PhaseBadge key={p} phase={p} prefix />)}
                            {muth && <span className="text-xs font-normal text-muted-foreground">(laporan muthowif tanpa kedatangan/kepulangan)</span>}
                          </p>
                          <p className="text-xs text-muted-foreground">{r.report?.docNo ?? "—"} · {r.lines.length} baris menunggu · {r.lines.filter((l) => !l.hasReceipt).length} tanpa nota{edited ? ` · ${edited} baris dikoreksi` : ""}</p>
                        </div>
                        <Money value={sum(r.lines, (l) => l.amountSar)} currency="SAR" className="font-semibold" />
                        <Age from={r.oldest} today={db.today} />
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Section>
          {waitingPic.length > 0 && (
            <Section title="Menunggu review PIC" description="Laporan muthowif harus diteruskan PIC dulu (BR-49)">
              <ul className="divide-y">
                {waitingPic.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                    <span className="font-mono text-xs">{e.docNo}</span>
                    <span>{personName(db, e.personId)} · {kloterOf(db, e.kloterId)?.code}</span>
                    <Money value={e.amountSar} currency="SAR" className="ml-auto" />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </TabsContent>

        <TabsContent value="honor" className="mt-4">
          <Section title="Pengambilan & pembayaran honor" description="Jumlah dikunci ≤ sisa hak honor. Honor muthowif tunai butuh konfirmasi muthowif (BR-57).">
            {honors.length === 0 ? (
              <EmptyState icon={<Inbox />} title="Tidak ada honor menunggu" />
            ) : (
              <ul className="divide-y">
                {honors.map((h) => {
                  const ent = entitlements(db).find((e) => e.assignmentId === h.assignmentId)
                  const blocked = h.payeeAckStatus && h.payeeAckStatus !== "received"
                  return (
                    <li key={h.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{personName(db, h.payeePersonId)} <span className="text-muted-foreground">· {kloterOf(db, h.kloterId)?.code} · {h.assignmentType === "pic" ? "Honor PIC" : "Honor muthowif"}</span></p>
                        <p className="text-xs text-muted-foreground">
                          {h.docNo} · {h.method === "cash" ? `Dibayar tunai dari dompet ${walletLabel(db, h.payerWalletId)}` : h.method} · hak {ent ? formatMoney(ent.amount, "SAR") : "—"}
                        </p>
                        {h.payeeAckStatus && (
                          <p className="mt-1 flex items-center gap-1 text-xs">
                            {h.payeeAckStatus === "received" ? <CheckCircle2 className="size-3.5 text-success" /> : <XCircle className="size-3.5 text-destructive" />}
                            {h.payeeAckStatus === "received" ? "Muthowif konfirmasi sudah terima" : h.payeeAckStatus === "pending" ? "Menunggu konfirmasi muthowif" : `Muthowif: belum terima — ${h.payeeAckNote}`}
                          </p>
                        )}
                      </div>
                      <Money value={h.amountSar} currency="SAR" className="font-semibold" />
                      <Age from={h.paymentDate} today={db.today} />
                      {can(user, "honor.approve") && (
                        <div className="flex gap-1">
                          <ConfirmDialog title="Tolak honor?" description="Saldo dompet pembayar dikembalikan." reason destructive confirmLabel="Tolak" onConfirm={(r) => actions.decideHonor(h.id, false, r)} trigger={<Button size="sm" variant="outline">Tolak</Button>} />
                          <ConfirmDialog title={`Setujui ${formatMoney(h.amountSar, "SAR")}?`} description={`Jurnal HPP honor (${h.assignmentType === "pic" ? "J-13" : "J-14"}) dibuat dengan kurs BI ${fmtDate(h.paymentDate)}.`} onConfirm={() => actions.decideHonor(h.id, true)} trigger={<Button size="sm" disabled={!!blocked}>Setujui</Button>} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="ret" className="mt-4">
          <Section title="Dana masuk PIC belum dipilih rekeningnya" description="PIC mencatat sendiri dana dari kantor; saldo mereka sudah bertambah. Pilih rekening kantor asal dananya di halaman Dana masuk lapangan." actions={<Button asChild size="sm" variant="outline"><Link href="/kantor/dompet/dana-masuk">Buka Dana masuk lapangan</Link></Button>}>
            {untagged.length === 0 ? (
              <EmptyState icon={<Inbox />} title="Semua dana masuk sudah lengkap" />
            ) : (
              <ul className="divide-y">
                {untagged.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{personName(db, f.personId)} · dari kantor</p>
                      <p className="text-xs text-muted-foreground">{f.docNo} · {fmtDate(f.receivedDate)} · {f.note}</p>
                    </div>
                    <Money value={f.amountSar} currency="SAR" className="font-semibold" />
                    <Age from={f.createdAt} today={db.today} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </TabsContent>
      </Tabs>
    </>
  )
}
