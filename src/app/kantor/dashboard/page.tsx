"use client"

import * as React from "react"
import Link from "next/link"
import Decimal from "decimal.js"
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Banknote, Clock, Coins, Landmark, Plane, ReceiptText, TrendingUp, Users, Wallet } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PageHeader, Section } from "@/components/shared/page-header"
import { StatCard } from "@/components/shared/stat-card"
import { Money } from "@/components/shared/money"
import { StatusBadge } from "@/components/shared/status-badge"
import { useStore } from "@/lib/store"
import { accountBalance, profitAndLoss, findRate } from "@/lib/accounting"
import { allWalletBalances, kloterPaymentSummary, kloterPnl, pendingFinanceExpenses, periodChecklist, travelBalances, travelOf, personName, untaggedIntakes } from "@/lib/selectors"
import { D, formatMoney, formatNumber } from "@/lib/money"
import { addDays, daysBetween, fmtDate, fmtMonth, monthEnd } from "@/lib/dates"
import { cn } from "@/lib/utils"

export default function DashboardPage() {
  const { user } = useStore()
  const isFinance = user?.roles.includes("finance")
  return (
    <>
      <PageHeader title="Dashboard" description="Kondisi keuangan perusahaan dalam USD, dihitung langsung dari jurnal." code="O-01 · F-D01" />
      <Tabs defaultValue={isFinance ? "finance" : "exec"}>
        <TabsList>
          <TabsTrigger value="exec">Eksekutif</TabsTrigger>
          <TabsTrigger value="finance">Finance</TabsTrigger>
        </TabsList>
        <TabsContent value="exec" className="mt-4">
          <ExecDashboard />
        </TabsContent>
        <TabsContent value="finance" className="mt-4">
          <FinanceDashboard />
        </TabsContent>
      </Tabs>
    </>
  )
}

function useMonths(today: string, n: number) {
  return React.useMemo(() => {
    const out: string[] = []
    const d = new Date(today + "T00:00:00Z")
    for (let i = n - 1; i >= 0; i--) {
      const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1))
      out.push(x.toISOString().slice(0, 7))
    }
    return out
  }, [today, n])
}

function ExecDashboard() {
  const { db, journals } = useStore()
  const today = db.today
  const period = today.slice(0, 7)
  const months = useMonths(today, 12)
  const prev = months[months.length - 2]
  const pnlNow = profitAndLoss(db, journals, period + "-01", today)
  const pnlPrev = profitAndLoss(db, journals, prev + "-01", monthEnd(prev))
  const delta = pnlNow.net.minus(pnlPrev.net)

  const grossSeries = months.map((m) => {
    const p = profitAndLoss(db, journals, m + "-01", monthEnd(m))
    return { month: fmtMonth(m).slice(0, 3), full: fmtMonth(m), gross: Number(p.gross.toFixed(2)) }
  })

  const bank = accountBalance(journals, "1-1100")
  const idr = accountBalance(journals, "1-1200")
  const sar = accountBalance(journals, "1-1300")
  const wallets = allWalletBalances(db)
  const fieldSar = wallets.reduce((a, w) => a.plus(w.balance), new Decimal(0))
  const sarRate = findRate(db, today)
  const fieldUsd = sarRate ? fieldSar.times(D(sarRate.sarIdr).div(D(sarRate.usdIdr))) : new Decimal(0)

  const travelRows = db.travels.map((t) => ({ t, ...travelBalances(db, journals, t.id) }))
  const arTotal = travelRows.reduce((a, r) => a.plus(r.ar), new Decimal(0))
  const active = db.kloters.filter((k) => k.status === "confirmed" || k.status === "departed")

  const doneThisMonth = db.kloters.filter((k) => ["returned", "settled", "closed"].includes(k.status) && k.returnDate.startsWith(period)).map((k) => kloterPnl(db, journals, k.id))

  // konsentrasi pelanggan 12 bulan
  const from = months[0] + "-01"
  const revByTravel = new Map<string, Decimal>()
  for (const e of journals)
    if (e.entryDate >= from && e.entryDate <= today)
      for (const l of e.lines)
        if (l.accountCode.startsWith("4-") && l.partyId) revByTravel.set(l.partyId, (revByTravel.get(l.partyId) ?? new Decimal(0)).plus(D(l.creditUsd)).minus(D(l.debitUsd)))
  const revTotal = [...revByTravel.values()].reduce((a, b) => a.plus(b), new Decimal(0))
  const concentration = [...revByTravel.entries()]
    .map(([id, v]) => ({ name: travelOf(db, id)?.code ?? id, full: travelOf(db, id)?.name ?? id, pct: revTotal.isZero() ? 0 : Number(v.div(revTotal).times(100).toFixed(1)), usd: v }))
    .sort((a, b) => b.pct - a.pct)

  const fxYear = accountBalance(journals, (c) => c === "7-1000" || c === "7-2000", { from: today.slice(0, 4) + "-01-01" }).usd.negated()
  const fxMonth = accountBalance(journals, (c) => c === "7-1000" || c === "7-2000", { from: period + "-01" }).usd.negated()

  const warnings = useWarnings()

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={`Laba bersih ${fmtMonth(period)}`}
          icon={<TrendingUp />}
          value={<Money value={pnlNow.net} currency="USD" signed />}
          sub={
            <span className={cn("inline-flex items-center gap-1", delta.isNegative() ? "text-destructive" : "text-success")}>
              {delta.isNegative() ? <ArrowDownRight className="size-3" /> : <ArrowUpRight className="size-3" />}
              {formatMoney(delta.abs(), "USD")} vs {fmtMonth(prev)}
            </span>
          }
          href="/kantor/laporan/R-01"
        />
        <StatCard label="Uang di tangan lapangan" icon={<Wallet />} value={<Money value={fieldSar} currency="SAR" />} sub={`≈ ${formatMoney(fieldUsd, "USD")} · ${wallets.length} dompet PIC & muthowif`} href="/kantor/dompet" />
        <StatCard label="Piutang travel" icon={<Coins />} value={<Money value={arTotal} currency="USD" />} sub={`${travelRows.filter((r) => r.ar.greaterThan(0)).length} travel punya piutang`} href="/kantor/laporan/R-11" />
        <StatCard label="Kloter aktif" icon={<Plane />} value={`${active.length} kloter`} sub={`${active.reduce((a, k) => a + k.pax, 0)} pax (dikonfirmasi + berangkat)`} href="/kantor/kloter" />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Bank USD" icon={<Landmark />} value={<Money value={bank.usd} currency="USD" />} href="/kantor/kas-bank" />
        <StatCard label="Kas IDR (kas kecil)" icon={<Banknote />} value={<Money value={idr.orig.IDR ?? 0} currency="IDR" />} sub={`≈ ${formatMoney(idr.usd, "USD")}`} href="/kantor/kas-bank" />
        <StatCard label="Kas SAR kantor" icon={<Banknote />} value={<Money value={sar.orig.SAR ?? 0} currency="SAR" />} sub={`≈ ${formatMoney(sar.usd, "USD")}`} href="/kantor/kas-bank" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Section title="Laba kotor 12 bulan" description="Pendapatan − HPP per bulan (USD). Data ERP dimulai September 2026.">
          <GrossChart data={grossSeries} />
        </Section>
        <Section title="Konsentrasi pelanggan" description="Pangsa pendapatan per travel, 12 bulan terakhir">
          <ConcentrationChart data={concentration} />
        </Section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Section title={`Laba per kloter — pulang ${fmtMonth(period)}`} actions={<Link href="/kantor/laporan/R-06" className="text-xs text-muted-foreground hover:text-foreground">Laporan lengkap →</Link>}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Kloter</th>
                  <th className="px-2 py-2 text-left font-medium">Travel</th>
                  <th className="px-2 py-2 text-right font-medium">Pax</th>
                  <th className="px-2 py-2 text-right font-medium">Pendapatan</th>
                  <th className="px-2 py-2 text-right font-medium">HPP</th>
                  <th className="px-2 py-2 text-right font-medium">Laba</th>
                  <th className="px-4 py-2 text-right font-medium">Margin</th>
                </tr>
              </thead>
              <tbody>
                {doneThisMonth.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Belum ada kloter pulang bulan ini</td>
                  </tr>
                )}
                {doneThisMonth.map((p) => (
                  <tr key={p.kloter.id} className="border-t">
                    <td className="px-4 py-2">
                      <Link href={`/kantor/kloter/${p.kloter.id}`} className="font-mono text-xs font-medium hover:underline">{p.kloter.code}</Link>
                    </td>
                    <td className="px-2 py-2">{travelOf(db, p.kloter.travelId)?.code}</td>
                    <td className="num px-2 py-2 text-right">{p.kloter.pax}</td>
                    <td className="px-2 py-2 text-right"><Money value={p.revenue} currency="USD" hideCode /></td>
                    <td className="px-2 py-2 text-right"><Money value={p.cost} currency="USD" hideCode /></td>
                    <td className="px-2 py-2 text-right font-medium"><Money value={p.gross} currency="USD" hideCode signed /></td>
                    <td className="num px-4 py-2 text-right">{formatNumber(p.margin, 1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
        <div className="grid gap-4">
          <Section title="Peringatan">
            <ul className="divide-y">
              {warnings.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">Tidak ada peringatan</li>}
              {warnings.map((w, i) => (
                <li key={i}>
                  <Link href={w.href} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-muted/50">
                    <AlertTriangle className={cn("mt-0.5 size-4 shrink-0", w.level === "red" ? "text-destructive" : "text-warning")} aria-hidden />
                    <span className="text-sm">{w.text}</span>
                    <StatusBadge status={w.level === "red" ? "rejected" : "revision"} label={w.level === "red" ? "Kritis" : "Perhatian"} className="ml-auto" />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard label="Dampak kurs bulan ini" value={<Money value={fxMonth} currency="USD" signed />} sub="7-1000 + 7-2000" href="/kantor/laporan/R-13" />
            <StatCard label="Dampak kurs tahun ini" value={<Money value={fxYear} currency="USD" signed />} sub="Terealisasi + revaluasi" href="/kantor/laporan/R-13" />
          </div>
        </div>
      </div>

      <Section title="Piutang & deposit per travel" actions={<Link href="/kantor/laporan/R-11" className="text-xs text-muted-foreground hover:text-foreground">Detail →</Link>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Travel</th>
                <th className="px-2 py-2 text-right font-medium">Piutang</th>
                <th className="px-2 py-2 text-right font-medium">Deposit</th>
                <th className="px-4 py-2 text-right font-medium">Diterima di muka</th>
              </tr>
            </thead>
            <tbody>
              {travelRows
                .filter((r) => !r.ar.isZero() || !r.deposit.isZero() || !r.prepaid.isZero())
                .sort((a, b) => b.ar.comparedTo(a.ar))
                .map((r) => (
                  <tr key={r.t.id} className="border-t">
                    <td className="px-4 py-2">
                      <span className="font-medium">{r.t.name}</span>
                      {r.t.hasSpecialContract && <span className="ml-2 text-xs text-muted-foreground">kontrak khusus</span>}
                    </td>
                    <td className="px-2 py-2 text-right"><Money value={r.ar} currency="USD" hideCode /></td>
                    <td className="px-2 py-2 text-right"><Money value={r.deposit} currency="USD" hideCode /></td>
                    <td className="px-4 py-2 text-right"><Money value={r.prepaid} currency="USD" hideCode /></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  )
}

const grossConfig = { gross: { label: "Laba kotor", color: "var(--chart-1)" } } satisfies ChartConfig

function GrossChart({ data }: { data: { month: string; full: string; gross: number }[] }) {
  return (
    <div className="p-4">
      <ChartContainer config={grossConfig} className="h-64 w-full">
        <LineChart data={data} margin={{ left: 8, right: 16, top: 8 }} accessibilityLayer>
          <CartesianGrid vertical={false} strokeDasharray="0" className="stroke-border" />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${formatNumber(v / 1000, 0)}rb` : formatNumber(v, 0))} />
          <ChartTooltip cursor={{ strokeDasharray: "3 3" }} content={<ChartTooltipContent labelFormatter={(_, p) => p?.[0]?.payload?.full} formatter={(v) => <span className="num font-medium">{formatMoney(Number(v), "USD")}</span>} />} />
          <Line dataKey="gross" type="monotone" stroke="var(--color-gross)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--card)" }} activeDot={{ r: 5 }} />
        </LineChart>
      </ChartContainer>
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer">Lihat sebagai tabel</summary>
        <table className="mt-2 w-full">
          <tbody>
            {data.map((d) => (
              <tr key={d.full} className="border-t">
                <td className="py-1">{d.full}</td>
                <td className="num py-1 text-right">{formatMoney(d.gross, "USD")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

const concConfig = { pct: { label: "Pangsa", color: "var(--chart-1)" } } satisfies ChartConfig

function ConcentrationChart({ data }: { data: { name: string; full: string; pct: number; usd: Decimal }[] }) {
  if (!data.length) return <p className="p-6 text-sm text-muted-foreground">Belum ada pendapatan diakui.</p>
  return (
    <div className="p-4">
      <ChartContainer config={concConfig} className="w-full" style={{ height: Math.max(120, data.length * 44) }}>
        <BarChart data={data} layout="vertical" margin={{ left: 4, right: 48 }} barCategoryGap={8} accessibilityLayer>
          <XAxis type="number" hide domain={[0, 100]} />
          <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={44} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(_, p) => p?.[0]?.payload?.full} formatter={(v, _n, item) => <span className="num">{formatNumber(Number(v), 1)}% · {formatMoney((item.payload as { usd: Decimal }).usd, "USD")}</span>} />} />
          <Bar dataKey="pct" radius={4} maxBarSize={22}>
            {data.map((d, i) => (
              <Cell key={d.name} fill="var(--color-pct)" fillOpacity={i === 0 ? 1 : 0.55} />
            ))}
            <LabelList dataKey="pct" position="right" className="fill-foreground text-xs" formatter={(v: unknown) => `${formatNumber(Number(v), 1)}%`} />
          </Bar>
        </BarChart>
      </ChartContainer>
      {data[0] && data[0].pct >= 50 && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-warning-foreground dark:text-warning">
          <AlertTriangle className="size-3.5" /> {data[0].full} menyumbang {formatNumber(data[0].pct, 1)}% pendapatan — risiko konsentrasi tinggi.
        </p>
      )}
    </div>
  )
}

function useWarnings() {
  const { db, journals } = useStore()
  const out: { text: string; href: string; level: "red" | "yellow" }[] = []
  for (const k of db.kloters) {
    if (k.status === "returned" && k.settlementDueDate && db.today > k.settlementDueDate) out.push({ text: `${k.code} terlambat settlement (batas ${fmtDate(k.settlementDueDate)})`, href: `/kantor/kloter/${k.id}`, level: "red" })
    if ((k.status === "confirmed" || k.status === "draft") && daysBetween(db.today, k.arrivalDate) <= 7 && daysBetween(db.today, k.arrivalDate) >= 0) {
      const p = kloterPaymentSummary(db, journals, k.id)
      if (p.outstanding.greaterThan(0)) out.push({ text: `${k.code} berangkat ${fmtDate(k.arrivalDate)} belum lunas (${formatMoney(p.outstanding, "USD")})`, href: `/kantor/kloter/${k.id}`, level: "yellow" })
    }
  }
  for (const t of db.travels) {
    const lim = D(t.creditLimitUsd)
    if (lim.greaterThan(0) && travelBalances(db, journals, t.id).ar.greaterThan(lim)) out.push({ text: `${t.name} melewati batas kredit`, href: "/kantor/laporan/R-11", level: "red" })
  }
  for (const w of allWalletBalances(db)) {
    if (w.balance.greaterThan(0) && w.ageDays !== null && w.ageDays > db.settings.walletAgeAlertDays) out.push({ text: `Saldo ${personName(db, w.person.id)} tidak bergerak ${w.ageDays} hari`, href: "/kantor/dompet", level: "red" })
  }
  if (!db.exchangeRates.some((r) => r.rateDate === db.today)) out.push({ text: `Kurs BI ${fmtDate(db.today)} belum diinput`, href: "/kantor/master/kurs", level: "yellow" })
  return out
}

function FinanceDashboard() {
  const { db, journals } = useStore()
  const today = db.today
  const pendExp = pendingFinanceExpenses(db)
  const pendHon = db.honorPayments.filter((h) => h.status === "requested")
  const untagged = untaggedIntakes(db)
  const oldest = [...pendExp.map((e) => e.createdAt), ...pendHon.map((h) => h.paymentDate), ...untagged.map((f) => f.createdAt)].sort()[0]
  const stale = untagged.filter((f) => daysBetween(f.createdAt.slice(0, 10), today) >= 1)
  const toSettle = db.kloters.filter((k) => k.status === "returned")
  const wallets = allWalletBalances(db)
  const negative = wallets.filter((w) => w.balance.isNegative())
  const aged = wallets.filter((w) => w.balance.greaterThan(0) && w.ageDays !== null && w.ageDays > db.settings.walletAgeWarnDays)
  const rateToday = db.exchangeRates.find((r) => r.rateDate === today)
  const last = findRate(db, today)
  const prevPeriod = addDays(today.slice(0, 7) + "-01", -1).slice(0, 7)
  const prevP = db.fiscalPeriods.find((p) => p.period === prevPeriod)
  const check = periodChecklist(db, prevPeriod)
  const arKloters = db.kloters
    .filter((k) => ["returned", "settled", "closed"].includes(k.status))
    .map((k) => ({ k, ar: accountBalance(journals, "1-1500", { kloterId: k.id }).usd }))
    .filter((x) => x.ar.greaterThan(0))
    .sort((a, b) => a.k.returnDate.localeCompare(b.k.returnDate))
  const lowDeposit = db.travels
    .map((t) => {
      const next = db.kloters.filter((k) => k.travelId === t.id && k.status === "confirmed").sort((a, b) => a.arrivalDate.localeCompare(b.arrivalDate))[0]
      if (!next) return null
      const dep = travelBalances(db, journals, t.id).deposit
      const est = kloterPaymentSummary(db, journals, next.id)
      return dep.lessThan(est.outstanding) && dep.greaterThan(0) ? { t, dep, next, need: est.outstanding } : null
    })
    .filter(Boolean) as { t: (typeof db.travels)[0]; dep: Decimal; next: (typeof db.kloters)[0]; need: Decimal }[]
  const month = today.slice(0, 7)
  const noReceipt = db.persons
    .map((p) => {
      const ex = db.expenses.filter((e) => e.personId === p.id && e.expenseDate.startsWith(month) && e.status !== "cancelled")
      const no = ex.filter((e) => !e.hasReceipt)
      return { p, pct: ex.length ? (no.length / ex.length) * 100 : 0, n: ex.length }
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.pct - a.pct)

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Menunggu approval" icon={<ReceiptText />} value={`${pendExp.length + pendHon.length + untagged.length} item`} sub={`${pendExp.length} pengeluaran · ${pendHon.length} honor · ${untagged.length} rekening dana PIC${oldest ? ` · tertua ${fmtDate(oldest.slice(0, 10))}` : ""}`} href="/kantor/approval" tone={pendExp.length + pendHon.length ? "warning" : "default"} />
        <StatCard label="Dana PIC belum dipilih rekening > 24 jam" icon={<Clock />} value={`${stale.length} dana masuk`} sub={formatMoney(stale.reduce((a, f) => a.plus(D(f.amountSar)), new Decimal(0)), "SAR")} href="/kantor/dompet/dana-masuk" tone={stale.length ? "warning" : "default"} />
        <StatCard label="Reimburse terhutang" icon={<Users />} value={`${negative.length} orang`} sub={negative.map((w) => `${personName(db, w.person.id)} ${formatMoney(w.balance, "SAR")}`).join(" · ") || "Tidak ada saldo negatif"} href="/kantor/dompet" tone={negative.length ? "danger" : "default"} />
        <StatCard
          label="Kurs hari ini"
          icon={<Landmark />}
          value={rateToday ? "Sudah diinput" : "Belum diinput"}
          sub={last ? `Terakhir ${fmtDate(last.rateDate)}: USD/IDR ${formatNumber(last.usdIdr)} · SAR/IDR ${formatNumber(last.sarIdr)}` : "—"}
          href="/kantor/master/kurs"
          tone={rateToday ? "success" : "warning"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Kloter menuju settlement" description="Batas H+7 setelah pulang (BR-24)">
          <ul className="divide-y">
            {toSettle.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">Tidak ada kloter berstatus pulang</li>}
            {toSettle.map((k) => {
              const left = k.settlementDueDate ? daysBetween(today, k.settlementDueDate) : 0
              return (
                <li key={k.id}>
                  <Link href={`/kantor/kloter/${k.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50">
                    <span className="font-mono text-xs font-medium">{k.code}</span>
                    <span className="text-sm text-muted-foreground">{travelOf(db, k.travelId)?.code} · pulang {fmtDate(k.returnDate)}</span>
                    <StatusBadge status={left < 0 ? "overdue" : left <= 2 ? "revision" : "pending"} label={left < 0 ? `Lewat ${-left} hari` : `${left} hari lagi`} className="ml-auto" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </Section>
        <Section title={`Status periode ${fmtMonth(prevPeriod)}`} actions={<Link href="/kantor/akuntansi/periode" className="text-xs text-muted-foreground hover:text-foreground">Buka checklist →</Link>}>
          <div className="flex items-center gap-3 px-4 py-4">
            <StatusBadge status={prevP?.status === "closed" ? "closed" : "open"} label={prevP?.status === "closed" ? "Sudah ditutup" : "Belum ditutup"} />
            <span className="text-sm text-muted-foreground">
              {prevP?.status === "closed" ? `Ditutup ${fmtDate(prevP.closedAt?.slice(0, 10))} oleh ${prevP.closedBy}` : check.ok ? "Checklist hijau, siap ditutup" : "Checklist belum hijau"}
            </span>
          </div>
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Saldo dompet berumur" description={`> ${db.settings.walletAgeWarnDays} hari kuning, > ${db.settings.walletAgeAlertDays} hari merah (BR-41)`}>
          <ul className="divide-y">
            {aged.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">Semua dompet aktif</li>}
            {aged.map((w) => (
              <li key={w.wallet.id} className="flex items-center justify-between px-4 py-2 text-sm">
                <span>{personName(db, w.person.id)}</span>
                <StatusBadge status={w.ageDays! > db.settings.walletAgeAlertDays ? "rejected" : "revision"} label={`${w.ageDays} hari`} />
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Piutang jatuh tempo" description="Kloter sudah pulang dengan piutang, urut terlama">
          <ul className="divide-y">
            {arKloters.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">Tidak ada piutang</li>}
            {arKloters.map((x) => (
              <li key={x.k.id}>
                <Link href={`/kantor/kloter/${x.k.id}`} className="flex items-center justify-between gap-2 px-4 py-2 text-sm hover:bg-muted/50">
                  <span><span className="font-mono text-xs">{x.k.code}</span> · {travelOf(db, x.k.travelId)?.code}</span>
                  <Money value={x.ar} currency="USD" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Deposit menipis" description="Deposit < tagihan kloter terkonfirmasi berikutnya">
          <ul className="divide-y">
            {lowDeposit.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">Tidak ada</li>}
            {lowDeposit.map((x) => (
              <li key={x.t.id} className="px-4 py-2 text-sm">
                <p className="font-medium">{x.t.name}</p>
                <p className="text-xs text-muted-foreground">Deposit {formatMoney(x.dep, "USD")} · sisa tagihan {x.next.code} {formatMoney(x.need, "USD")}</p>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section title={`Pengeluaran tanpa nota — ${fmtMonth(month)}`} description="Persentase per orang (F-48)" actions={<Link href="/kantor/laporan/R-14" className="text-xs text-muted-foreground hover:text-foreground">R-14 →</Link>}>
        <ul className="grid gap-x-6 gap-y-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {noReceipt.map((x) => (
            <li key={x.p.id} className="grid gap-1">
              <div className="flex justify-between text-sm">
                <span>{personName(db, x.p.id)}</span>
                <span className="num text-muted-foreground">{formatNumber(x.pct, 0)}% dari {x.n}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className={cn("h-full rounded-full", x.pct > 30 ? "bg-warning" : "bg-chart-1")} style={{ width: `${Math.max(2, x.pct)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
