"use client"

import * as React from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge, statusLabel } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { SimpleSelect } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { kloterOf, walletLabel, personName } from "@/lib/selectors"
import { fmtDateTime } from "@/lib/dates"
import type { WalletTransfer } from "@/lib/types"

const TYPE_LABEL: Record<WalletTransfer["transferType"], string> = {
  office_to_pic: "Kantor → PIC",
  office_to_muthowif: "Kantor → Muthowif",
  pic_to_pic: "PIC → PIC",
  pic_to_muthowif: "PIC → Muthowif",
  muthowif_to_pic: "Muthowif → PIC",
  pic_to_office: "PIC → Kantor",
}

export default function LegacyTransferPage() {
  const { db } = useStore()
  const [status, setStatus] = React.useState("all")
  const [person, setPerson] = React.useState("all")
  const rows = db.transfers
    .filter((t) => status === "all" || t.status === status)
    .filter((t) => person === "all" || [t.fromWalletId, t.toWalletId].includes(db.wallets.find((w) => w.personId === person)?.id ?? "x"))
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))

  const columns: ColumnDef<WalletTransfer>[] = [
    { id: "doc", header: "No.", accessorKey: "docNo", cell: ({ row }) => <span className="font-mono text-xs">{row.original.docNo}</span>, meta: { exportValue: (t) => t.docNo } },
    { id: "at", header: "Diminta", accessorKey: "requestedAt", cell: ({ row }) => <span className="whitespace-nowrap">{fmtDateTime(row.original.requestedAt)}</span>, meta: { exportValue: (t) => t.requestedAt } },
    { id: "type", header: "Jenis", accessorFn: (t) => TYPE_LABEL[t.transferType], meta: { exportValue: (t) => TYPE_LABEL[t.transferType] } },
    { id: "from", header: "Dari → Ke", accessorFn: (t) => walletLabel(db, t.fromWalletId), cell: ({ row }) => <div><p>{walletLabel(db, row.original.fromWalletId)} → {walletLabel(db, row.original.toWalletId)}</p><p className="text-xs text-muted-foreground">{kloterOf(db, row.original.kloterId)?.code} {row.original.note}</p>{row.original.rejectReason && <p className="text-xs text-destructive">Ditolak: {row.original.rejectReason}</p>}</div>, meta: { exportValue: (t) => `${walletLabel(db, t.fromWalletId)} → ${walletLabel(db, t.toWalletId)}` } },
    { id: "amt", header: "Jumlah", accessorFn: (t) => Number(t.amountSar), cell: ({ row }) => <Money value={row.original.amountSar} currency="SAR" />, meta: { align: "right", exportValue: (t) => t.amountSar } },
    { id: "status", header: "Status", accessorKey: "status", cell: ({ row }) => <StatusBadge status={row.original.status} />, meta: { exportValue: (t) => statusLabel(t.status) } },
  ]
  return (
    <>
      <PageHeader title="Riwayat transfer (lama)" description="Arsip transfer dari sistem lama. Sejak revisi v1.9 fitur kirim dana dihapus — dana masuk diinput sendiri oleh PIC/muthowif (lihat Dana masuk lapangan). Transfer yang masih menunggu saat itu dibatalkan otomatis." code="F-W03" />
      <DataTable
        data={rows}
        columns={columns}
        exportName="riwayat-transfer"
        toolbar={
          <>
            <SimpleSelect className="w-40" value={status} onChange={setStatus} options={[{ value: "all", label: "Semua status" }, ...["pending", "confirmed", "rejected", "cancelled"].map((s) => ({ value: s, label: statusLabel(s) }))]} />
            <SimpleSelect className="w-48" value={person} onChange={setPerson} options={[{ value: "all", label: "Semua orang" }, ...db.persons.filter((p) => p.personType !== "staff_id").map((p) => ({ value: p.id, label: personName(db, p.id) }))]} />
          </>
        }
      />
    </>
  )
}
