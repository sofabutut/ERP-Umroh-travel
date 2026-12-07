"use client"

import * as React from "react"
import Link from "next/link"
import type { ColumnDef } from "@tanstack/react-table"
import { PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { SimpleSelect } from "@/components/shared/form-bits"
import { InvoiceActions } from "@/components/office/invoice-panel"
import { useStore } from "@/lib/store"
import { kloterOf, travelOf } from "@/lib/selectors"
import { fmtDate } from "@/lib/dates"
import type { Invoice } from "@/lib/types"

/** F-70: daftar semua invoice travel. Invoice dibuat dari tab "Invoice" di detail kloter. */
export default function InvoiceListPage() {
  const { db } = useStore()
  const [travel, setTravel] = React.useState("all")
  const [status, setStatus] = React.useState("issued")
  const rows = (db.invoices ?? [])
    .filter((x) => travel === "all" || x.travelId === travel)
    .filter((x) => status === "all" || x.status === status)
    .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.docNo.localeCompare(a.docNo))

  const columns: ColumnDef<Invoice>[] = [
    { id: "no", header: "No. invoice", accessorFn: (r) => r.docNo, cell: ({ row }) => <span className="font-mono text-xs font-medium">{row.original.docNo}</span> },
    { id: "date", header: "Tanggal", accessorFn: (r) => r.invoiceDate, cell: ({ row }) => fmtDate(row.original.invoiceDate) },
    { id: "travel", header: "Travel · kloter", accessorFn: (r) => travelOf(db, r.travelId)?.name, cell: ({ row }) => <div><p className="font-medium">{travelOf(db, row.original.travelId)?.name}</p><Link href={`/kantor/kloter/${row.original.kloterId}`} className="font-mono text-xs text-muted-foreground hover:underline">{kloterOf(db, row.original.kloterId)?.code} · kloter {row.original.kloterNo}</Link></div> },
    { id: "status", header: "Status", accessorFn: (r) => r.status, cell: ({ row }) => <StatusBadge status={row.original.status === "issued" ? "active" : "cancelled"} label={row.original.status === "issued" ? "Terbit" : "Batal"} />, meta: { exportValue: (r) => (r.status === "issued" ? "Terbit" : "Batal") } },
    { id: "total", header: "Total", accessorFn: (r) => Number(r.totalUsd), cell: ({ row }) => <Money value={row.original.totalUsd} currency="USD" className="font-medium" />, meta: { align: "right", exportValue: (r) => r.totalUsd } },
    { id: "a", header: "", cell: ({ row }) => <InvoiceActions inv={row.original} /> },
  ]

  return (
    <>
      <PageHeader
        title="Invoice travel"
        description="Invoice dibuat otomatis dari item penjualan kloter (tab Invoice di detail kloter) memakai template Word kantor. Bisa dilihat, dicetak / disimpan PDF, atau diunduh sebagai Word."
        code="F-70"
      />
      <DataTable
        data={rows}
        columns={columns}
        toolbar={
          <div className="flex flex-wrap gap-2">
            <SimpleSelect className="w-48" value={travel} onChange={setTravel} options={[{ value: "all", label: "Semua travel" }, ...db.travels.map((t) => ({ value: t.id, label: t.name }))]} />
            <SimpleSelect className="w-36" value={status} onChange={setStatus} options={[{ value: "issued", label: "Terbit" }, { value: "void", label: "Batal" }, { value: "all", label: "Semua status" }]} />
          </div>
        }
      />
    </>
  )
}
