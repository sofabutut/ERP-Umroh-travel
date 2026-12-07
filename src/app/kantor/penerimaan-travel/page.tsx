"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import Decimal from "decimal.js"
import { ArrowRight, BookOpen, Download, Paperclip, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { PageHeader, Section } from "@/components/shared/page-header"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Money } from "@/components/shared/money"
import { StatusBadge, statusLabel } from "@/components/shared/status-badge"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { kloterOf, kloterPaymentSummary, PAYMENT_STATE_LABEL, travelBalances, travelOf, travelStatement } from "@/lib/selectors"
import { accountBalance, findRate, returnedOn } from "@/lib/accounting"
import { toUsd } from "@/lib/sales"
import { D, formatMoney, formatNumber, m2, parseMoneyInput } from "@/lib/money"
import type { Currency } from "@/lib/types"
import { fmtDate } from "@/lib/dates"
import { downloadXlsx } from "@/lib/xlsx"
import { cn } from "@/lib/utils"

export default function Page() {
  return (
    <React.Suspense>
      <PenerimaanTravelPage />
    </React.Suspense>
  )
}

/** Arti tiap pos saldo travel — ditampilkan di halaman supaya tidak membingungkan. */
const TERMS = [
  { key: "pre", title: "Dibayar di muka", tone: "text-info", body: "Pembayaran untuk kloter tertentu yang diterima sebelum jamaah pulang (DP / cicilan / pelunasan). Belum jadi pendapatan — masih hutang layanan kita ke travel." },
  { key: "ar", title: "Piutang", tone: "text-warning-foreground dark:text-warning", body: "Tagihan kloter yang jamaahnya sudah pulang tetapi belum dibayar. Pembayaran setelah pulang langsung mengurangi piutang." },
  { key: "dep", title: "Deposit", tone: "text-success", body: "Uang titipan travel yang tidak ditujukan ke kloter tertentu, ditambah kelebihan bayar. Dipotong otomatis saat kloter travel itu pulang; sisanya bisa di-refund." },
] as const

const RULE_TEXT: Record<string, string> = {
  "J-01": "Deposit",
  "J-02": "Dibayar di muka kloter",
  "J-03": "Pelunasan piutang",
}

/** F-T01 / F-57 Alur G: penerimaan travel + refund (F-59). v1.7: alur deposit / dibayar di muka / piutang diperjelas. */
function PenerimaanTravelPage() {
  const { db, journals, user, actions } = useStore()
  const sp = useSearchParams()
  const pre = kloterOf(db, sp.get("kloter") ?? undefined)
  const [travel, setTravel] = React.useState(pre?.travelId ?? "")
  const [type, setType] = React.useState<"deposit" | "kloter_payment">("kloter_payment")
  const [kloter, setKloter] = React.useState(pre?.id ?? "")
  const [date, setDate] = React.useState(db.today)
  const [amount, setAmount] = React.useState("")
  // v1.8: travel boleh bayar USD / SAR / IDR — Finance mengisi kurs yang dipakai saat transaksi
  const [currency, setCurrency] = React.useState<Currency>("USD")
  const [rate, setRate] = React.useState("")
  const [ref, setRef] = React.useState("")
  const [note, setNote] = React.useState("")
  const [file, setFile] = React.useState("")
  const parsedOrig = parseMoneyInput(amount)
  const parsedRate = currency === "USD" ? "1" : parseMoneyInput(rate)
  const rateOk = Boolean(parsedRate && D(parsedRate).greaterThan(0))
  /** nilai USD yang masuk rekening (= jumlah ÷ kurs) */
  const parsed = parsedOrig && rateOk ? (currency === "USD" ? parsedOrig : m2(toUsd(parsedOrig, parsedRate!))) : null
  const biRate = findRate(db, date)
  const rateSuggestion = currency === "SAR" ? "3,75" : currency === "IDR" && biRate ? formatNumber(biRate.usdIdr) : ""
  function changeCurrency(c: Currency) {
    setCurrency(c)
    setRate(c === "SAR" ? "3,75" : c === "IDR" && biRate ? formatNumber(biRate.usdIdr) : "")
  }
  const k = type === "kloter_payment" ? kloterOf(db, kloter) : undefined
  const kSummary = k ? kloterPaymentSummary(db, journals, k.id) : null
  const t = travelOf(db, travel)
  const tBal = t ? travelBalances(db, journals, t.id) : null

  // pratinjau: uang ini akan masuk ke pos mana
  const preview: { label: string; amount: Decimal; rule: string }[] = []
  if (parsed) {
    const amt = D(parsed)
    if (type === "deposit") preview.push({ label: "Deposit travel (belum untuk kloter tertentu)", amount: amt, rule: "J-01" })
    else if (k) {
      const ret = returnedOn(k)
      if (ret && date >= ret) {
        const ar = Decimal.max(accountBalance(journals, "1-1500", { kloterId: k.id }).usd, 0)
        const toAr = Decimal.min(ar, amt)
        if (toAr.greaterThan(0)) preview.push({ label: `Pelunasan piutang ${k.code}`, amount: toAr, rule: "J-03" })
        if (amt.greaterThan(toAr)) preview.push({ label: `Kelebihan bayar → deposit ${t?.code ?? ""}`, amount: amt.minus(toAr), rule: "J-01" })
      } else {
        preview.push({ label: `Dibayar di muka ${k.code} (jadi pendapatan saat jamaah pulang)`, amount: amt, rule: "J-02" })
      }
    }
  }
  const preOverpay = kSummary && !kSummary.recognized && parsed ? D(parsed).minus(kSummary.outstanding) : null

  return (
    <>
      <PageHeader
        title="Penerimaan travel"
        description="Catat setiap uang masuk dari travel. Travel boleh bayar USD, SAR, atau IDR — Finance mengisi kurs saat transaksi, lalu nilainya dicatat dalam USD di satu rekening (BR-12). Sistem menaruhnya otomatis ke pos yang tepat: dibayar di muka, pelunasan piutang, atau deposit."
        code="F-T01 · F-57"
      />

      <section className="mb-4 grid gap-3 lg:grid-cols-4" aria-label="Penjelasan pos saldo travel">
        {TERMS.map((x) => (
          <div key={x.key} className="rounded-xl border bg-card p-3">
            <p className={cn("text-sm font-semibold", x.tone)}>{x.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{x.body}</p>
          </div>
        ))}
        <div className="rounded-xl border bg-muted/40 p-3">
          <p className="text-sm font-semibold">Saat jamaah pulang (otomatis)</p>
          <ol className="mt-1 list-decimal pl-4 text-xs text-muted-foreground">
            <li>Tagihan kloter diakui sebagai pendapatan.</li>
            <li>Dibayar dari: dibayar di muka kloter → deposit travel → sisanya jadi piutang.</li>
            <li>Kalau dibayar di muka melebihi tagihan, kelebihannya pindah ke deposit.</li>
          </ol>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        {can(user, "receipt.write") && (
          <Section title="Catat penerimaan">
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              <Field label="Uang ini untuk" className="sm:col-span-2" hint={type === "deposit" ? "Titipan umum / belum jelas untuk kloter mana. Akan dipotong otomatis saat kloter travel ini pulang." : "Pembayaran untuk satu kloter (DP, cicilan, atau pelunasan)."}>
                <ToggleGroup type="single" variant="outline" value={type} onValueChange={(x) => x && setType(x as typeof type)} className="grid w-full grid-cols-2">
                  <ToggleGroupItem value="kloter_payment">Kloter tertentu</ToggleGroupItem>
                  <ToggleGroupItem value="deposit">Deposit umum</ToggleGroupItem>
                </ToggleGroup>
              </Field>
              <Field label="Travel" required><SimpleSelect value={travel} onChange={(x) => { setTravel(x); setKloter("") }} options={db.travels.filter((x) => x.isActive).map((x) => ({ value: x.id, label: `${x.code} · ${x.name}` }))} /></Field>
              <Field label="Tanggal terima" required><Input type="date" value={date} max={db.today} onChange={(e) => setDate(e.target.value)} /></Field>
              {type === "kloter_payment" && (
                <Field label="Kloter" required className="sm:col-span-2">
                  <SimpleSelect
                    value={kloter}
                    onChange={setKloter}
                    disabled={!travel}
                    placeholder={travel ? "Pilih kloter" : "Pilih travel dulu"}
                    options={db.kloters
                      .filter((x) => x.travelId === travel && x.status !== "cancelled")
                      .sort((a, b) => b.arrivalDate.localeCompare(a.arrivalDate))
                      .map((x) => {
                        const s = kloterPaymentSummary(db, journals, x.id)
                        const tail = s.overpaid.greaterThan(0) ? `lebih bayar ${formatMoney(s.overpaid, "USD")}` : s.outstanding.isZero() ? "lunas" : `sisa ${formatMoney(s.outstanding, "USD")}`
                        return { value: x.id, label: `${x.code} · ${fmtDate(x.arrivalDate)} · ${statusLabel(x.status)} · ${tail}` }
                      })}
                  />
                </Field>
              )}
              <Field label="Mata uang yang dibayar" required className="sm:col-span-2">
                <ToggleGroup type="single" variant="outline" value={currency} onValueChange={(x) => x && changeCurrency(x as Currency)} className="grid w-full grid-cols-3">
                  <ToggleGroupItem value="USD">USD</ToggleGroupItem>
                  <ToggleGroupItem value="SAR">SAR</ToggleGroupItem>
                  <ToggleGroupItem value="IDR">IDR</ToggleGroupItem>
                </ToggleGroup>
              </Field>
              <Field label={`Jumlah (${currency})`} required><MoneyInput currency={currency} value={amount} onChange={setAmount} /></Field>
              {currency !== "USD" ? (
                <Field
                  label="Kurs yang dipakai"
                  required
                  error={rate && !rateOk ? "Kurs tidak valid" : undefined}
                  hint={<>1 USD = … {currency}.{rateSuggestion && <> Saran: {rateSuggestion}{currency === "IDR" && biRate ? ` (kurs BI ${fmtDate(biRate.rateDate)})` : ""}.</>}</>}
                >
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-muted-foreground">1 USD =</span>
                    <Input inputMode="decimal" className="num pr-12 pl-16 text-right" value={rate} onChange={(e) => setRate(e.target.value)} aria-label={`Kurs 1 USD dalam ${currency}`} />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs text-muted-foreground">{currency}</span>
                  </div>
                </Field>
              ) : (
                <div className="hidden sm:block" />
              )}
              {currency !== "USD" && (
                <p className="-mt-2 rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-2">
                  Masuk rekening USD: <b className="num">{parsed ? formatMoney(parsed, "USD") : "—"}</b>
                  {parsedOrig && rateOk && <span className="num text-muted-foreground"> ({formatMoney(parsedOrig, currency)} ÷ {rate})</span>}
                </p>
              )}
              <Field label="Referensi bank"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="BCA-1113-xxxx" /></Field>
              <Field label="Catatan"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="DP / Pelunasan / Cicilan 2" /></Field>
              <Field label="Bukti transfer">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
                  <Paperclip className="size-4" /> {file || "Pilih file"}
                  <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")} />
                </label>
              </Field>
            </div>
            <div className="grid gap-2 border-t p-4">
              <p className="text-xs font-medium text-muted-foreground">Akan dicatat sebagai</p>
              {preview.length === 0 ? (
                <p className="text-sm text-muted-foreground">Isi travel{type === "kloter_payment" ? ", kloter" : ""} dan jumlah untuk melihat ke mana uang ini masuk.</p>
              ) : (
                <ul className="grid gap-1">
                  {preview.map((p, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                      <span className="flex items-center gap-2"><ArrowRight className="size-3.5 text-muted-foreground" />{p.label}<span className="font-mono text-[11px] text-muted-foreground">{p.rule}</span></span>
                      <Money value={p.amount} currency="USD" className="font-medium" />
                    </li>
                  ))}
                </ul>
              )}
              {preOverpay && preOverpay.greaterThan(0) && <p className="text-xs text-warning-foreground dark:text-warning">Melebihi sisa tagihan {k?.code} sebesar {formatMoney(preOverpay, "USD")}. Kelebihan tetap tercatat di dibayar di muka dan otomatis pindah ke deposit saat jamaah pulang (J-17).</p>}
              <div className="flex justify-end">
                <ConfirmDialog
                  title={`Catat penerimaan ${parsedOrig ? formatMoney(parsedOrig, currency) : ""}${currency !== "USD" && parsed ? ` (= ${formatMoney(parsed, "USD")})` : ""}?`}
                  description={`${t?.name ?? ""}${k ? ` · ${k.code}` : " · Deposit"}. ${preview.map((p) => `${p.label}: ${formatMoney(p.amount, "USD")}`).join("; ")}.`}
                  onConfirm={() => {
                    const r = actions.createReceipt({ receiptDate: date, travelId: travel, receiptType: type, kloterId: type === "kloter_payment" ? kloter : undefined, amountUsd: parsed!, currency, amountOrig: parsedOrig!, fxRate: parsedRate!, bankReference: ref, note })
                    if (r.ok) { setAmount(""); setRef(""); setNote(""); setFile("") }
                    return r
                  }}
                  trigger={<Button disabled={!travel || !parsed || (type === "kloter_payment" && !kloter)}>Simpan</Button>}
                />
              </div>
            </div>
          </Section>
        )}
        <aside className="grid h-fit gap-3">
          {kSummary && k && <KloterPosition summary={kSummary} code={k.code} travelCode={t?.code ?? ""} />}
          {t && tBal && (
            <Section title={`Saldo ${t.code}`} description={t.name}>
              <dl className="grid gap-1.5 p-4 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Dibayar di muka</dt><dd><Money value={tBal.prepaid} currency="USD" /></dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Deposit</dt><dd><Money value={tBal.deposit} currency="USD" /></dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Piutang</dt><dd><Money value={tBal.ar} currency="USD" /></dd></div>
                <div className="flex justify-between border-t pt-1.5 font-semibold"><dt>Posisi bersih</dt><dd><Money value={tBal.deposit.plus(tBal.prepaid).minus(tBal.ar)} currency="USD" signed /></dd></div>
                <p className="text-xs text-muted-foreground">Plus = uang travel yang kita pegang · minus = travel masih berhutang.</p>
                <StatementDialog travelId={t.id} />
              </dl>
            </Section>
          )}
          {!k && !t && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Pilih travel / kloter untuk melihat posisi tagihan dan saldonya di sini.</p>}
        </aside>
      </div>

      <TravelTable />
      <KloterBillingTable />
      <HistoryTable />
    </>
  )
}

function KloterPosition({ summary: s, code, travelCode }: { summary: ReturnType<typeof kloterPaymentSummary>; code: string; travelCode: string }) {
  return (
    <Section title={`Tagihan ${code}`} actions={<span className="text-xs font-medium">{PAYMENT_STATE_LABEL[s.state]}</span>}>
      <dl className="grid gap-1.5 p-4 text-sm">
        <div className="flex justify-between"><dt className="text-muted-foreground">Total tagihan</dt><dd><Money value={s.total} currency="USD" /></dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Dibayar langsung</dt><dd><Money value={s.received} currency="USD" /></dd></div>
        {s.recognized && <div className="flex justify-between"><dt className="text-muted-foreground">Dipotong dari deposit</dt><dd><Money value={s.fromDeposit} currency="USD" /></dd></div>}
        {s.overpaid.greaterThan(0) ? (
          <div className="flex justify-between border-t pt-1.5 font-semibold"><dt>Lebih bayar</dt><dd><Money value={s.overpaid} currency="USD" /></dd></div>
        ) : (
          <div className="flex justify-between border-t pt-1.5 font-semibold"><dt>{s.recognized ? "Sisa piutang" : "Sisa tagihan"}</dt><dd><Money value={s.outstanding} currency="USD" /></dd></div>
        )}
        {!s.recognized && s.coveredByDeposit.greaterThan(0) && (
          <p className="text-xs text-muted-foreground">Deposit {travelCode} {formatMoney(s.depositAvailable, "USD")} — sebesar {formatMoney(s.coveredByDeposit, "USD")} akan otomatis menutup sisa ini saat jamaah pulang (kecuali sudah terpakai kloter lain yang pulang lebih dulu).</p>
        )}
        {!s.recognized && s.overpaid.greaterThan(0) && <p className="text-xs text-muted-foreground">Kelebihan pindah ke deposit saat jamaah pulang (J-17).</p>}
        {s.recognized && <p className="text-xs text-muted-foreground">Jamaah sudah pulang: tagihan sudah jadi pendapatan; sisa = piutang.</p>}
      </dl>
    </Section>
  )
}

function TravelTable() {
  const { db, journals, user } = useStore()
  const rows = db.travels
    .map((t) => ({ t, b: travelBalances(db, journals, t.id) }))
    .filter((x) => !x.b.ar.isZero() || !x.b.deposit.isZero() || !x.b.prepaid.isZero())
  const net = (b: (typeof rows)[0]["b"]) => b.deposit.plus(b.prepaid).minus(b.ar)
  function exportXlsx() {
    downloadXlsx("Saldo travel", [
      { name: "Saldo travel", boldRows: [0], freezeRows: 1, rows: [["Kode", "Travel", "Dibayar di muka", "Deposit", "Piutang", "Posisi bersih"], ...rows.map(({ t, b }) => [t.code, t.name, m2(b.prepaid), m2(b.deposit), m2(b.ar), m2(net(b))])] },
      ...rows.map(({ t }) => ({
        name: `Kartu ${t.code}`,
        boldRows: [0],
        freezeRows: 1,
        rows: [["Tanggal", "Dokumen", "Kloter", "Keterangan", "Δ Dibayar di muka", "Δ Deposit", "Δ Piutang", "Saldo dibayar di muka", "Saldo deposit", "Saldo piutang", "Posisi bersih"], ...travelStatement(db, journals, t.id).map((r) => [r.date, r.doc, r.kloterCode ?? "", r.memo, m2(r.dPre), m2(r.dDep), m2(r.dAr), m2(r.pre), m2(r.dep), m2(r.ar), m2(r.net)])],
      })),
    ])
  }
  return (
    <Section title="Saldo per travel" description="Posisi bersih = dibayar di muka + deposit − piutang. Plus = uang travel yang kita pegang; minus = travel masih berhutang." className="mt-4" actions={rows.length > 0 && <Button size="sm" variant="outline" onClick={exportXlsx}><Download /> Excel</Button>}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Travel</th>
              <th className="px-2 py-2 text-right font-medium">Dibayar di muka</th>
              <th className="px-2 py-2 text-right font-medium">Deposit</th>
              <th className="px-2 py-2 text-right font-medium">Piutang</th>
              <th className="px-2 py-2 text-right font-medium">Posisi bersih</th>
              <th className="px-4 py-2 text-right font-medium"><span className="sr-only">Aksi</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">Belum ada saldo travel</td></tr>}
            {rows.map(({ t, b }) => (
              <tr key={t.id} className="border-t">
                <td className="px-4 py-2"><span className="font-medium">{t.code}</span><span className="block text-xs text-muted-foreground">{t.name}</span></td>
                <td className="px-2 py-2 text-right"><Money value={b.prepaid} currency="USD" hideCode /></td>
                <td className="px-2 py-2 text-right"><Money value={b.deposit} currency="USD" hideCode /></td>
                <td className="px-2 py-2 text-right"><Money value={b.ar} currency="USD" hideCode /></td>
                <td className="px-2 py-2 text-right font-medium"><Money value={net(b)} currency="USD" hideCode signed /></td>
                <td className="px-4 py-2">
                  <div className="flex justify-end gap-1">
                    <StatementDialog travelId={t.id} compact />
                    {can(user, "receipt.write") && b.deposit.greaterThan(0) && <RefundDialog travelId={t.id} deposit={b.deposit.toFixed(2)} />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

function KloterBillingTable() {
  const { db, journals } = useStore()
  const [travel, setTravel] = React.useState("all")
  const [openOnly, setOpenOnly] = React.useState(true)
  const rows = db.kloters
    .filter((k) => k.status !== "draft" && (travel === "all" || k.travelId === travel))
    .map((k) => ({ k, s: kloterPaymentSummary(db, journals, k.id) }))
    .filter((x) => !openOnly || ["partial", "unpaid", "overpaid"].includes(x.s.state))
    .sort((a, b) => a.k.arrivalDate.localeCompare(b.k.arrivalDate))
  function exportXlsx() {
    downloadXlsx("Tagihan per kloter", [{ name: "Tagihan per kloter", boldRows: [0], freezeRows: 1, rows: [["Kloter", "Travel", "Tiba", "Pulang", "Status kloter", "Tagihan", "Dibayar langsung", "Dipotong deposit", "Sisa tagihan / piutang", "Lebih bayar", "Keterangan"], ...rows.map(({ k, s }) => [k.code, travelOf(db, k.travelId)?.code ?? "", k.arrivalDate, k.returnDate, statusLabel(k.status), m2(s.total), m2(s.received), m2(s.fromDeposit), m2(s.outstanding), m2(s.overpaid), PAYMENT_STATE_LABEL[s.state]])] }])
  }
  return (
    <Section
      title="Tagihan per kloter"
      description="Sebelum jamaah pulang: sisa = tagihan − dibayar. Sesudah pulang: sisa = piutang (setelah dipotong dibayar di muka & deposit)."
      className="mt-4"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm"><Switch checked={openOnly} onCheckedChange={setOpenOnly} /> Hanya belum lunas</label>
          <SimpleSelect className="w-40" value={travel} onChange={setTravel} options={[{ value: "all", label: "Semua travel" }, ...db.travels.map((t) => ({ value: t.id, label: t.code }))]} />
          <Button size="sm" variant="outline" onClick={exportXlsx} disabled={!rows.length}><Download /> Excel</Button>
        </div>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Kloter</th>
              <th className="px-2 py-2 text-left font-medium">Status</th>
              <th className="px-2 py-2 text-right font-medium">Tagihan</th>
              <th className="px-2 py-2 text-right font-medium">Dibayar langsung</th>
              <th className="px-2 py-2 text-right font-medium">Dari deposit</th>
              <th className="px-2 py-2 text-right font-medium">Sisa</th>
              <th className="px-4 py-2 text-left font-medium">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">{openOnly ? "Semua kloter sudah lunas" : "Belum ada kloter"}</td></tr>}
            {rows.map(({ k, s }) => (
              <tr key={k.id} className="border-t">
                <td className="px-4 py-2"><span className="font-mono text-xs font-medium">{k.code}</span><span className="block text-xs text-muted-foreground">{travelOf(db, k.travelId)?.code} · {fmtDate(k.arrivalDate)} – {fmtDate(k.returnDate)}</span></td>
                <td className="px-2 py-2"><StatusBadge status={k.status} /></td>
                <td className="px-2 py-2 text-right"><Money value={s.total} currency="USD" hideCode /></td>
                <td className="px-2 py-2 text-right"><Money value={s.received} currency="USD" hideCode /></td>
                <td className="px-2 py-2 text-right">{s.recognized ? <Money value={s.fromDeposit} currency="USD" hideCode /> : <span className="text-xs text-muted-foreground">saat pulang</span>}</td>
                <td className="px-2 py-2 text-right font-medium">{s.overpaid.greaterThan(0) ? <span className="text-success">+{formatMoney(s.overpaid, "USD", { hideCode: true })}</span> : <Money value={s.outstanding} currency="USD" hideCode />}</td>
                <td className="px-4 py-2 text-xs">
                  <span className="font-medium">{PAYMENT_STATE_LABEL[s.state]}</span>
                  <span className="block text-muted-foreground">
                    {s.state === "overpaid" ? "kelebihan → deposit saat pulang" : s.recognized ? (s.outstanding.isZero() ? "" : "piutang") : s.coveredByDeposit.greaterThan(0) ? `deposit ${formatMoney(s.coveredByDeposit, "USD")} siap dipotong` : ""}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

function HistoryTable() {
  const { db, journals } = useStore()
  const ruleOf = new Map(journals.filter((j) => j.sourceType === "travel_receipt").map((j) => [j.sourceId, j.ruleCode ?? ""]))
  const rows = [
    ...db.travelReceipts.map((r) => ({ id: r.id, docNo: r.docNo, date: r.receiptDate, travelId: r.travelId, kloterId: r.kloterId, as: RULE_TEXT[ruleOf.get(r.id) ?? ""] ?? (r.receiptType === "deposit" ? "Deposit" : "Pembayaran kloter"), note: r.note, ref: r.bankReference, amount: D(r.amountUsd), orig: r.currency && r.currency !== "USD" ? { currency: r.currency, amount: r.amountOrig ?? r.amountUsd, rate: r.fxRate ?? "" } : null, refund: false })),
    ...db.refunds.map((r) => ({ id: r.id, docNo: r.docNo, date: r.refundDate, travelId: r.travelId, kloterId: r.kloterId, as: "Refund dari deposit", note: r.note, ref: r.bankReference, amount: D(r.amountUsd).negated(), orig: null, refund: true })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.docNo.localeCompare(a.docNo))
  function exportXlsx() {
    downloadXlsx("Riwayat penerimaan travel", [{ name: "Riwayat", boldRows: [0], freezeRows: 1, rows: [["No.", "Tanggal", "Travel", "Kloter", "Dicatat sebagai", "Catatan", "Referensi bank", "Mata uang bayar", "Jumlah dibayar", "Kurs (1 USD =)", "Jumlah (USD)"], ...rows.map((r) => [r.docNo, r.date, travelOf(db, r.travelId)?.code ?? "", kloterOf(db, r.kloterId)?.code ?? "", r.as, r.note ?? "", r.ref ?? "", r.orig?.currency ?? "USD", r.orig ? m2(r.orig.amount) : m2(r.amount), r.orig?.rate ?? "1", m2(r.amount)])] }])
  }
  return (
    <Section title="Riwayat penerimaan & refund" className="mt-4" actions={rows.length > 0 && <Button size="sm" variant="outline" onClick={exportXlsx}><Download /> Excel</Button>}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left font-medium">No.</th>
              <th className="px-2 py-2 text-left font-medium">Tanggal</th>
              <th className="px-2 py-2 text-left font-medium">Travel · kloter</th>
              <th className="px-2 py-2 text-left font-medium">Dicatat sebagai</th>
              <th className="px-4 py-2 text-right font-medium">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">Belum ada penerimaan</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="px-4 py-2 font-mono text-xs">{r.docNo}</td>
                <td className="px-2 py-2 whitespace-nowrap">{fmtDate(r.date)}</td>
                <td className="px-2 py-2">{travelOf(db, r.travelId)?.name}{r.kloterId && <span className="block font-mono text-xs text-muted-foreground">{kloterOf(db, r.kloterId)?.code}</span>}</td>
                <td className={cn("px-2 py-2", r.refund && "text-destructive")}>{r.as}<span className="block text-xs text-muted-foreground">{[r.note, r.ref].filter(Boolean).join(" · ")}</span></td>
                <td className="px-4 py-2 text-right">
                  <Money value={r.amount} currency="USD" signed={r.refund} />
                  {r.orig && <span className="num block text-xs text-muted-foreground">{formatMoney(r.orig.amount, r.orig.currency)} ÷ {formatNumber(r.orig.rate)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

/** Kartu travel: semua mutasi dibayar di muka / deposit / piutang dengan saldo berjalan. */
function StatementDialog({ travelId, compact }: { travelId: string; compact?: boolean }) {
  const { db, journals } = useStore()
  const t = travelOf(db, travelId)
  const rows = travelStatement(db, journals, travelId)
  const fmt = (v: Decimal) => (v.isZero() ? "" : formatMoney(v, "USD", { hideCode: true }))
  return (
    <Dialog>
      <DialogTrigger asChild>{compact ? <Button size="xs" variant="outline"><BookOpen /> Kartu</Button> : <Button size="sm" variant="outline" className="mt-2"><BookOpen /> Lihat kartu travel</Button>}</DialogTrigger>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Kartu travel {t?.code}</DialogTitle>
          <DialogDescription>{t?.name} — setiap uang masuk, pemotongan saat kloter pulang, dan refund, dengan saldo berjalan.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-2 text-left font-medium">Tanggal</th>
                <th className="px-2 py-2 text-left font-medium">Transaksi</th>
                <th className="px-2 py-2 text-right font-medium">Dibayar di muka</th>
                <th className="px-2 py-2 text-right font-medium">Deposit</th>
                <th className="px-2 py-2 text-right font-medium">Piutang</th>
                <th className="px-2 py-2 text-right font-medium">Posisi bersih</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="px-2 py-6 text-center text-muted-foreground">Belum ada transaksi</td></tr>}
              {rows.map((r) => (
                <tr key={r.id} className="border-t align-top">
                  <td className="px-2 py-1.5 whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td className="px-2 py-1.5">{r.memo}<span className="block font-mono text-[11px] text-muted-foreground">{r.doc}{r.rule ? ` · ${r.rule}` : ""}</span></td>
                  <td className="num px-2 py-1.5 text-right">{fmt(r.dPre)}<span className="block text-[11px] text-muted-foreground">{formatMoney(r.pre, "USD", { hideCode: true })}</span></td>
                  <td className="num px-2 py-1.5 text-right">{fmt(r.dDep)}<span className="block text-[11px] text-muted-foreground">{formatMoney(r.dep, "USD", { hideCode: true })}</span></td>
                  <td className="num px-2 py-1.5 text-right">{fmt(r.dAr)}<span className="block text-[11px] text-muted-foreground">{formatMoney(r.ar, "USD", { hideCode: true })}</span></td>
                  <td className="num px-2 py-1.5 text-right font-medium">{formatMoney(r.net, "USD", { hideCode: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">Angka atas = perubahan transaksi itu; angka kecil = saldo setelahnya.</p>
      </DialogContent>
    </Dialog>
  )
}

function RefundDialog({ travelId, deposit }: { travelId: string; deposit: string }) {
  const { db, actions } = useStore()
  const [open, setOpen] = React.useState(false)
  const [amount, setAmount] = React.useState("")
  const [ref, setRef] = React.useState("")
  const [note, setNote] = React.useState("")
  const parsed = parseMoneyInput(amount)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="xs" variant="outline"><Undo2 /> Refund</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Refund ke {travelOf(db, travelId)?.name}</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Hanya saldo deposit yang bisa dikembalikan: {formatMoney(deposit, "USD")}. Jurnal J-28: Deposit Travel / Bank USD.</p>
        <div className="grid gap-3">
          <Field label="Jumlah (USD)" required error={parsed && D(parsed).greaterThan(D(deposit)) ? "Melebihi saldo deposit (F-59)" : undefined}><MoneyInput currency="USD" value={amount} onChange={setAmount} /></Field>
          <Field label="Referensi bank"><Input value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
          <Field label="Alasan"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Kloter batal, travel minta dana kembali" /></Field>
        </div>
        <DialogFooter>
          <Button disabled={!parsed || D(parsed).greaterThan(D(deposit))} onClick={() => { if (actions.createRefund({ refundDate: db.today, travelId, amountUsd: parsed!, source: "deposit", bankReference: ref, note }).ok) setOpen(false) }}>Simpan refund</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
