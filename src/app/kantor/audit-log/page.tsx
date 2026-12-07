"use client"

import * as React from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { SimpleSelect } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { fmtDateTime } from "@/lib/dates"
import type { AuditLog } from "@/lib/types"

const ACTION: Record<AuditLog["action"], [string, string]> = {
  create: ["Buat", "pending"],
  update: ["Ubah", "draft"],
  status_change: ["Status", "approved"],
  login: ["Login", "draft"],
  period_reopen: ["Buka periode", "rejected"],
  delete_blocked: ["Hapus ditolak", "rejected"],
}

/** O-05 / F-61 Audit log (hanya INSERT). */
export default function AuditLogPage() {
  const { db } = useStore()
  const [who, setWho] = React.useState("all")
  const [table, setTable] = React.useState("all")
  const [from, setFrom] = React.useState("")
  const rows = db.auditLogs.filter((l) => (who === "all" || l.userName === who) && (table === "all" || l.tableName === table) && (!from || l.at.slice(0, 10) >= from))
  const cols: ColumnDef<AuditLog>[] = [
    { header: "Waktu", accessorKey: "at", cell: ({ row }) => <span className="whitespace-nowrap">{fmtDateTime(row.original.at)}</span>, meta: { exportValue: (l) => l.at } },
    { header: "User", accessorKey: "userName", meta: { exportValue: (l) => l.userName } },
    { header: "Aksi", accessorKey: "action", cell: ({ row }) => <StatusBadge status={ACTION[row.original.action][1]} label={ACTION[row.original.action][0]} />, meta: { exportValue: (l) => l.action } },
    { header: "Tabel", accessorKey: "tableName", cell: ({ row }) => <span className="font-mono text-xs">{row.original.tableName}</span>, meta: { exportValue: (l) => l.tableName } },
    { header: "Data", accessorKey: "recordLabel", meta: { exportValue: (l) => l.recordLabel } },
    { header: "Keterangan / nilai", accessorKey: "note", cell: ({ row }) => <span className="text-muted-foreground">{row.original.note}</span>, meta: { exportValue: (l) => l.note ?? "" } },
  ]
  return (
    <>
      <PageHeader title="Audit log" description="Setiap pembuatan, perubahan status, dan perubahan nilai tercatat: siapa, kapan, nilai lama/baru, IP (BR-06)." code="O-05 · F-61" />
      <DataTable
        data={rows}
        columns={cols}
        exportName="audit-log"
        pageSize={25}
        dense
        toolbar={
          <>
            <SimpleSelect className="w-44" value={who} onChange={setWho} options={[{ value: "all", label: "Semua user" }, ...[...new Set(db.auditLogs.map((l) => l.userName))].map((n) => ({ value: n, label: n }))]} />
            <SimpleSelect className="w-48" value={table} onChange={setTable} options={[{ value: "all", label: "Semua tabel" }, ...[...new Set(db.auditLogs.map((l) => l.tableName))].map((n) => ({ value: n, label: n }))]} />
            <Input type="date" className="w-36" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Sejak tanggal" />
          </>
        }
      />
    </>
  )
}
