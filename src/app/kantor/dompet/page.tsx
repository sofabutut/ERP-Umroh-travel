"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import type { ColumnDef } from "@tanstack/react-table"
import Decimal from "decimal.js"
import { PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { StatCard } from "@/components/shared/stat-card"
import { useStore } from "@/lib/store"
import { allWalletBalances, muthowifHonorLedger, officeCashAvailable, personName, untaggedIntakes } from "@/lib/selectors"
import { findRate } from "@/lib/accounting"
import { D, formatMoney, sum } from "@/lib/money"
import { fmtDate } from "@/lib/dates"
import { TableCell, TableRow } from "@/components/ui/table"

export default function WalletsPage() {
  const { db, journals } = useStore()
  const router = useRouter()
  const rows = allWalletBalances(db)
  const r = findRate(db, db.today)
  const rate = r ? D(r.sarIdr).div(D(r.usdIdr)) : new Decimal(0)
  const total = rows.reduce((a, x) => a.plus(x.balance), new Decimal(0))
  const cash = officeCashAvailable(db, journals)
  const untagged = untaggedIntakes(db)
  const neg = rows.filter((x) => x.balance.isNegative())
  const ageTone = (d: number | null) => (d === null ? "gray" : d > db.settings.walletAgeAlertDays ? "rejected" : d > db.settings.walletAgeWarnDays ? "revision" : "approved")

  const columns: ColumnDef<(typeof rows)[0]>[] = [
    { id: "name", header: "Orang", accessorFn: (x) => personName(db, x.person.id), cell: ({ row }) => <div><p className="font-medium">{personName(db, row.original.person.id)}</p><p className="text-xs text-muted-foreground">{row.original.person.personType === "pic" ? "PIC" : "Muthowif"}</p></div>, meta: { exportValue: (x) => personName(db, x.person.id) } },
    { id: "bal", header: "Saldo SAR", accessorFn: (x) => x.balance.toNumber(), cell: ({ row }) => <div className="flex flex-col items-end gap-1"><Money value={row.original.balance} currency="SAR" signed className="font-semibold" />{row.original.balance.isNegative() && <StatusBadge status="revision" label="Reimburse" />}</div>, meta: { align: "right", exportValue: (x) => x.balance.toFixed(2) } },
    { id: "honor", header: "Dompet honor", accessorFn: (x) => (x.person.personType === "muthowif" ? muthowifHonorLedger(db, x.person.id).balance.toNumber() : 0), cell: ({ row }) => (row.original.person.personType === "muthowif" ? <Money value={muthowifHonorLedger(db, row.original.person.id).balance} currency="SAR" hideCode signed /> : <span className="text-muted-foreground">—</span>), meta: { align: "right", exportValue: (x) => (x.person.personType === "muthowif" ? muthowifHonorLedger(db, x.person.id).balance.toFixed(2) : "") } },
    { id: "usd", header: "Nilai USD", accessorFn: (x) => x.balance.times(rate).toNumber(), cell: ({ row }) => <Money value={row.original.balance.times(rate)} currency="USD" hideCode tone="muted" />, meta: { align: "right", exportValue: (x) => x.balance.times(rate).toFixed(2) } },
    { id: "last", header: "Aktivitas terakhir", accessorFn: (x) => x.lastActivity ?? "", cell: ({ row }) => fmtDate(row.original.lastActivity), meta: { exportValue: (x) => x.lastActivity ?? "" } },
    { id: "age", header: "Umur saldo", accessorFn: (x) => x.ageDays ?? -1, cell: ({ row }) => (row.original.balance.greaterThan(0) && row.original.ageDays !== null ? <StatusBadge status={ageTone(row.original.ageDays)} label={`${row.original.ageDays} hari`} /> : <span className="text-muted-foreground">—</span>), meta: { align: "center" } },
  ]

  return (
    <>
      <PageHeader title="Saldo semua dompet" description="Saldo dihitung dari transaksi, bukan diketik (BR-32). Termasuk pengeluaran draft karena uangnya sudah keluar. Muthowif: Saldo SAR = dompet operasional kloter yang belum ditutup; dompet honor = sisa operasional + koreksi Finance." code="F-W01 · F-35" />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Total uang di lapangan" value={<Money value={total} currency="SAR" />} sub={`≈ ${formatMoney(total.times(rate), "USD")} (kurs BI ${r ? fmtDate(r.rateDate) : "—"})`} />
        <StatCard label="Kas SAR kantor" value={<Money value={cash.sar} currency="SAR" />} sub={untagged.length ? `${untagged.length} dana masuk PIC (${formatMoney(sum(untagged, (f) => f.amountSar), "SAR")}) belum dipilih rekeningnya` : "Semua dana masuk PIC sudah dipilih rekeningnya"} href="/kantor/dompet/dana-masuk" tone={untagged.length ? "warning" : "default"} />
        <StatCard label="Reimburse terhutang" value={`${neg.length} orang`} sub={neg.length ? formatMoney(neg.reduce((a, x) => a.plus(x.balance), new Decimal(0)).abs(), "SAR") + " ditalangi uang pribadi (BR-39)" : "Tidak ada saldo negatif"} tone={neg.length ? "warning" : "default"} />
      </div>
      <DataTable
        data={rows}
        columns={columns}
        exportName="saldo-dompet"
        onRowClick={(x) => router.push(`/kantor/dompet/${x.wallet.id}`)}
        footer={
          <TableRow>
            <TableCell className="font-semibold">Total</TableCell>
            <TableCell className="num text-right font-semibold">{formatMoney(total, "SAR")}</TableCell>
            <TableCell className="num text-right">{formatMoney(total.times(rate), "USD", { hideCode: true })}</TableCell>
            <TableCell colSpan={5} />
          </TableRow>
        }
      />
    </>
  )
}
