"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import type { ColumnDef } from "@tanstack/react-table"
import { ArrowLeft } from "lucide-react"
import { EmptyState, PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { StatCard } from "@/components/shared/stat-card"
import { useStore } from "@/lib/store"
import { fundIntakesOf, kloterOf, muthowifHonorLedger, muthowifHonorOfKloter, muthowifOps, personOfWallet, sweepBlockers, walletBalance, walletLedger, type LedgerRow, personName } from "@/lib/selectors"
import { fmtDate } from "@/lib/dates"
import { formatMoney, sum } from "@/lib/money"
import { Section } from "@/components/shared/page-header"
import { AdjustHonorDialog } from "@/components/office/adjust-honor-dialog"
import { can } from "@/lib/permissions"

/** R-09 Mutasi dompet untuk Finance. */
export default function WalletDetailPage() {
  const { walletId } = useParams<{ walletId: string }>()
  const { db, user } = useStore()
  const person = personOfWallet(db, walletId)
  if (!person) return <EmptyState title="Dompet tidak ditemukan" />
  const rows = [...walletLedger(db, walletId)].reverse()
  const bal = walletBalance(db, walletId)
  const intakes = fundIntakesOf(db, person.id)
  const untagged = intakes.filter((f) => f.kind === "office_to_pic" && !f.sourceAccount)
  const columns: ColumnDef<LedgerRow>[] = [
    { id: "date", header: "Tanggal", accessorFn: (r) => r.occurredOn, cell: ({ row }) => fmtDate(row.original.occurredOn), meta: { exportValue: (r) => r.occurredOn } },
    { id: "doc", header: "Dokumen", accessorFn: (r) => r.docNo, cell: ({ row }) => <span className="font-mono text-xs">{row.original.docNo}</span>, meta: { exportValue: (r) => r.docNo } },
    { id: "desc", header: "Keterangan", accessorFn: (r) => r.description, cell: ({ row }) => <div><p>{row.original.description}</p><p className="text-xs text-muted-foreground">{kloterOf(db, row.original.kloterId)?.code}</p></div>, meta: { exportValue: (r) => r.description } },
    { id: "status", header: "Status", accessorFn: (r) => r.status, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    { id: "in", header: "Masuk", accessorFn: (r) => r.inSar.toNumber(), cell: ({ row }) => (row.original.inSar.isZero() ? "" : <Money value={row.original.inSar} currency="SAR" hideCode tone="positive" />), meta: { align: "right", exportValue: (r) => r.inSar.toFixed(2) } },
    { id: "out", header: "Keluar", accessorFn: (r) => r.outSar.toNumber(), cell: ({ row }) => (row.original.outSar.isZero() ? "" : <Money value={row.original.outSar} currency="SAR" hideCode />), meta: { align: "right", exportValue: (r) => r.outSar.toFixed(2) } },
    { id: "bal", header: "Saldo", accessorFn: (r) => r.balance?.toNumber() ?? 0, cell: ({ row }) => <Money value={row.original.balance!} currency="SAR" hideCode signed className="font-medium" />, meta: { align: "right", exportValue: (r) => r.balance?.toFixed(2) ?? "" } },
  ]
  return (
    <>
      <Link href="/kantor/dompet" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Semua dompet</Link>
      <PageHeader title={`Dompet ${personName(db, person.id)}`} description="Mutasi berurutan dengan saldo berjalan (terbaru di atas)" code="R-09 · F-30" />
      {person.personType === "muthowif" && <MuthowifWallets personId={person.id} canAdjust={can(user, "honor.approve")} />}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label={person.personType === "muthowif" ? "Saldo operasional" : "Saldo"} value={<Money value={bal.balance} currency="SAR" signed />} />
        <StatCard label="Total dana masuk (input sendiri)" value={<Money value={sum(intakes, (f) => f.amountSar)} currency="SAR" />} sub={`${intakes.length} catatan`} />
        <StatCard label="Belum dipilih rekening asal" value={<Money value={sum(untagged, (f) => f.amountSar)} currency="SAR" />} sub={person.personType === "muthowif" ? "Muthowif: dana dari PIC, tanpa rekening kantor" : `${untagged.length} dana masuk`} href="/kantor/dompet/dana-masuk" tone={untagged.length ? "warning" : "default"} />
      </div>
      <DataTable data={rows} columns={columns} exportName={`mutasi-${personName(db, person.id)}`} pageSize={25} dense />
    </>
  )
}

/** Muthowif (v1.5): dompet operasional per kloter + dompet honor, dengan koreksi Finance. */
function MuthowifWallets({ personId, canAdjust }: { personId: string; canAdjust: boolean }) {
  const { db } = useStore()
  const honor = muthowifHonorLedger(db, personId)
  const kloterIds = db.muthowifAssignments.filter((a) => a.personId === personId).map((a) => a.kloterId)
  const kloters = kloterIds.map((id) => kloterOf(db, id)!).filter(Boolean).sort((a, b) => b.arrivalDate.localeCompare(a.arrivalDate))
  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_360px]">
      <Section title="Dompet operasional per kloter" description="Dana dikunci ke kloter. Muthowif tidak mengembalikan dana — setelah laporan selesai & masa koreksi H+3 lewat, seluruh sisa otomatis pindah ke dompet honor.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Kloter</th>
                <th className="px-2 py-2 text-right font-medium">Diterima</th>
                <th className="px-2 py-2 text-right font-medium">Terpakai</th>
                <th className="px-2 py-2 text-right font-medium">Sisa / honor</th>
                <th className="px-4 py-2 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {kloters.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">Belum ada penugasan</td></tr>}
              {kloters.map((k) => {
                const ops = muthowifOps(db, personId, k.id)
                const h = muthowifHonorOfKloter(db, personId, k.id)
                return (
                  <tr key={k.id} className="border-t align-top">
                    <td className="px-4 py-2"><Link href={`/kantor/kloter/${k.id}`} className="font-mono text-xs font-medium hover:underline">{k.code}</Link><p className="text-xs text-muted-foreground">{ops.sweep ? `ditutup ${fmtDate(ops.sweep.sweepDate)}` : sweepBlockers(db, personId, k.id).join(", ") || "berjalan"}</p></td>
                    <td className="px-2 py-2 text-right"><Money value={ops.received} currency="SAR" hideCode /></td>
                    <td className="px-2 py-2 text-right"><Money value={ops.spent} currency="SAR" hideCode />{!ops.returned.isZero() && <p className="text-[11px] text-muted-foreground">+ dikembalikan {formatMoney(ops.returned, "SAR", { hideCode: true })} (data lama)</p>}</td>
                    <td className="px-2 py-2 text-right font-medium">{ops.sweep ? <><Money value={h.total} currency="SAR" hideCode signed /><p className="text-[11px] font-normal text-muted-foreground">honor</p></> : <><Money value={ops.balance} currency="SAR" hideCode signed /><p className="text-[11px] font-normal text-muted-foreground">sisa berjalan</p></>}</td>
                    <td className="px-4 py-2 text-right">{ops.sweep && canAdjust && <AdjustHonorDialog personId={personId} kloterId={k.id} current={h.total} />}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="Dompet honor" description={`Saldo ${formatMoney(honor.balance, "SAR")}`}>
        <ul className="divide-y text-sm">
          {honor.rows.length === 0 && <li className="px-4 py-6 text-center text-muted-foreground">Belum ada honor</li>}
          {[...honor.rows].reverse().map((r) => (
            <li key={r.key} className="flex items-start justify-between gap-2 px-4 py-2">
              <div className="min-w-0">
                <p>{r.kind === "sweep" ? "Sisa operasional" : r.description}</p>
                <p className="text-xs text-muted-foreground">{fmtDate(r.date)} · {r.docNo} · {kloterOf(db, r.kloterId)?.code}</p>
              </div>
              <div className="text-right">
                <Money value={r.amount} currency="SAR" hideCode signed className="font-medium" />
                <p className="num text-[11px] text-muted-foreground">saldo {formatMoney(r.balance!, "SAR", { hideCode: true })}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
