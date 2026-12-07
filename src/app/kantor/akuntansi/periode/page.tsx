"use client"

import * as React from "react"
import Link from "next/link"
import { CheckCircle2, CircleX, Lock, LockOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader, Section } from "@/components/shared/page-header"
import { StatusBadge } from "@/components/shared/status-badge"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { personName, periodChecklist } from "@/lib/selectors"
import { fmtDate, fmtMonth } from "@/lib/dates"
import { cn } from "@/lib/utils"

/** F-J03 / F-55 Alur H: periode & tutup buku dengan checklist BR-78. */
export default function PeriodePage() {
  const { db, user, actions } = useStore()
  const periods = db.fiscalPeriods.filter((p) => p.period >= "2026-09")
  const firstOpen = periods.find((p) => p.status === "open")?.period
  const [sel, setSel] = React.useState(firstOpen ?? periods[0].period)
  const p = db.fiscalPeriods.find((x) => x.period === sel)!
  const c = periodChecklist(db, sel)
  const ended = p.endDate < db.today
  const lastClosed = [...periods].reverse().find((x) => x.status === "closed")?.period
  const items: { ok: boolean; label: string; detail?: React.ReactNode }[] = [
    { ok: c.prevClosed, label: "Periode sebelumnya sudah ditutup" },
    { ok: c.kloters.length === 0, label: "Semua kloter yang pulang bulan ini sudah settled/closed", detail: c.kloters.map((k) => <Link key={k.id} href={`/kantor/kloter/${k.id}`} className="mr-2 font-mono text-xs underline">{k.code}</Link>) },
    { ok: c.expenses.length === 0, label: "Tidak ada pengeluaran bertanggal bulan ini yang belum diproses (termasuk kloter yang masih berjalan)", detail: c.expenses.length ? `${c.expenses.length} baris: ${[...new Set(c.expenses.map((e) => personName(db, e.personId)))].join(", ")}` : undefined },
    { ok: c.honors.length === 0, label: "Tidak ada honor bertanggal bulan ini yang masih diajukan", detail: c.honors.length ? `${c.honors.length} honor` : undefined },
    { ok: c.reval, label: "Revaluasi kurs akhir bulan sudah dijalankan", detail: !c.reval && <Link href="/kantor/akuntansi/revaluasi" className="text-xs underline">Jalankan revaluasi →</Link> },
  ]
  return (
    <>
      <PageHeader title="Periode & tutup buku" description="Periode ditutup berurutan. Bulan dengan pengeluaran dari kloter yang masih berjalan baru bisa ditutup setelah kloter itu pulang & laporannya diproses (BR-78, keputusan K2)." code="F-J03 · F-55" />
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Section title="Periode 2026">
          <ul className="divide-y">
            {periods.map((x) => (
              <li key={x.period}>
                <button onClick={() => setSel(x.period)} className={cn("flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-muted/50", sel === x.period && "bg-muted")}>
                  <span className="font-medium">{fmtMonth(x.period)}</span>
                  <StatusBadge status={x.status} label={x.status === "closed" ? "Dikunci" : "Terbuka"} />
                </button>
              </li>
            ))}
          </ul>
        </Section>
        <div className="grid h-fit gap-4">
          <Section
            title={`Checklist ${fmtMonth(sel)}`}
            description={p.status === "closed" ? `Ditutup ${fmtDate(p.closedAt?.slice(0, 10))} oleh ${p.closedBy}` : ended ? "Bulan sudah berakhir" : "Bulan berjalan — belum bisa ditutup"}
            actions={
              <div className="flex gap-2">
                {p.status === "open" && can(user, "period.close") && (
                  <ConfirmDialog title={`Tutup periode ${fmtMonth(sel)}?`} description="Semua jurnal bertanggal di periode ini akan ditolak database setelah dikunci (BR-77)." confirmLabel="Tutup periode" onConfirm={() => actions.closePeriod(sel)} trigger={<Button disabled={!c.ok || !ended}><Lock /> Tutup periode</Button>} />
                )}
                {p.status === "closed" && can(user, "period.reopen") && sel === lastClosed && (
                  <ConfirmDialog title={`Buka kembali ${fmtMonth(sel)}?`} description="Hanya Owner. Alasan wajib dan tercatat di audit log (Bab 4.3)." reason reasonLabel="Alasan membuka periode" destructive confirmLabel="Buka periode" onConfirm={(r) => actions.reopenPeriod(sel, r)} trigger={<Button variant="outline"><LockOpen /> Buka kembali</Button>} />
                )}
              </div>
            }
          >
            <ul className="divide-y">
              {items.map((i) => (
                <li key={i.label} className="flex items-start gap-3 px-4 py-3">
                  {i.ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-label="OK" /> : <CircleX className="mt-0.5 size-5 shrink-0 text-destructive" aria-label="Belum" />}
                  <div className="text-sm">
                    <p>{i.label}</p>
                    {!i.ok && i.detail && <div className="mt-1 text-xs text-muted-foreground">{i.detail}</div>}
                  </div>
                </li>
              ))}
              <li className="flex items-start gap-3 px-4 py-3 text-sm text-muted-foreground">
                <span className="mt-0.5 size-5 shrink-0 text-center">i</span>
                <span>Dana masuk PIC bulan ini yang rekening asalnya belum dipilih: {c.untagged.length} (informasi saja — saldonya tertahan di akun 1-1390 sampai Finance memilih rekening).</span>
              </li>
            </ul>
          </Section>
          {p.reopenReason && (
            <Section title="Riwayat pembukaan"><p className="p-4 text-sm">Dibuka {fmtDate(p.reopenedAt?.slice(0, 10))} oleh {p.reopenedBy}: {p.reopenReason}</p></Section>
          )}
          <Section title="Tutup tahun (F-58)">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="max-w-xl text-sm text-muted-foreground">Memindahkan saldo akun pendapatan & beban ke 3-2000 Laba Ditahan (J-22). Laba Tahun Berjalan (3-3000) adalah akun virtual dan tidak diposting (BR-81).</p>
              <Button variant="outline" disabled title="Tersedia setelah Desember 2026 ditutup">Tutup tahun 2026</Button>
            </div>
          </Section>
        </div>
      </div>
    </>
  )
}
