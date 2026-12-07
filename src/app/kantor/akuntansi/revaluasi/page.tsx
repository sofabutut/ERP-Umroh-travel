"use client"

import * as React from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { PageHeader, Section } from "@/components/shared/page-header"
import { SimpleSelect } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Money } from "@/components/shared/money"
import { StatusBadge } from "@/components/shared/status-badge"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { computeRevaluation, getRevaluationDetails, safeRate } from "@/lib/accounting"
import { accountName } from "@/lib/selectors"
import { D, formatRate, sum } from "@/lib/money"
import { fmtDate, fmtMonth, monthEnd } from "@/lib/dates"

/** F-J04 / F-56: pilih akhir bulan → pratinjau per akun+party → posting (sekali per bulan). */
export default function RevaluasiPage() {
  const { db, journals, user, actions } = useStore()
  const candidates = db.fiscalPeriods.filter((p) => p.period >= "2026-09" && monthEnd(p.period) < db.today)
  const [period, setPeriod] = React.useState(candidates.find((p) => !db.revaluations.some((r) => r.period === p.period && !r.isReversed))?.period ?? candidates.at(-1)?.period ?? "")
  const done = db.revaluations.find((r) => r.period === period && !r.isReversed)
  const date = period ? monthEnd(period) : ""
  const hasRate = period ? safeRate(db, "SAR", date) : null
  const preview = React.useMemo(() => {
    if (!period || done || !hasRate) return null
    try {
      return computeRevaluation(db, journals, date)
    } catch {
      return null
    }
  }, [db, journals, period, done, date, hasRate])
  const details = done ? getRevaluationDetails(db, done.id) : preview?.details ?? []
  const total = sum(details, (d) => d.diffUsd)

  return (
    <>
      <PageHeader title="Revaluasi kurs akhir bulan" description="Menyesuaikan nilai USD saldo IDR & SAR dengan kurs BI akhir bulan. Tidak dibalik; bulan berikutnya menyesuaikan dari nilai terakhir (BR-74)." code="F-J04 · F-56" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SimpleSelect className="w-52" value={period} onChange={setPeriod} options={candidates.map((p) => ({ value: p.period, label: `${fmtMonth(p.period)}${db.revaluations.some((r) => r.period === p.period && !r.isReversed) ? " ✓" : ""}` }))} />
        {done ? (
          <StatusBadge status="posted" label="Sudah diposting" />
        ) : (
          can(user, "revaluation.run") && (
            <ConfirmDialog
              title={`Posting revaluasi ${fmtMonth(period)}?`}
              description={`Jurnal J-20 bertanggal ${fmtDate(date)} dengan ${details.length} baris penyesuaian. Menjalankan dua kali untuk bulan yang sama ditolak.`}
              onConfirm={() => actions.runRevaluation(period)}
              trigger={<Button disabled={!preview || db.fiscalPeriods.find((p) => p.period === period)?.status === "closed"}>Posting revaluasi</Button>}
            />
          )
        )}
        {done && (
          <Link href={`/kantor/akuntansi/jurnal/${done.journalId}`} className="text-sm text-muted-foreground underline">Lihat jurnal</Link>
        )}
        {!hasRate && period && <span className="text-sm text-destructive">Kurs BI {fmtDate(date)} belum ada</span>}
      </div>
      <Section title={done ? `Rincian revaluasi ${fmtMonth(period)}` : `Pratinjau ${fmtMonth(period)}`} description="Per akun + party + mata uang asli (PRD 10.3)">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Akun</th>
                <th className="px-2 py-2 text-left font-medium">Party</th>
                <th className="px-2 py-2 text-right font-medium">Saldo asli</th>
                <th className="px-2 py-2 text-right font-medium">USD tercatat</th>
                <th className="px-2 py-2 text-right font-medium">Kurs BI</th>
                <th className="px-2 py-2 text-right font-medium">USD seharusnya</th>
                <th className="px-4 py-2 text-right font-medium">Selisih</th>
              </tr>
            </thead>
            <tbody>
              {details.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Tidak ada selisih</td></tr>}
              {details.map((d, i) => (
                <tr key={i} className="border-t">
                  <td className="px-4 py-2"><span className="font-mono text-xs">{d.accountCode}</span> {accountName(db, d.accountCode)}</td>
                  <td className="px-2 py-2">{d.partyLabel}</td>
                  <td className="px-2 py-2 text-right"><Money value={d.balanceOrig} currency={d.currency} /></td>
                  <td className="px-2 py-2 text-right"><Money value={d.bookedUsd} currency="USD" hideCode /></td>
                  <td className="num px-2 py-2 text-right text-xs">{formatRate(d.rate)}</td>
                  <td className="px-2 py-2 text-right"><Money value={d.targetUsd} currency="USD" hideCode /></td>
                  <td className="px-4 py-2 text-right font-medium"><Money value={d.diffUsd} currency="USD" hideCode signed /></td>
                </tr>
              ))}
            </tbody>
            {details.length > 0 && (
              <tfoot className="border-t bg-muted/30">
                <tr>
                  <td colSpan={6} className="px-4 py-2 font-semibold">Total ke 7-2000 ({D(total).isNegative() ? "rugi" : "laba"} kurs belum terealisasi)</td>
                  <td className="px-4 py-2 text-right font-semibold"><Money value={total} currency="USD" signed /></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Section>
    </>
  )
}
