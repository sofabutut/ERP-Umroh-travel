"use client"

import Link from "next/link"
import { ArrowRight, FileBarChart } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { REPORTS } from "@/lib/reports-meta"

export default function LaporanIndexPage() {
  const groups = ["Keuangan", "Kloter", "Lapangan", "Travel & kurs"] as const
  return (
    <>
      <PageHeader title="Laporan" description="Semua angka dihitung dari jurnal & view dompet. Setiap laporan bisa diekspor ke Excel dan dicetak/PDF." code="F-R01 · Bab 13.3" />
      <div className="grid gap-6">
        {groups.map((g) => (
          <section key={g}>
            <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {REPORTS.filter((r) => r.group === g).map((r) => (
                <Link key={r.code} href={`/kantor/laporan/${r.code}`} className="group flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-ring/50">
                  <FileBarChart className="mt-0.5 size-5 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      <span className="mr-1.5 font-mono text-xs text-muted-foreground">{r.code}</span>
                      {r.title}
                      {r.phase && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">Fase 3</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">{r.desc}</p>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
