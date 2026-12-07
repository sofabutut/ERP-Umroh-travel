"use client"

import * as React from "react"
import Link from "next/link"
import Decimal from "decimal.js"
import type { ColumnDef } from "@tanstack/react-table"
import { PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { Money } from "@/components/shared/money"
import { StatCard } from "@/components/shared/stat-card"
import { useStore } from "@/lib/store"
import { accountBalance, lineNet } from "@/lib/accounting"
import { D } from "@/lib/money"
import { fmtDate } from "@/lib/dates"
import type { Currency } from "@/lib/types"
import { cn } from "@/lib/utils"

const ACCS: { code: string; name: string; cur: Currency }[] = [
  { code: "1-1100", name: "Bank USD", cur: "USD" },
  { code: "1-1300", name: "Kas SAR Kantor", cur: "SAR" },
  { code: "1-1200", name: "Kas IDR (Kas Kecil)", cur: "IDR" },
]

interface Row {
  key: string
  entryId: string
  entryNo: string
  date: string
  memo: string
  rule?: string
  orig: Decimal
  usd: Decimal
  runOrig?: Decimal
  runUsd?: Decimal
}

/** F-C04 Buku Kas & Bank: mutasi dengan saldo berjalan (mata uang asli + USD). */
export default function KasBankPage() {
  const { journals } = useStore()
  const [acc, setAcc] = React.useState(ACCS[0])
  const rows: Row[] = []
  for (const e of journals)
    e.lines.forEach((l, i) => {
      if (l.accountCode === acc.code) rows.push({ key: `${e.id}-${i}`, entryId: e.id, entryNo: e.entryNo, date: e.entryDate, memo: e.memo, rule: e.ruleCode, orig: D(l.amountOrig), usd: lineNet(l) })
    })
  rows.sort((a, b) => a.date.localeCompare(b.date))
  let ro = new Decimal(0)
  let ru = new Decimal(0)
  for (const r of rows) {
    ro = ro.plus(r.orig)
    ru = ru.plus(r.usd)
    r.runOrig = ro
    r.runUsd = ru
  }
  const view = [...rows].reverse()
  const columns: ColumnDef<Row>[] = [
    { id: "date", header: "Tanggal", accessorKey: "date", cell: ({ row }) => fmtDate(row.original.date), meta: { exportValue: (r) => r.date } },
    { id: "no", header: "Jurnal", accessorKey: "entryNo", cell: ({ row }) => <Link href={`/kantor/akuntansi/jurnal/${row.original.entryId}`} className="font-mono text-xs hover:underline">{row.original.entryNo}</Link>, meta: { exportValue: (r) => r.entryNo } },
    { id: "memo", header: "Keterangan", accessorKey: "memo", cell: ({ row }) => <span>{row.original.memo} <span className="font-mono text-[11px] text-muted-foreground">{row.original.rule}</span></span>, meta: { exportValue: (r) => r.memo } },
    { id: "in", header: "Masuk", accessorFn: (r) => r.orig.toNumber(), cell: ({ row }) => (row.original.orig.greaterThan(0) ? <Money value={row.original.orig} currency={acc.cur} hideCode tone="positive" /> : ""), meta: { align: "right", exportValue: (r) => (r.orig.greaterThan(0) ? r.orig.toFixed(2) : "") } },
    { id: "out", header: "Keluar", accessorFn: (r) => r.orig.toNumber(), cell: ({ row }) => (row.original.orig.lessThan(0) ? <Money value={row.original.orig.abs()} currency={acc.cur} hideCode /> : ""), meta: { align: "right", exportValue: (r) => (r.orig.lessThan(0) ? r.orig.abs().toFixed(2) : "") } },
    { id: "bal", header: `Saldo ${acc.cur}`, accessorFn: (r) => r.runOrig?.toNumber(), cell: ({ row }) => <Money value={row.original.runOrig!} currency={acc.cur} hideCode className="font-medium" />, meta: { align: "right", exportValue: (r) => r.runOrig?.toFixed(2) ?? "" } },
    ...(acc.cur !== "USD" ? ([{ id: "usd", header: "Saldo USD", accessorFn: (r: Row) => r.runUsd?.toNumber(), cell: ({ row }: { row: { original: Row } }) => <Money value={row.original.runUsd!} currency="USD" hideCode tone="muted" />, meta: { align: "right" as const } }] as ColumnDef<Row>[]) : []),
  ]
  return (
    <>
      <PageHeader title="Buku Kas & Bank" description="Mutasi akun kas & bank langsung dari jurnal." code="F-C04" />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {ACCS.map((a) => {
          const b = accountBalance(journals, a.code)
          return (
            <button key={a.code} onClick={() => setAcc(a)} className={cn("rounded-xl text-left ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", acc.code === a.code && "ring-2 ring-primary")} aria-pressed={acc.code === a.code}>
              <StatCard label={`${a.code} ${a.name}`} value={<Money value={b.orig[a.cur] ?? 0} currency={a.cur} />} sub={a.cur !== "USD" ? `Nilai buku ${new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2 }).format(b.usd.toNumber())} USD` : undefined} />
            </button>
          )
        })}
      </div>
      <DataTable data={view} columns={columns} exportName={`buku-${acc.code}`} pageSize={20} dense />
    </>
  )
}
