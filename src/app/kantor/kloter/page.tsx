"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ColumnDef } from "@tanstack/react-table"
import { CalendarClock, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge, statusLabel } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { SimpleSelect } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { kloterPnl, travelOf, personName } from "@/lib/selectors"
import { fmtDate } from "@/lib/dates"
import { formatNumber } from "@/lib/money"
import { missingKloterTimes } from "@/lib/sales"
import type { Kloter } from "@/lib/types"

export default function KloterListPage() {
  const { db, journals, user, actions } = useStore()
  const router = useRouter()
  const [travel, setTravel] = React.useState("all")
  const [status, setStatus] = React.useState("all")
  const [pic, setPic] = React.useState("all")
  const rows = React.useMemo(
    () =>
      db.kloters
        .filter((k) => travel === "all" || k.travelId === travel)
        .filter((k) => status === "all" || k.status === status)
        .filter((k) => pic === "all" || db.picAssignments.some((a) => a.kloterId === k.id && a.personId === pic))
        .map((k) => ({ k, pnl: kloterPnl(db, journals, k.id), late: k.status === "returned" && !!k.settlementDueDate && db.today > k.settlementDueDate }))
        .sort((a, b) => b.k.arrivalDate.localeCompare(a.k.arrivalDate)),
    [db, journals, travel, status, pic],
  )
  const showProfit = can(user, "reports.view")

  const columns: ColumnDef<(typeof rows)[0]>[] = [
    { id: "code", header: "Kode", accessorFn: (r) => r.k.code, cell: ({ row }) => <span className="font-mono text-xs font-medium">{row.original.k.code}</span>, meta: { exportValue: (r) => r.k.code } },
    { id: "travel", header: "Travel", accessorFn: (r) => travelOf(db, r.k.travelId)?.name, cell: ({ row }) => <div className="min-w-0"><p className="truncate font-medium">{travelOf(db, row.original.k.travelId)?.name}</p><p className="truncate text-xs text-muted-foreground">{row.original.k.label}</p></div>, meta: { exportValue: (r) => travelOf(db, r.k.travelId)?.name ?? "" } },
    { id: "dates", header: "Tanggal", accessorFn: (r) => r.k.arrivalDate, cell: ({ row }) => {
        const k = row.original.k
        const missing = missingKloterTimes(k)
        return (
          <span className="whitespace-nowrap">
            {fmtDate(k.arrivalDate)}{k.arrivalTime && <span className="text-muted-foreground"> {k.arrivalTime}</span>} – {fmtDate(k.returnDate)}{k.returnTime && <span className="text-muted-foreground"> {k.returnTime}</span>}
            {missing.length > 0 && <span className="block text-[11px] text-warning-foreground dark:text-warning">Belum diisi: {missing.join(" & ")}</span>}
          </span>
        )
      }, meta: { exportValue: (r) => `${r.k.arrivalDate}${r.k.arrivalTime ? " " + r.k.arrivalTime : ""} s.d. ${r.k.returnDate}${r.k.returnTime ? " " + r.k.returnTime : ""}` } },
    { id: "pax", header: "Pax", accessorFn: (r) => r.k.pax, meta: { align: "right", exportValue: (r) => r.k.pax } },
    { id: "status", header: "Status", accessorFn: (r) => r.k.status, cell: ({ row }) => <div className="flex flex-wrap gap-1"><StatusBadge status={row.original.k.status} />{row.original.late && <StatusBadge status="overdue" />}</div>, meta: { exportValue: (r) => statusLabel(r.k.status) } },
    { id: "cost", header: "Total biaya", accessorFn: (r) => Number(r.pnl.cost), cell: ({ row }) => <Money value={row.original.pnl.cost} currency="USD" hideCode />, meta: { align: "right", exportValue: (r) => r.pnl.cost.toFixed(2) } },
    ...(showProfit
      ? ([
          { id: "profit", header: "Laba", accessorFn: (r) => Number(r.pnl.gross), cell: ({ row }) => <div className="flex flex-col items-end"><Money value={row.original.pnl.gross} currency="USD" hideCode signed className="font-medium" /><span className="text-[11px] text-muted-foreground">{row.original.pnl.recognized ? `${formatNumber(row.original.pnl.margin, 1)}%` : "estimasi"}</span></div>, meta: { align: "right", exportValue: (r) => r.pnl.gross.toFixed(2) } },
        ] as ColumnDef<(typeof rows)[0]>[])
      : []),
  ]

  const statuses: Kloter["status"][] = ["draft", "confirmed", "departed", "returned", "settled", "closed", "cancelled"]
  return (
    <>
      <PageHeader
        title="Kloter"
        description="Setiap kloter diperlakukan sebagai proyek: pendapatan, biaya, dan laba sendiri."
        code="F-K01 · F-27"
        actions={
          <>
            {can(user, "kloter.write") && (
              <Button variant="outline" onClick={() => actions.runDailyJob()} title="Simulasi job harian 00:30 waktu Saudi">
                <CalendarClock /> Jalankan job harian
              </Button>
            )}
            {can(user, "kloter.write") && (
              <Button asChild>
                <Link href="/kantor/kloter/baru"><Plus /> Kloter baru</Link>
              </Button>
            )}
          </>
        }
      />
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Cari kode, travel, label…"
        exportName="daftar-kloter"
        onRowClick={(r) => router.push(`/kantor/kloter/${r.k.id}`)}
        toolbar={
          <>
            <SimpleSelect className="w-44" value={travel} onChange={setTravel} options={[{ value: "all", label: "Semua travel" }, ...db.travels.map((t) => ({ value: t.id, label: t.name }))]} />
            <SimpleSelect className="w-40" value={status} onChange={setStatus} options={[{ value: "all", label: "Semua status" }, ...statuses.map((s) => ({ value: s, label: statusLabel(s) }))]} />
            <SimpleSelect className="w-44" value={pic} onChange={setPic} options={[{ value: "all", label: "Semua PIC" }, ...db.persons.filter((p) => p.personType === "pic").map((p) => ({ value: p.id, label: personName(db, p.id) }))]} />
          </>
        }
      />
    </>
  )
}
