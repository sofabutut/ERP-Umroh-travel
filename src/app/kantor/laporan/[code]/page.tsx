"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import Decimal from "decimal.js"
import { AlertTriangle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { EmptyState } from "@/components/shared/page-header"
import { SimpleSelect } from "@/components/shared/form-bits"
import { Money } from "@/components/shared/money"
import { PhaseBadge, StatusBadge } from "@/components/shared/status-badge"
import { ReportFrame, RRow, RTable, type Cell } from "@/components/office/report-frame"
import { useStore } from "@/lib/store"
import { accountBalance, lineNet, profitAndLoss } from "@/lib/accounting"
import { allWalletBalances, categoryName, cityName, entitlements, kloterOf, kloterPnl, personName, travelBalances, travelOf } from "@/lib/selectors"
import { PHASE_LABEL, picAccountName, positionFullLabel } from "@/lib/positions"
import { D, formatMoney, formatNumber, sum } from "@/lib/money"
import { addDays, fmtDate } from "@/lib/dates"
import { REPORTS } from "@/lib/reports-meta"
import type { Account, JournalEntry } from "@/lib/types"

const n2 = (v: Decimal) => v.toFixed(2)
const fm = (v: Decimal | string) => formatMoney(v, "USD", { hideCode: true })

function useRange(defFrom?: string) {
  const { db } = useStore()
  const [from, setFrom] = React.useState(defFrom ?? db.today.slice(0, 7) + "-01")
  const [to, setTo] = React.useState(db.today)
  const ui = (
    <div className="flex items-center gap-1.5">
      <Input type="date" className="w-36" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Dari tanggal" />
      <span className="text-muted-foreground">–</span>
      <Input type="date" className="w-36" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Sampai tanggal" />
    </div>
  )
  return { from, to, ui, label: `${fmtDate(from)} – ${fmtDate(to)}` }
}
function useAsOf() {
  const { db } = useStore()
  const [asOf, setAsOf] = React.useState(db.today)
  return { asOf, ui: <Input type="date" className="w-40" value={asOf} onChange={(e) => setAsOf(e.target.value)} aria-label="Per tanggal" />, label: `Per ${fmtDate(asOf)}` }
}

export default function ReportPage() {
  const { code } = useParams<{ code: string }>()
  const meta = REPORTS.find((r) => r.code === code)
  if (!meta) return <EmptyState title="Laporan tidak ditemukan" />
  const C = COMPONENTS[code]
  return <C title={meta.title} code={code} />
}

type RP = { title: string; code: string }

// ---------------- R-01 Laba Rugi ----------------
function R01({ title, code }: RP) {
  const { db, journals } = useStore()
  const r = useRange("2026-09-01")
  const [cmp, setCmp] = React.useState("prev")
  const days = Math.max(1, (new Date(r.to).getTime() - new Date(r.from).getTime()) / 86400000 + 1)
  const cFrom = cmp === "year" ? String(Number(r.from.slice(0, 4)) - 1) + r.from.slice(4) : addDays(r.from, -days)
  const cTo = cmp === "year" ? String(Number(r.to.slice(0, 4)) - 1) + r.to.slice(4) : addDays(r.from, -1)
  const a = profitAndLoss(db, journals, r.from, r.to)
  const b = profitAndLoss(db, journals, cFrom, cTo)
  const showCmp = cmp !== "none"
  const exportRows: Cell[][] = [["Akun", "Periode ini", ...(showCmp ? ["Pembanding"] : [])]]
  const section = (cls: Account["accountClass"], label: string, sign: 1 | -1) => {
    const rows = a.rows.filter((x) => x.account.accountClass === cls).map((x) => ({ acc: x.account, v: x.amount.times(sign), c: b.rows.find((y) => y.account.code === x.account.code)!.amount.times(sign) })).filter((x) => !x.v.isZero() || !x.c.isZero())
    rows.forEach((x) => exportRows.push([`${x.acc.code} ${x.acc.name}`, n2(x.v), ...(showCmp ? [n2(x.c)] : [])]))
    return (
      <>
        <RRow cells={[label, "", ...(showCmp ? [""] : [])]} bold />
        {rows.map((x) => (
          <RRow key={x.acc.code} indent cells={[<span key="a"><span className="font-mono text-xs text-muted-foreground">{x.acc.code}</span> {x.acc.name}</span>, fm(x.v), ...(showCmp ? [<span key="c" className="text-muted-foreground">{fm(x.c)}</span>] : [])]} />
        ))}
      </>
    )
  }
  const total = (label: string, v: Decimal, c: Decimal) => {
    exportRows.push([label, n2(v), ...(showCmp ? [n2(c)] : [])])
    return <RRow top bold cells={[label, <Money key="v" value={v} currency="USD" hideCode signed />, ...(showCmp ? [<Money key="c" value={c} currency="USD" hideCode signed className="text-muted-foreground" />] : [])]} />
  }
  return (
    <ReportFrame code={code} title={title} params={`${r.label}${showCmp ? ` · pembanding ${fmtDate(cFrom)} – ${fmtDate(cTo)}` : ""}`} exportRows={exportRows} controls={<>{r.ui}<SimpleSelect className="w-44" value={cmp} onChange={setCmp} options={[{ value: "prev", label: "vs periode sebelumnya" }, { value: "year", label: "vs tahun lalu" }, { value: "none", label: "Tanpa pembanding" }]} /></>}>
      <RTable head={[{ label: "Akun" }, { label: "Periode ini", right: true }, ...(showCmp ? [{ label: "Pembanding", right: true }] : [])]}>
        {section("revenue", "Pendapatan", 1)}
        {section("cogs", "HPP Kloter", -1)}
        {total("Laba Kotor", a.gross, b.gross)}
        {section("expense", "Beban Operasional", -1)}
        {total("Laba Operasional", a.operating, b.operating)}
        {section("other", "Pendapatan / (Beban) Lain-lain", 1)}
        {total("Laba Bersih", a.net, b.net)}
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-02 Neraca ----------------
function R02({ title, code }: RP) {
  const { db, journals } = useStore()
  const a = useAsOf()
  const bal = (acc: Account) => accountBalance(journals, acc.code, { to: a.asOf }).usd
  const pick = (cls: Account["accountClass"]) => db.accounts.filter((x) => x.accountClass === cls && !x.isHeader && !x.isVirtual).map((x) => ({ acc: x, v: cls === "asset" ? bal(x) : bal(x).negated() })).filter((x) => !x.v.isZero())
  const assets = pick("asset")
  const liab = pick("liability")
  const eq = pick("equity")
  const pl = profitAndLoss(db, journals, "2000-01-01", a.asOf).net
  const ta = sum(assets, (x) => x.v)
  const tl = sum(liab, (x) => x.v)
  const te = sum(eq, (x) => x.v).plus(pl)
  const ok = ta.minus(tl.plus(te)).abs().lessThan(0.01)
  const exportRows: Cell[][] = [["Akun", "Saldo"], ...assets.map((x) => [`${x.acc.code} ${x.acc.name}`, n2(x.v)]), ["Total Aset", n2(ta)], ...liab.map((x) => [`${x.acc.code} ${x.acc.name}`, n2(x.v)]), ["Total Kewajiban", n2(tl)], ...eq.map((x) => [`${x.acc.code} ${x.acc.name}`, n2(x.v)]), ["3-3000 Laba Tahun Berjalan", n2(pl)], ["Total Ekuitas", n2(te)]]
  const block = (rows: typeof assets) => rows.map((x) => <RRow key={x.acc.code} indent cells={[<span key="a"><span className="font-mono text-xs text-muted-foreground">{x.acc.code}</span> {x.acc.name}</span>, fm(x.v)]} />)
  return (
    <ReportFrame code={code} title={title} params={a.label} controls={a.ui} exportRows={exportRows} warning={!ok && <p className="flex items-center gap-2 bg-destructive/10 px-5 py-2 text-sm text-destructive"><AlertTriangle className="size-4" /> Neraca tidak seimbang — selisih {fm(ta.minus(tl.plus(te)))}</p>}>
      <div className="grid lg:grid-cols-2 lg:divide-x">
        <RTable head={[{ label: "Aset" }, { label: "USD", right: true }]}>
          {block(assets)}
          <RRow top bold cells={["Total Aset", fm(ta)]} />
        </RTable>
        <RTable head={[{ label: "Kewajiban & Ekuitas" }, { label: "USD", right: true }]}>
          <RRow bold cells={["Kewajiban", ""]} />
          {block(liab)}
          <RRow bold cells={["Total Kewajiban", fm(tl)]} />
          <RRow bold cells={["Ekuitas", ""]} />
          {block(eq)}
          <RRow indent cells={[<span key="l"><span className="font-mono text-xs text-muted-foreground">3-3000</span> Laba Tahun Berjalan <span className="text-xs text-muted-foreground">(dihitung, BR-81)</span></span>, <Money key="v" value={pl} currency="USD" hideCode signed />]} />
          <RRow bold cells={["Total Ekuitas", fm(te)]} />
          <RRow top bold cells={[<span key="t" className="flex items-center gap-2">Total Kewajiban + Ekuitas {ok && <StatusBadge status="approved" label="Seimbang" />}</span>, fm(tl.plus(te))]} />
        </RTable>
      </div>
    </ReportFrame>
  )
}

// ---------------- R-03 Arus Kas ----------------
const CF_LABEL: Partial<Record<JournalEntry["sourceType"], string>> = {
  travel_receipt: "Penerimaan dari travel",
  wallet_transfer: "Pembayaran lapangan (transfer ke/dari PIC)",
  fund_intake: "Dana ke PIC lapangan",
  vendor_payment: "Pembayaran vendor",
  office_expense: "Biaya kantor",
  currency_exchange: "Tukar valuta (biaya bank & selisih kurs)",
  refund: "Refund ke travel",
  opening: "Saldo awal",
}
function R03({ title, code }: RP) {
  const { journals } = useStore()
  const r = useRange("2026-09-01")
  const cash = (c: string) => ["1-1100", "1-1200", "1-1300"].includes(c)
  const opening = accountBalance(journals, cash, { to: addDays(r.from, -1) }).usd
  const groups = new Map<string, Decimal>()
  for (const e of journals) {
    if (e.entryDate < r.from || e.entryDate > r.to) continue
    const v = e.lines.filter((l) => cash(l.accountCode)).reduce((a, l) => a.plus(lineNet(l)), new Decimal(0))
    if (v.isZero()) continue
    const k = CF_LABEL[e.sourceType] ?? "Lain-lain"
    groups.set(k, (groups.get(k) ?? new Decimal(0)).plus(v))
  }
  const rows = [...groups.entries()]
  const net = rows.reduce((a, [, v]) => a.plus(v), new Decimal(0))
  const exportRows: Cell[][] = [["Saldo kas awal", n2(opening)], ...rows.map(([k, v]) => [k, n2(v)]), ["Kenaikan (penurunan) kas", n2(net)], ["Saldo kas akhir", n2(opening.plus(net))]]
  return (
    <ReportFrame code={code} title={title} params={`${r.label} · metode langsung, akun 1-1100 + 1-1200 + 1-1300`} controls={r.ui} exportRows={exportRows}>
      <RTable head={[{ label: "Keterangan" }, { label: "USD", right: true }]}>
        <RRow bold cells={["Saldo kas & bank awal", fm(opening)]} />
        {rows.map(([k, v]) => <RRow key={k} indent cells={[k, <Money key="v" value={v} currency="USD" hideCode signed />]} />)}
        <RRow top bold cells={["Kenaikan (penurunan) kas", <Money key="v" value={net} currency="USD" hideCode signed />]} />
        <RRow bold cells={["Saldo kas & bank akhir", fm(opening.plus(net))]} />
      </RTable>
      <p className="border-t px-5 py-3 text-xs text-muted-foreground">Catatan: uang di dompet PIC/muthowif bukan kas kantor (akun 1-1400/1-1410), sehingga dana yang diterima PIC tercatat sebagai arus kas keluar setelah Finance memilih rekening asalnya.</p>
    </ReportFrame>
  )
}

// ---------------- R-04 Neraca Saldo ----------------
function R04({ title, code }: RP) {
  const { db, journals } = useStore()
  const a = useAsOf()
  const rows = db.accounts.filter((x) => !x.isHeader).map((x) => ({ acc: x, v: accountBalance(journals, x.code, { to: a.asOf }).usd })).filter((x) => !x.v.isZero())
  const td = sum(rows.filter((x) => x.v.greaterThan(0)), (x) => x.v)
  const tc = sum(rows.filter((x) => x.v.lessThan(0)), (x) => x.v.abs())
  return (
    <ReportFrame code={code} title={title} params={a.label} controls={a.ui} exportRows={[["Akun", "Debit", "Kredit"], ...rows.map((x) => [`${x.acc.code} ${x.acc.name}`, x.v.greaterThan(0) ? n2(x.v) : "", x.v.lessThan(0) ? n2(x.v.abs()) : ""]), ["Total", n2(td), n2(tc)]]}>
      <RTable head={[{ label: "Akun" }, { label: "Debit", right: true }, { label: "Kredit", right: true }]}>
        {rows.map((x) => (
          <RRow key={x.acc.code} cells={[<Link key="a" href={`/kantor/laporan/R-05?akun=${x.acc.code}`} className="hover:underline"><span className="font-mono text-xs text-muted-foreground">{x.acc.code}</span> {x.acc.name}</Link>, x.v.greaterThan(0) ? fm(x.v) : "", x.v.lessThan(0) ? fm(x.v.abs()) : ""]} />
        ))}
        <RRow top bold cells={[<span key="t" className="flex items-center gap-2">Total {td.equals(tc) ? <StatusBadge status="approved" label="Debit = Kredit" /> : <StatusBadge status="rejected" label="Tidak seimbang" />}</span>, fm(td), fm(tc)]} />
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-05 Buku Besar ----------------
function R05({ title, code }: RP) {
  const { db, journals } = useStore()
  const initial = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("akun") : null
  const [acc, setAcc] = React.useState(initial ?? "1-1400")
  const [party, setParty] = React.useState("all")
  const r = useRange("2026-09-01")
  const account = db.accounts.find((x) => x.code === acc)
  const pf = party === "all" ? undefined : party
  const open = accountBalance(journals, acc, { to: addDays(r.from, -1), partyId: pf })
  const lines: { e: JournalEntry; l: JournalEntry["lines"][0] }[] = []
  for (const e of journals) if (e.entryDate >= r.from && e.entryDate <= r.to) for (const l of e.lines) if (l.accountCode === acc && (!pf || l.partyId === pf)) lines.push({ e, l })
  let run = open.usd
  let runO = Object.values(open.orig).reduce((a, b) => a.plus(b), new Decimal(0))
  const fx = account?.allowedCurrencies.some((c) => c !== "USD")
  const partyOpts = account?.partyType === "person" ? db.persons.map((p) => ({ value: p.id, label: personName(db, p.id) })) : account?.partyType === "travel" ? db.travels.map((t) => ({ value: t.id, label: t.code })) : account?.partyType === "vendor" ? db.vendors.map((v) => ({ value: v.id, label: v.name })) : []
  const exportRows: Cell[][] = [["Tanggal", "Jurnal", "Memo", "Asli", "Debit", "Kredit", "Saldo"]]
  return (
    <ReportFrame
      code={code}
      title={`${title} ${acc} ${account?.name ?? ""}`}
      params={`${r.label}${pf ? ` · ${partyOpts.find((p) => p.value === pf)?.label}` : ""}`}
      exportRows={exportRows}
      controls={
        <>
          <SimpleSelect className="w-60" value={acc} onChange={(v) => { setAcc(v); setParty("all") }} options={db.accounts.filter((x) => !x.isHeader).map((x) => ({ value: x.code, label: `${x.code} ${x.name}` }))} />
          {partyOpts.length > 0 && <SimpleSelect className="w-44" value={party} onChange={setParty} options={[{ value: "all", label: "Semua party" }, ...partyOpts]} />}
          {r.ui}
        </>
      }
    >
      <RTable head={[{ label: "Tanggal" }, { label: "Jurnal / memo" }, ...(fx ? [{ label: "Jumlah asli", right: true }] : []), { label: "Debit", right: true }, { label: "Kredit", right: true }, { label: "Saldo USD", right: true }]}>
        <tr className="border-t font-semibold"><td className="px-3 py-1.5 pl-5" colSpan={fx ? 5 : 4}>Saldo awal</td><td className="num px-3 py-1.5 pr-5 text-right">{fm(open.usd)}</td></tr>
        {lines.map(({ e, l }, i) => {
          run = run.plus(lineNet(l))
          runO = runO.plus(D(l.amountOrig))
          exportRows.push([e.entryDate, e.entryNo, e.memo, l.amountOrig + " " + l.currency, l.debitUsd, l.creditUsd, n2(run)])
          return (
            <tr key={i} className="border-t">
              <td className="px-3 py-1.5 pl-5 whitespace-nowrap">{fmtDate(e.entryDate)}</td>
              <td className="px-3 py-1.5"><Link href={`/kantor/akuntansi/jurnal/${e.id}`} className="font-mono text-xs hover:underline">{e.entryNo}</Link> <span className="text-muted-foreground">{e.memo}</span></td>
              {fx && <td className="num px-3 py-1.5 text-right"><Money value={l.amountOrig} currency={l.currency} /></td>}
              <td className="num px-3 py-1.5 text-right">{l.debitUsd !== "0.00" && fm(l.debitUsd)}</td>
              <td className="num px-3 py-1.5 text-right">{l.creditUsd !== "0.00" && fm(l.creditUsd)}</td>
              <td className="num px-3 py-1.5 pr-5 text-right">{fm(run)}</td>
            </tr>
          )
        })}
        <tr className="border-t-2 border-foreground/20 font-semibold"><td className="px-3 py-1.5 pl-5" colSpan={fx ? 5 : 4}>Saldo akhir{fx ? ` (asli ${formatNumber(runO)})` : ""}</td><td className="num px-3 py-1.5 pr-5 text-right">{fm(run)}</td></tr>
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-06 Laba per Kloter ----------------
function R06({ title, code }: RP) {
  const { db, journals } = useStore()
  const r = useRange("2026-09-01")
  const [travel, setTravel] = React.useState("all")
  const ks = db.kloters.filter((k) => k.returnDate >= r.from && k.returnDate <= r.to && (travel === "all" || k.travelId === travel)).sort((a, b) => a.returnDate.localeCompare(b.returnDate))
  const rows = ks.map((k) => kloterPnl(db, journals, k.id))
  const tot = { pax: rows.reduce((a, x) => a + x.kloter.pax, 0), rev: sum(rows, (x) => x.revenue), cost: sum(rows, (x) => x.cost), honor: sum(rows, (x) => x.honor), gross: sum(rows, (x) => x.gross) }
  return (
    <ReportFrame code={code} title={title} params={`Tanggal pulang ${r.label}`} controls={<>{r.ui}<SimpleSelect className="w-44" value={travel} onChange={setTravel} options={[{ value: "all", label: "Semua travel" }, ...db.travels.map((t) => ({ value: t.id, label: t.name }))]} /></>} exportRows={[["Kloter", "Travel", "Status", "Pax", "Pendapatan", "HPP", "Honor", "Laba", "Margin %", "Biaya/pax"], ...rows.map((x) => [x.kloter.code, travelOf(db, x.kloter.travelId)?.code ?? "", x.kloter.status, x.kloter.pax, n2(x.revenue), n2(x.cost), n2(x.honor), n2(x.gross), x.margin.toFixed(1), n2(x.costPerPax)])]}>
      <RTable head={[{ label: "Kloter" }, { label: "Pax", right: true }, { label: "Pendapatan", right: true }, { label: "HPP", right: true }, { label: "— honor", right: true }, { label: "Laba kotor", right: true }, { label: "Margin", right: true }, { label: "Biaya/pax", right: true }]}>
        {rows.map((x) => (
          <RRow key={x.kloter.id} cells={[<span key="k"><Link href={`/kantor/kloter/${x.kloter.id}`} className="font-mono text-xs font-medium hover:underline">{x.kloter.code}</Link> <span className="text-muted-foreground">{travelOf(db, x.kloter.travelId)?.code}</span> <StatusBadge status={x.kloter.status} /></span>, x.kloter.pax, fm(x.revenue), fm(x.cost), <span key="h" className="text-muted-foreground">{fm(x.honor)}</span>, <Money key="g" value={x.gross} currency="USD" hideCode signed />, `${formatNumber(x.margin, 1)}%`, fm(x.costPerPax)]} />
        ))}
        <RRow top bold cells={["Total", tot.pax, fm(tot.rev), fm(tot.cost), fm(tot.honor), <Money key="g" value={tot.gross} currency="USD" hideCode signed />, tot.rev.isZero() ? "—" : `${formatNumber(tot.gross.div(tot.rev).times(100), 1)}%`, tot.pax ? fm(tot.cost.div(tot.pax)) : "—"]} />
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-07 Detail Kloter ----------------
function R07(props: RP) {
  const { db } = useStore()
  if (db.kloters.length === 0) {
    return (
      <ReportFrame code={props.code} title={props.title} params="Belum ada kloter" exportRows={[]}>
        <p className="p-5 text-sm text-muted-foreground">Belum ada kloter. Buat kloter dulu di menu Kloter untuk melihat laporan ini.</p>
      </ReportFrame>
    )
  }
  return <R07Body {...props} />
}

function R07Body({ title, code }: RP) {
  const { db, journals } = useStore()
  const [kid, setKid] = React.useState(db.kloters.find((k) => k.status === "returned")?.id ?? db.kloters[0].id)
  const k = kloterOf(db, kid)!
  const pnl = kloterPnl(db, journals, kid)
  const exps = db.expenses.filter((e) => e.kloterId === kid && e.status !== "cancelled").sort((a, b) => (a.cityId + a.categoryId).localeCompare(b.cityId + b.categoryId))
  return (
    <ReportFrame code={code} title={`${title} ${k.code}`} params={`${travelOf(db, k.travelId)?.name} · ${fmtDate(k.arrivalDate)} – ${fmtDate(k.returnDate)} · ${k.pax} pax`} controls={<SimpleSelect className="w-56" value={kid} onChange={setKid} options={db.kloters.map((x) => ({ value: x.id, label: `${x.code} · ${x.label ?? ""}` }))} />} exportRows={[["No", "Tanggal", "Kota", "Kategori", "Oleh", "Pelaporan", "Keterangan", "SAR", "Status", "Nota"], ...exps.map((e) => [e.docNo, e.expenseDate, cityName(db, e.cityId), categoryName(db, e.categoryId), personName(db, e.personId), e.reportPhase ? PHASE_LABEL[e.reportPhase] : "-", e.description, e.amountSar, e.status, e.hasReceipt ? "ya" : "tidak"])]}>
      <div className="grid gap-3 border-b p-5 text-sm sm:grid-cols-4">
        <div><p className="text-xs text-muted-foreground">Pendapatan</p><p className="font-semibold">{formatMoney(pnl.revenue, "USD")}</p></div>
        <div><p className="text-xs text-muted-foreground">Biaya</p><p className="font-semibold">{formatMoney(pnl.cost, "USD")}</p></div>
        <div><p className="text-xs text-muted-foreground">Honor</p><p className="font-semibold">{formatMoney(pnl.honor, "USD")}</p></div>
        <div><p className="text-xs text-muted-foreground">Laba kotor</p><p className="font-semibold">{formatMoney(pnl.gross, "USD")} ({formatNumber(pnl.margin, 1)}%)</p></div>
      </div>
      <RTable head={[{ label: "Kota · Kategori" }, { label: "Oleh / keterangan" }, { label: "Pelaporan" }, { label: "Tanggal" }, { label: "Nota" }, { label: "SAR", right: true }, { label: "Status", right: true }]}>
        {exps.map((e) => (
          <tr key={e.id} className="border-t">
            <td className="px-3 py-1.5 pl-5">{cityName(db, e.cityId)} · {categoryName(db, e.categoryId)}</td>
            <td className="px-3 py-1.5">{personName(db, e.personId)} <span className="text-muted-foreground">— {e.description}</span></td>
            <td className="px-3 py-1.5">{e.reportPhase ? <PhaseBadge phase={e.reportPhase} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
            <td className="px-3 py-1.5 whitespace-nowrap">{fmtDate(e.expenseDate)}</td>
            <td className="px-3 py-1.5 text-xs">{e.hasReceipt ? `${e.photoCount} foto` : "tanpa nota"}</td>
            <td className="num px-3 py-1.5 text-right">{formatMoney(e.amountSar, "SAR", { hideCode: true })}</td>
            <td className="px-3 py-1.5 pr-5 text-right"><StatusBadge status={e.status} /></td>
          </tr>
        ))}
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-08 Biaya per Kota & Kategori ----------------
function R08({ title, code }: RP) {
  const { db, journals } = useStore()
  const r = useRange("2026-09-01")
  const cells = new Map<string, Decimal>()
  const kl = new Set<string>()
  for (const e of journals) {
    if (e.entryDate < r.from || e.entryDate > r.to || e.ruleCode === "J-16" || e.ruleCode === "J-26") continue
    for (const l of e.lines)
      if ((l.accountCode === "1-1700" || l.accountCode.startsWith("5-")) && l.categoryId) {
        const key = `${l.cityId ?? "-"}|${l.categoryId}`
        cells.set(key, (cells.get(key) ?? new Decimal(0)).plus(lineNet(l)))
        if (l.kloterId) kl.add(l.kloterId)
      }
  }
  const pax = [...kl].reduce((a, id) => a + (kloterOf(db, id)?.pax ?? 0), 0)
  const cats = db.categories.filter((c) => [...cells.keys()].some((k) => k.endsWith("|" + c.id)))
  const cities = [...db.cities.map((c) => c.id), "-"].filter((cid) => [...cells.keys()].some((k) => k.startsWith(cid + "|")))
  const cell = (cid: string, cat: string) => cells.get(`${cid}|${cat}`) ?? new Decimal(0)
  const rowTotal = (cid: string) => cats.reduce((a, c) => a.plus(cell(cid, c.id)), new Decimal(0))
  const grand = cities.reduce((a, cid) => a.plus(rowTotal(cid)), new Decimal(0))
  return (
    <ReportFrame code={code} title={title} params={`${r.label} · ${kl.size} kloter, ${pax} pax`} controls={r.ui} exportRows={[["Kota", ...cats.map((c) => c.name), "Total"], ...cities.map((cid) => [cid === "-" ? "Tanpa kota (honor)" : cityName(db, cid), ...cats.map((c) => n2(cell(cid, c.id))), n2(rowTotal(cid))])]}>
      <RTable head={[{ label: "Kota" }, ...cats.map((c) => ({ label: c.name, right: true })), { label: "Total", right: true }, { label: "Per pax", right: true }]}>
        {cities.map((cid) => (
          <RRow key={cid} cells={[cid === "-" ? "Tanpa kota (honor)" : cityName(db, cid), ...cats.map((c) => (cell(cid, c.id).isZero() ? "—" : fm(cell(cid, c.id)))), <b key="t">{fm(rowTotal(cid))}</b>, pax ? fm(rowTotal(cid).div(pax)) : "—"]} />
        ))}
        <RRow top bold cells={["Total", ...cats.map((c) => fm(cities.reduce((a, cid) => a.plus(cell(cid, c.id)), new Decimal(0)))), fm(grand), pax ? fm(grand.div(pax)) : "—"]} />
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-09 Mutasi Dompet ----------------
function R09({ title, code }: RP) {
  const { db } = useStore()
  return (
    <ReportFrame code={code} title={title} params="Pilih orang">
      <ul className="grid gap-2 p-5 sm:grid-cols-2 lg:grid-cols-3">
        {db.wallets.map((w) => (
          <li key={w.id}><Link href={`/kantor/dompet/${w.id}`} className="block rounded-lg border px-3 py-2 text-sm hover:bg-muted">{personName(db, w.personId)} →</Link></li>
        ))}
      </ul>
    </ReportFrame>
  )
}

// ---------------- R-10 Saldo Dompet per Tanggal ----------------
function R10({ title, code }: RP) {
  const { db } = useStore()
  const a = useAsOf()
  const rows = allWalletBalances(db, a.asOf)
  return (
    <ReportFrame code={code} title={title} params={a.label} controls={a.ui} exportRows={[["Orang", "Peran", "Saldo SAR"], ...rows.map((x) => [personName(db, x.person.id), x.person.personType, n2(x.balance)])]}>
      <RTable head={[{ label: "Orang" }, { label: "Saldo SAR", right: true }, { label: "Uang fisik (diisi saat cek)", right: true }]}>
        {rows.map((x) => <RRow key={x.wallet.id} cells={[`${personName(db, x.person.id)} (${x.person.personType === "pic" ? "PIC" : "Muthowif"})`, <Money key="b" value={x.balance} currency="SAR" hideCode signed />, <span key="f" className="inline-block w-28 border-b border-dashed">&nbsp;</span>]} />)}
        <RRow top bold cells={["Total", fm(sum(rows, (x) => x.balance)), ""]} />
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-11 Piutang & Deposit ----------------
function R11({ title, code }: RP) {
  const { db, journals } = useStore()
  const a = useAsOf()
  const rows = db.travels.map((t) => ({ t, ...travelBalances(db, journals, t.id, a.asOf) }))
  return (
    <ReportFrame code={code} title={title} params={a.label} controls={a.ui} exportRows={[["Travel", "Piutang", "Deposit", "Diterima di muka"], ...rows.map((x) => [x.t.name, n2(x.ar), n2(x.deposit), n2(x.prepaid)])]}>
      <RTable head={[{ label: "Travel" }, { label: "Piutang (1-1500)", right: true }, { label: "Deposit (2-1200)", right: true }, { label: "Diterima di muka (2-1300)", right: true }, { label: "Batas kredit", right: true }]}>
        {rows.map((x) => <RRow key={x.t.id} cells={[x.t.name, fm(x.ar), fm(x.deposit), fm(x.prepaid), D(x.t.creditLimitUsd).isZero() ? "—" : fm(x.t.creditLimitUsd)]} />)}
        <RRow top bold cells={["Total", fm(sum(rows, (x) => x.ar)), fm(sum(rows, (x) => x.deposit)), fm(sum(rows, (x) => x.prepaid)), ""]} />
      </RTable>
      <p className="border-t px-5 py-3 text-xs text-muted-foreground">Aging piutang per invoice tersedia di Fase 2 (F-74).</p>
    </ReportFrame>
  )
}

// ---------------- R-12 Rekap Honor ----------------
function R12({ title, code }: RP) {
  const { db } = useStore()
  const [p, setP] = React.useState("all")
  const rows = entitlements(db).filter((e) => e.active && (p === "all" || e.personId === p))
  return (
    <ReportFrame code={code} title={title} params={p === "all" ? "Semua orang" : personName(db, p)} controls={<SimpleSelect className="w-48" value={p} onChange={setP} options={[{ value: "all", label: "Semua orang" }, ...db.persons.filter((x) => x.personType === "pic" || x.personType === "muthowif").map((x) => ({ value: x.id, label: personName(db, x.id) }))]} />} exportRows={[["Orang", "Kloter", "Penugasan", "Hak", "Dibayar", "Sisa"], ...rows.map((e) => [personName(db, e.personId), kloterOf(db, e.kloterId)?.code ?? "", e.type === "pic" ? `PIC ${positionFullLabel(db, e.position)}` : `Muthowif · sisa operasional (${e.days} hari)`, n2(e.amount), n2(e.paid), n2(e.remaining)])]}>
      <RTable head={[{ label: "Orang · kloter" }, { label: "Penugasan" }, { label: "Hak SAR", right: true }, { label: "Dibayar", right: true }, { label: "Sisa", right: true }]}>
        {rows.map((e) => (
          <tr key={e.assignmentId} className="border-t">
            <td className="px-3 py-1.5 pl-5">{personName(db, e.personId)} <span className="font-mono text-xs text-muted-foreground">{kloterOf(db, e.kloterId)?.code}</span></td>
            <td className="px-3 py-1.5 text-muted-foreground">{e.type === "pic" ? `${picAccountName(personName(db, e.personId), e.position)} · ${positionFullLabel(db, e.position)}` : `Muthowif · sisa operasional + koreksi (${e.days} hari)`}</td>
            <td className="num px-3 py-1.5 text-right">{formatMoney(e.amount, "SAR", { hideCode: true })}</td>
            <td className="num px-3 py-1.5 text-right">{formatMoney(e.paid, "SAR", { hideCode: true })}</td>
            <td className="num px-3 py-1.5 pr-5 text-right font-medium">{formatMoney(e.remaining, "SAR", { hideCode: true })}</td>
          </tr>
        ))}
        <RRow top bold cells={["Total", "", formatMoney(sum(rows, (e) => e.amount), "SAR", { hideCode: true }), formatMoney(sum(rows, (e) => e.paid), "SAR", { hideCode: true }), formatMoney(sum(rows, (e) => e.remaining), "SAR", { hideCode: true })]} />
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-13 Selisih Kurs ----------------
function R13({ title, code }: RP) {
  const { journals } = useStore()
  const r = useRange("2026-09-01")
  const rows = journals.filter((e) => e.entryDate >= r.from && e.entryDate <= r.to).flatMap((e) => e.lines.filter((l) => l.accountCode === "7-1000" || l.accountCode === "7-2000").map((l) => ({ e, l, v: lineNet(l).negated() })))
  const real = sum(rows.filter((x) => x.l.accountCode === "7-1000"), (x) => x.v)
  const unreal = sum(rows.filter((x) => x.l.accountCode === "7-2000"), (x) => x.v)
  return (
    <ReportFrame code={code} title={title} params={`${r.label} · positif = laba, negatif = rugi`} controls={r.ui} exportRows={[["Tanggal", "Jurnal", "Akun", "Keterangan", "USD"], ...rows.map((x) => [x.e.entryDate, x.e.entryNo, x.l.accountCode, x.l.description ?? x.e.memo, n2(x.v)])]}>
      <RTable head={[{ label: "Tanggal · jurnal" }, { label: "Jenis" }, { label: "Keterangan" }, { label: "Laba/(rugi) USD", right: true }]}>
        {rows.map((x, i) => (
          <tr key={i} className="border-t">
            <td className="px-3 py-1.5 pl-5 whitespace-nowrap">{fmtDate(x.e.entryDate)} <Link href={`/kantor/akuntansi/jurnal/${x.e.id}`} className="font-mono text-xs text-muted-foreground hover:underline">{x.e.entryNo}</Link></td>
            <td className="px-3 py-1.5">{x.l.accountCode === "7-1000" ? "Terealisasi" : "Revaluasi"}</td>
            <td className="px-3 py-1.5 text-muted-foreground">{x.l.description ?? x.e.memo}</td>
            <td className="px-3 py-1.5 pr-5 text-right"><Money value={x.v} currency="USD" hideCode signed /></td>
          </tr>
        ))}
        <RRow top bold cells={["Total terealisasi (7-1000)", "", "", <Money key="a" value={real} currency="USD" hideCode signed />]} />
        <RRow bold cells={["Total revaluasi (7-2000)", "", "", <Money key="b" value={unreal} currency="USD" hideCode signed />]} />
      </RTable>
    </ReportFrame>
  )
}

// ---------------- R-14 Pengeluaran Tanpa Nota ----------------
function R14({ title, code }: RP) {
  const { db } = useStore()
  const r = useRange("2026-09-01")
  const inR = db.expenses.filter((e) => e.expenseDate >= r.from && e.expenseDate <= r.to && e.status !== "cancelled")
  const people = [...new Set(inR.map((e) => e.personId))].map((pid) => {
    const all = inR.filter((e) => e.personId === pid)
    const no = all.filter((e) => !e.hasReceipt)
    return { pid, all, no, pct: (no.length / all.length) * 100, amt: sum(no, (e) => e.amountSar) }
  }).sort((a, b) => b.pct - a.pct)
  const list = inR.filter((e) => !e.hasReceipt)
  return (
    <ReportFrame code={code} title={title} params={r.label} controls={r.ui} exportRows={[["No", "Tanggal", "Orang", "Kloter", "Keterangan", "Alasan", "SAR"], ...list.map((e) => [e.docNo, e.expenseDate, personName(db, e.personId), kloterOf(db, e.kloterId)?.code ?? "", e.description, e.noReceiptReason ?? "", e.amountSar])]}>
      <RTable head={[{ label: "Orang" }, { label: "Transaksi", right: true }, { label: "Tanpa nota", right: true }, { label: "%", right: true }, { label: "Nilai SAR", right: true }]}>
        {people.map((x) => <RRow key={x.pid} cells={[personName(db, x.pid), x.all.length, x.no.length, `${formatNumber(x.pct, 0)}%`, formatMoney(x.amt, "SAR", { hideCode: true })]} />)}
      </RTable>
      <div className="border-t">
        <RTable head={[{ label: "Pengeluaran tanpa nota" }, { label: "Alasan" }, { label: "SAR", right: true }]}>
          {list.map((e) => (
            <tr key={e.id} className="border-t">
              <td className="px-3 py-1.5 pl-5"><span className="font-mono text-xs">{e.docNo}</span> {personName(db, e.personId)} · {e.description}</td>
              <td className="px-3 py-1.5 text-muted-foreground">{e.noReceiptReason}</td>
              <td className="num px-3 py-1.5 pr-5 text-right">{formatMoney(e.amountSar, "SAR", { hideCode: true })}</td>
            </tr>
          ))}
        </RTable>
      </div>
    </ReportFrame>
  )
}

function R15({ title, code }: RP) {
  return (
    <ReportFrame code={code} title={title} params="Fase 3 (MOD-13 Costing Sheet)">
      <EmptyState title="Tersedia di Fase 3" description="Tabel kloter_budgets sudah disiapkan. Format estimasi & siapa yang mengisi masih hal terbuka (Bab 17)." />
    </ReportFrame>
  )
}

const COMPONENTS: Record<string, (p: RP) => React.ReactElement> = { "R-01": R01, "R-02": R02, "R-03": R03, "R-04": R04, "R-05": R05, "R-06": R06, "R-07": R07, "R-08": R08, "R-09": R09, "R-10": R10, "R-11": R11, "R-12": R12, "R-13": R13, "R-14": R14, "R-15": R15 }

