"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import type { ColumnDef } from "@tanstack/react-table"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { SimpleSelect } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { D, sum } from "@/lib/money"
import { fmtDate } from "@/lib/dates"
import type { JournalEntry } from "@/lib/types"
import { SOURCE_LABEL } from "@/lib/labels"


export default function JournalListPage() {
  const { db, journals } = useStore()
  const router = useRouter()
  const [source, setSource] = React.useState("all")
  const [account, setAccount] = React.useState("all")
  const [from, setFrom] = React.useState("")
  const [to, setTo] = React.useState("")
  const rows = journals
    .filter((e) => source === "all" || e.sourceType === source)
    .filter((e) => account === "all" || e.lines.some((l) => l.accountCode === account))
    .filter((e) => (!from || e.entryDate >= from) && (!to || e.entryDate <= to))
    .slice()
    .reverse()
  const columns: ColumnDef<JournalEntry>[] = [
    { id: "no", header: "No. jurnal", accessorKey: "entryNo", cell: ({ row }) => <span className="font-mono text-xs font-medium">{row.original.entryNo}</span>, meta: { exportValue: (e) => e.entryNo } },
    { id: "date", header: "Tanggal", accessorKey: "entryDate", cell: ({ row }) => <span className="whitespace-nowrap">{fmtDate(row.original.entryDate)}</span>, meta: { exportValue: (e) => e.entryDate } },
    { id: "src", header: "Sumber", accessorFn: (e) => SOURCE_LABEL[e.sourceType], cell: ({ row }) => <div><p>{SOURCE_LABEL[row.original.sourceType]}</p><p className="font-mono text-[11px] text-muted-foreground">{row.original.ruleCode} {row.original.sourceDocNo}</p></div>, meta: { exportValue: (e) => SOURCE_LABEL[e.sourceType] } },
    { id: "memo", header: "Memo", accessorKey: "memo", meta: { exportValue: (e) => e.memo } },
    { id: "amt", header: "Total USD", accessorFn: (e) => sum(e.lines, (l) => l.debitUsd).toNumber(), cell: ({ row }) => <Money value={sum(row.original.lines, (l) => l.debitUsd)} currency="USD" hideCode />, meta: { align: "right", exportValue: (e) => sum(e.lines, (l) => l.debitUsd).toFixed(2) } },
    { id: "status", header: "Status", accessorKey: "status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
  ]
  const total = sum(rows.flatMap((e) => e.lines), (l) => l.debitUsd)
  const totalCr = sum(rows.flatMap((e) => e.lines), (l) => l.creditUsd)
  return (
    <>
      <PageHeader title="Jurnal" description={`${journals.length} jurnal. Jurnal tidak pernah diedit atau dihapus — koreksi lewat reversal (BR-76).`} code="F-J01" />
      <DataTable
        data={rows}
        columns={columns}
        exportName="jurnal"
        pageSize={20}
        dense
        onRowClick={(e) => router.push(`/kantor/akuntansi/jurnal/${e.id}`)}
        toolbar={
          <>
            <SimpleSelect className="w-44" value={source} onChange={setSource} options={[{ value: "all", label: "Semua sumber" }, ...Object.entries(SOURCE_LABEL).map(([k, v]) => ({ value: k, label: v }))]} />
            <SimpleSelect className="w-52" value={account} onChange={setAccount} options={[{ value: "all", label: "Semua akun" }, ...db.accounts.filter((a) => !a.isHeader).map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))]} />
            <Input type="date" className="w-36" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Dari tanggal" />
            <Input type="date" className="w-36" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Sampai tanggal" />
          </>
        }
      />
      <p className="mt-2 text-right text-xs text-muted-foreground">
        Σ debit {D(total).toFixed(2)} · Σ kredit {D(totalCr).toFixed(2)} {total.equals(totalCr) ? "✓ seimbang" : "✗ TIDAK SEIMBANG"}
      </p>
    </>
  )
}
