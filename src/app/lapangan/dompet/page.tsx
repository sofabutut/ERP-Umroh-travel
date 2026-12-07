"use client"

import * as React from "react"
import { Input } from "@/components/ui/input"
import { Card, FieldTitle } from "@/components/field/field-bits"
import { useMe } from "@/components/field/use-me"
import { SimpleSelect } from "@/components/shared/form-bits"
import { StatusBadge } from "@/components/shared/status-badge"
import { useStore } from "@/lib/store"
import { kloterOf, walletLedger } from "@/lib/selectors"
import { fmtDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"

/** P-09 / M-06 Riwayat dompet: mutasi berurutan dengan saldo berjalan, filter kloter & tanggal. */
export default function RiwayatDompetPage() {
  const { db } = useStore()
  const { wallet, kloters, bal, isPic } = useMe()
  const [k, setK] = React.useState("all")
  const [from, setFrom] = React.useState("")
  if (!wallet || !bal) return null
  const rows = walletLedger(db, wallet.id).filter((r) => (k === "all" || r.kloterId === k) && (!from || r.occurredOn >= from)).reverse()
  return (
    <>
      <FieldTitle title={isPic ? "Riwayat dompet" : "Riwayat dompet operasional"} sub={isPic ? `Saldo sekarang ${formatMoney(bal.balance, "SAR")}` : `Saldo operasional ${formatMoney(bal.balance, "SAR")} · sisa tiap kloter pindah ke dompet honor saat ditutup`} code={isPic ? "P-09" : "M-06"} />
      <div className="mb-3 grid grid-cols-2 gap-2">
        <SimpleSelect value={k} onChange={setK} className="h-11" options={[{ value: "all", label: "Semua kloter" }, ...kloters.map((x) => ({ value: x.id, label: x.code }))]} />
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-11" aria-label="Sejak tanggal" />
      </div>
      <Card className="divide-y p-0">
        {rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Tidak ada mutasi</p>}
        {rows.map((r) => (
          <div key={r.key} className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm">{r.description}</p>
              <p className="text-xs text-muted-foreground">{fmtDate(r.occurredOn)} · {r.docNo}{r.kloterId ? ` · ${kloterOf(db, r.kloterId)?.code}` : ""}</p>
              {r.docType === "expense" && <StatusBadge status={r.status} className="mt-1" />}
            </div>
            <div className="text-right">
              <p className={cn("num text-sm font-semibold", r.inSar.greaterThan(0) ? "text-success" : "")}>{r.inSar.greaterThan(0) ? "+" : "−"}{formatMoney(r.inSar.greaterThan(0) ? r.inSar : r.outSar, "SAR", { hideCode: true })}</p>
              <p className="num text-xs text-muted-foreground">saldo {formatMoney(r.balance!, "SAR", { hideCode: true })}</p>
            </div>
          </div>
        ))}
      </Card>
    </>
  )
}
