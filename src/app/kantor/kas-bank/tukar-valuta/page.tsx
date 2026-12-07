"use client"

import * as React from "react"
import Decimal from "decimal.js"
import { ArrowRight, Paperclip } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader, Section } from "@/components/shared/page-header"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Money } from "@/components/shared/money"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { safeRate } from "@/lib/accounting"
import { D, formatMoney, formatNumber, parseMoneyInput } from "@/lib/money"
import { fmtDate } from "@/lib/dates"

/** F-C01 / F-34 Tukar valuta (Alur C): kurs aktual vs kurs BI berdampingan, selisih ke 7-1000. */
export default function TukarValutaPage() {
  const { db, user, actions } = useStore()
  const [date, setDate] = React.useState(db.today)
  const [usd, setUsd] = React.useState("")
  const [to, setTo] = React.useState<"SAR" | "IDR">("SAR")
  const [recv, setRecv] = React.useState("")
  const [fee, setFee] = React.useState("15,00")
  const [note, setNote] = React.useState("")
  const [file, setFile] = React.useState<string>("")
  const pu = parseMoneyInput(usd)
  const pr = parseMoneyInput(recv)
  const pf = parseMoneyInput(fee || "0") ?? "0"
  const actual = pu && pr && D(pu).greaterThan(0) ? D(pr).div(D(pu)) : null
  const biRate = safeRate(db, to, date) // to → USD
  const biQuote = biRate ? new Decimal(1).div(D(biRate)) : null // per USD
  const bookedUsd = pr && biRate ? D(pr).times(D(biRate)) : null
  const diff = pu && bookedUsd ? bookedUsd.minus(D(pu)) : null
  const write = can(user, "fx.write")

  function reset() {
    setUsd("")
    setRecv("")
    setNote("")
    setFile("")
  }

  return (
    <>
      <PageHeader title="Tukar valuta" description="Isi Kas SAR / Kas IDR kantor dari Bank USD. Selisih kurs aktual vs kurs BI dicatat sebagai laba/rugi terealisasi (BR-73)." code="F-C01 · F-34" />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        {write && (
          <Section title="Transaksi tukar valuta baru">
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              <Field label="Tanggal" required><Input type="date" value={date} max={db.today} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label="Dari akun"><Input value="1-1100 Bank USD" disabled /></Field>
              <Field label="Jumlah keluar (USD)" required><MoneyInput currency="USD" value={usd} onChange={setUsd} /></Field>
              <Field label="Ke akun" required>
                <SimpleSelect value={to} onChange={(v) => setTo(v as "SAR" | "IDR")} options={[{ value: "SAR", label: "1-1300 Kas SAR Kantor" }, { value: "IDR", label: "1-1200 Kas IDR" }]} />
              </Field>
              <Field label={`Jumlah diterima (${to})`} required><MoneyInput currency={to} value={recv} onChange={setRecv} /></Field>
              <Field label="Biaya bank (USD)"><MoneyInput currency="USD" value={fee} onChange={setFee} /></Field>
              <Field label="Catatan" className="sm:col-span-2"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. Money changer Al Rajhi" /></Field>
              <Field label="Foto bukti" className="sm:col-span-2" hint="Disimpan ke /data/uploads oleh backend nanti">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
                  <Paperclip className="size-4" /> {file || "Pilih file (jpg/png/pdf, maks. 10 MB)"}
                  <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")} />
                </label>
              </Field>
            </div>
            <div className="flex justify-end border-t p-4">
              <ConfirmDialog
                title={`Tukar ${pu ? formatMoney(pu, "USD") : ""} → ${pr ? formatMoney(pr, to) : ""}?`}
                description={diff ? `Selisih kurs ${diff.isNegative() ? "rugi" : "laba"} ${formatMoney(diff.abs(), "USD")} dicatat ke 7-1000 (J-04).` : undefined}
                onConfirm={() => {
                  const r = actions.createExchange({ exchangeDate: date, fromAmountUsd: pu!, toCurrency: to, toAmount: pr!, bankFeeUsd: pf, note })
                  if (r.ok) reset()
                  return r
                }}
                trigger={<Button disabled={!pu || !pr || !biRate}>Simpan & buat jurnal</Button>}
              />
            </div>
          </Section>
        )}
        <aside className="grid h-fit gap-3">
          <Section title="Perbandingan kurs">
            <div className="grid gap-3 p-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Kurs aktual</p>
                  <p className="num text-lg font-semibold">{actual ? formatNumber(actual, 4) : "—"}</p>
                  <p className="text-[11px] text-muted-foreground">{to} per USD</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Kurs BI {fmtDate(date)}</p>
                  <p className="num text-lg font-semibold">{biQuote ? formatNumber(biQuote, 4) : <span className="text-destructive">belum ada</span>}</p>
                  <p className="text-[11px] text-muted-foreground">{to} per USD</p>
                </div>
              </div>
              {diff && (
                <dl className="grid gap-1.5 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Dicatat di Kas {to} (kurs BI)</dt><dd><Money value={bookedUsd!} currency="USD" /></dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">USD aktual keluar</dt><dd><Money value={pu!} currency="USD" /></dd></div>
                  <div className="flex justify-between border-t pt-1.5 font-semibold"><dt>{diff.isNegative() ? "Rugi" : "Laba"} kurs terealisasi</dt><dd><Money value={diff} currency="USD" signed /></dd></div>
                </dl>
              )}
            </div>
          </Section>
        </aside>
      </div>

      <Section title="Riwayat tukar valuta" className="mt-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">No.</th>
                <th className="px-2 py-2 text-left font-medium">Tanggal</th>
                <th className="px-2 py-2 text-right font-medium">USD keluar</th>
                <th className="px-2 py-2 text-center font-medium" />
                <th className="px-2 py-2 text-right font-medium">Diterima</th>
                <th className="px-2 py-2 text-right font-medium">Kurs aktual</th>
                <th className="px-4 py-2 text-left font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody>
              {db.currencyExchanges.map((x) => (
                <tr key={x.id} className="border-t">
                  <td className="px-4 py-2 font-mono text-xs">{x.docNo}</td>
                  <td className="px-2 py-2">{fmtDate(x.exchangeDate)}</td>
                  <td className="px-2 py-2 text-right"><Money value={x.fromAmountUsd} currency="USD" /></td>
                  <td className="px-2 py-2 text-center text-muted-foreground"><ArrowRight className="mx-auto size-3.5" /></td>
                  <td className="px-2 py-2 text-right"><Money value={x.toAmount} currency={x.toCurrency} /></td>
                  <td className="num px-2 py-2 text-right">{formatNumber(D(x.toAmount).div(D(x.fromAmountUsd)), 4)}</td>
                  <td className="px-4 py-2 text-muted-foreground">{x.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  )
}
