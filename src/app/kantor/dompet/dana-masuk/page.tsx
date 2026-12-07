"use client"

import * as React from "react"
import Link from "next/link"
import type { ColumnDef } from "@tanstack/react-table"
import { AlertTriangle } from "lucide-react"
import { PageHeader, Section } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { SimpleSelect } from "@/components/shared/form-bits"
import { StatCard } from "@/components/shared/stat-card"
import { INTAKE_SOURCE_LABEL, useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { kloterOf, muthowifFundingCheck, personName, untaggedIntakes } from "@/lib/selectors"
import { fmtDate, fmtDateTime } from "@/lib/dates"
import { formatMoney, sum } from "@/lib/money"
import type { FundIntake } from "@/lib/types"

const KIND_LABEL: Record<FundIntake["kind"], string> = { office_to_pic: "Kantor → PIC", pic_to_muthowif: "PIC → Muthowif" }

/** F-W03 (revisi v1.9): semua dana masuk yang diinput sendiri oleh PIC / muthowif.
 *  Finance memilih rekening kantor asal dana PIC (J-05b) dan memantau selisih dana PIC → muthowif. */
export default function DanaMasukLapanganPage() {
  const { db, user, actions } = useStore()
  const [kind, setKind] = React.useState("all")
  const [state, setState] = React.useState("all")
  const [person, setPerson] = React.useState("all")
  const write = can(user, "transfer.office")
  const untagged = untaggedIntakes(db)
  const rows = (db.fundIntakes ?? [])
    .filter((f) => kind === "all" || f.kind === kind)
    .filter((f) => state === "all" || (state === "untagged" ? f.kind === "office_to_pic" && !f.sourceAccount : f.kind !== "office_to_pic" || Boolean(f.sourceAccount)))
    .filter((f) => person === "all" || f.personId === person)
    .sort((a, b) => b.receivedDate.localeCompare(a.receivedDate) || b.createdAt.localeCompare(a.createdAt))

  const gaps = db.kloters
    .flatMap((k) => muthowifFundingCheck(db, k.id).map((r) => ({ ...r, kloterId: k.id })))
    .filter((r) => !r.gap.isZero())

  const columns: ColumnDef<FundIntake>[] = [
    { id: "doc", header: "No.", accessorKey: "docNo", cell: ({ row }) => <span className="font-mono text-xs">{row.original.docNo}</span>, meta: { exportValue: (f) => f.docNo } },
    { id: "date", header: "Tgl terima", accessorKey: "receivedDate", cell: ({ row }) => <span className="whitespace-nowrap">{fmtDate(row.original.receivedDate)}</span>, meta: { exportValue: (f) => f.receivedDate } },
    { id: "kind", header: "Jenis", accessorFn: (f) => KIND_LABEL[f.kind], meta: { exportValue: (f) => KIND_LABEL[f.kind] } },
    {
      id: "who",
      header: "Penerima",
      accessorFn: (f) => personName(db, f.personId),
      cell: ({ row }) => {
        const f = row.original
        return (
          <div>
            <p>{personName(db, f.personId)}</p>
            <p className="text-xs text-muted-foreground">{f.kloterId && <Link className="underline-offset-2 hover:underline" href={`/kantor/kloter/${f.kloterId}`}>{kloterOf(db, f.kloterId)?.code}</Link>}{f.fromPersonId && ` · dari ${personName(db, f.fromPersonId)}`}{(f.kloterId || f.fromPersonId) && " · "}{f.note}</p>
            <p className="text-[11px] text-muted-foreground">Diinput {fmtDateTime(f.createdAt)}</p>
          </div>
        )
      },
      meta: { exportValue: (f) => personName(db, f.personId) },
    },
    { id: "amt", header: "Jumlah", accessorFn: (f) => Number(f.amountSar), cell: ({ row }) => <Money value={row.original.amountSar} currency="SAR" />, meta: { align: "right", exportValue: (f) => f.amountSar } },
    {
      id: "src",
      header: "Rekening asal (Finance)",
      accessorFn: (f) => (f.sourceAccount ? INTAKE_SOURCE_LABEL[f.sourceAccount] : ""),
      cell: ({ row }) => {
        const f = row.original
        if (f.kind !== "office_to_pic") return <span className="text-xs text-muted-foreground">Tanpa jurnal — biaya dari pengeluaran PIC “Dana ke Muthowif”</span>
        if (!write) return f.sourceAccount ? INTAKE_SOURCE_LABEL[f.sourceAccount] : <StatusBadge status="pending" label="Belum dipilih" />
        return (
          <div className="grid gap-1">
            <SimpleSelect className="h-8 w-52" value={f.sourceAccount ?? ""} placeholder="Pilih rekening…" onChange={(v) => actions.setIntakeSource(f.id, v as "CASH_SAR" | "BANK_USD")} options={Object.entries(INTAKE_SOURCE_LABEL).map(([value, label]) => ({ value, label }))} />
            {f.sourceSetBy && <span className="text-[11px] text-muted-foreground">{f.sourceSetBy} · {fmtDateTime(f.sourceSetAt)}</span>}
          </div>
        )
      },
      meta: { exportValue: (f) => (f.kind !== "office_to_pic" ? "-" : f.sourceAccount ? INTAKE_SOURCE_LABEL[f.sourceAccount] : "Belum dipilih") },
    },
  ]

  return (
    <>
      <PageHeader title="Dana masuk lapangan" description="PIC & muthowif mencatat sendiri dana yang mereka terima; saldo langsung bertambah. Finance cukup memilih rekening kantor asal dana PIC. Sebelum dipilih, dana tercatat di akun 1-1390 Dana Lapangan Belum Ditandai Rekening." code="F-W03" />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Belum dipilih rekeningnya" value={`${untagged.length} dana masuk`} sub={formatMoney(sum(untagged, (f) => f.amountSar), "SAR")} tone={untagged.length ? "warning" : "default"} />
        <StatCard label="Total dana masuk PIC" value={<Money value={sum((db.fundIntakes ?? []).filter((f) => f.kind === "office_to_pic"), (f) => f.amountSar)} currency="SAR" />} />
        <StatCard label="Selisih PIC ↔ muthowif" value={`${gaps.length} muthowif`} sub="Dana yang dicatat PIC ≠ yang diinput muthowif" tone={gaps.length ? "warning" : "default"} />
      </div>
      <DataTable
        data={rows}
        columns={columns}
        exportName="dana-masuk-lapangan"
        emptyText="Belum ada dana masuk"
        toolbar={
          <>
            <SimpleSelect className="w-44" value={state} onChange={setState} options={[{ value: "all", label: "Semua" }, { value: "untagged", label: "Belum dipilih rekening" }, { value: "tagged", label: "Sudah lengkap" }]} />
            <SimpleSelect className="w-40" value={kind} onChange={setKind} options={[{ value: "all", label: "Semua jenis" }, ...Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))]} />
            <SimpleSelect className="w-52" value={person} onChange={setPerson} options={[{ value: "all", label: "Semua orang" }, ...db.persons.filter((p) => p.personType === "pic" || p.personType === "muthowif").map((p) => ({ value: p.id, label: personName(db, p.id) }))]} />
          </>
        }
      />
      <Section className="mt-6" title="Selisih dana PIC → muthowif" description="Biaya kloter memakai angka yang dicatat PIC (pengeluaran “Dana ke Muthowif”). Saldo operasional muthowif memakai angka yang diinput muthowif. Selisih perlu dicek ke PIC & muthowif.">
        {gaps.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">Tidak ada selisih.</p>
        ) : (
          <ul className="divide-y">
            {gaps.map((g) => (
              <li key={g.kloterId + g.personId} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span className="flex items-center gap-2"><AlertTriangle className="size-4 text-warning" /><Link className="font-medium underline-offset-2 hover:underline" href={`/kantor/kloter/${g.kloterId}`}>{kloterOf(db, g.kloterId)?.code}</Link> · {personName(db, g.personId)}</span>
                <span className="num text-muted-foreground">PIC {formatMoney(g.picRecorded, "SAR")} · muthowif {formatMoney(g.muthowifRecorded, "SAR")} · <b className="text-foreground">selisih {formatMoney(g.gap, "SAR")}</b></span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  )
}
