"use client"

import * as React from "react"

import Link from "next/link"
import { ArrowLeft, Download, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useStore } from "@/lib/store"
import { fmtDateTime } from "@/lib/dates"
import { cn } from "@/lib/utils"
import { downloadXlsx } from "@/lib/xlsx"

export type Cell = string | number
/** v1.7: ekspor laporan sebagai file Excel asli (.xlsx), bukan CSV. Baris 0-2 = kop, baris 4 = header tabel. */
export function downloadReportXlsx(name: string, kop: string[], rows: Cell[][]) {
  const all: Cell[][] = [...kop.map((k) => [k]), [], ...rows]
  downloadXlsx(name, [{ name: name.slice(0, 31), rows: all, boldRows: [0, 1, kop.length + 1], freezeRows: kop.length + 2 }])
}

/** Kop laporan: nama perusahaan, judul, parameter, tanggal cetak, user pencetak (PRD 13.3). */
export function ReportFrame({ code, title, params, controls, exportRows, children, warning }: { code: string; title: string; params: string; controls?: React.ReactNode; exportRows?: Cell[][]; children: React.ReactNode; warning?: React.ReactNode }) {
  const { db, user } = useStore()
  // waktu cetak dibaca setelah mount (Next.js menolak `new Date()` saat render)
  const [printedAt, setPrintedAt] = React.useState<string | null>(null)
  React.useEffect(() => {
    const tick = () => setPrintedAt(new Date().toISOString())
    tick()
    window.addEventListener("beforeprint", tick)
    return () => window.removeEventListener("beforeprint", tick)
  }, [])
  return (
    <>
      <div className="print:hidden">
        <Link href="/kantor/laporan" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Semua laporan</Link>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="mr-auto">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl"><span className="mr-2 font-mono text-base text-muted-foreground">{code}</span>{title}</h1>
          </div>
          {controls}
          {exportRows && <Button variant="outline" onClick={() => downloadReportXlsx(`${code}-${title}`, [db.settings.companyName, title, params], exportRows)}><Download /> Excel</Button>}
          <Button variant="outline" onClick={() => window.print()}><Printer /> Cetak / PDF</Button>
        </div>
      </div>
      <article className="rounded-xl border bg-card print:rounded-none print:border-0">
        <header className="flex flex-wrap items-start justify-between gap-2 border-b px-5 py-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{db.settings.companyName}</p>
            <p className="text-lg font-semibold">{title}</p>
            <p className="text-sm text-muted-foreground">{params} · dalam USD kecuali disebut lain</p>
          </div>
          <p className="text-right text-[11px] text-muted-foreground">Dicetak {printedAt ? fmtDateTime(printedAt) : "—"}<br />oleh {user?.name}</p>
        </header>
        {warning}
        <div className="overflow-x-auto">{children}</div>
      </article>
    </>
  )
}

export function RTable({ head, children, className }: { head: { label: string; right?: boolean }[]; children: React.ReactNode; className?: string }) {
  return (
    <table className={cn("w-full text-sm", className)}>
      <thead className="bg-muted/50 text-xs text-muted-foreground">
        <tr>
          {head.map((h, i) => (
            <th key={i} className={cn("px-3 py-2 font-medium first:pl-5 last:pr-5", h.right ? "text-right" : "text-left")}>{h.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

export function RRow({ cells, bold, indent, muted, top }: { cells: React.ReactNode[]; bold?: boolean; indent?: boolean; muted?: boolean; top?: boolean }) {
  return (
    <tr className={cn("border-t", bold && "font-semibold", muted && "text-muted-foreground", top && "border-t-2 border-foreground/20")}>
      {cells.map((c, i) => (
        <td key={i} className={cn("px-3 py-1.5 first:pl-5 last:pr-5", i > 0 && "num text-right", i === 0 && indent && "pl-9!")}>{c}</td>
      ))}
    </tr>
  )
}
