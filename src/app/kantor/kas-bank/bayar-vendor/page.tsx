"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { PageHeader, Section } from "@/components/shared/page-header"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Money } from "@/components/shared/money"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { categoryName, kloterOf } from "@/lib/selectors"
import { formatMoney, parseMoneyInput } from "@/lib/money"
import { fmtDate } from "@/lib/dates"
import type { CashAccountKey, Currency } from "@/lib/types"

const FROM: Record<CashAccountKey, { label: string; cur: Currency }> = {
  BANK_USD: { label: "1-1100 Bank USD", cur: "USD" },
  CASH_SAR: { label: "1-1300 Kas SAR Kantor", cur: "SAR" },
  CASH_IDR: { label: "1-1200 Kas IDR", cur: "IDR" },
}

/** F-C02 / F-47 Alur F: bayar vendor langsung dari kantor, langsung posted. */
export default function BayarVendorPage() {
  const { db, user, actions } = useStore()
  const [kind, setKind] = React.useState<"kloter_cost" | "vendor_advance">("kloter_cost")
  const [date, setDate] = React.useState(db.today)
  const [vendor, setVendor] = React.useState("")
  const [kloter, setKloter] = React.useState("")
  const [city, setCity] = React.useState("")
  const [cat, setCat] = React.useState("")
  const [from, setFrom] = React.useState<CashAccountKey>("BANK_USD")
  const [amount, setAmount] = React.useState("")
  const [desc, setDesc] = React.useState("")
  const parsed = parseMoneyInput(amount)
  const cur = FROM[from].cur
  const valid = vendor && parsed && desc && (kind === "vendor_advance" || (kloter && cat && city))
  const v = db.vendors.find((x) => x.id === vendor)

  return (
    <>
      <PageHeader title="Bayar vendor" description="Untuk biaya kloter yang dibayar langsung dari kantor (visa, hotel, bus). Langsung tercatat karena dibuat Finance." code="F-C02 · F-47" />
      {can(user, "vendor.pay") && (
        <Section title="Pembayaran baru" className="mb-4">
          <div className="grid gap-4 p-4 md:grid-cols-3">
            <Field label="Jenis" className="md:col-span-3">
              <ToggleGroup type="single" variant="outline" value={kind} onValueChange={(x) => x && setKind(x as typeof kind)} className="justify-start">
                <ToggleGroupItem value="kloter_cost">Biaya kloter</ToggleGroupItem>
                <ToggleGroupItem value="vendor_advance">Uang muka vendor (deposit, kloter belum jelas)</ToggleGroupItem>
              </ToggleGroup>
            </Field>
            <Field label="Tanggal bayar" required><Input type="date" value={date} max={db.today} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Vendor" required>
              <SimpleSelect value={vendor} onChange={(x) => { setVendor(x); const vv = db.vendors.find((y) => y.id === x); if (vv) { setFrom(vv.defaultCurrency === "USD" ? "BANK_USD" : vv.defaultCurrency === "SAR" ? "CASH_SAR" : "CASH_IDR"); if (vv.cityId) setCity(vv.cityId) } }} options={db.vendors.filter((x) => x.isActive).map((x) => ({ value: x.id, label: x.name }))} />
            </Field>
            <Field label="Dibayar dari" required>
              <SimpleSelect value={from} onChange={(x) => setFrom(x as CashAccountKey)} options={Object.entries(FROM).map(([k, x]) => ({ value: k, label: x.label }))} />
            </Field>
            {kind === "kloter_cost" && (
              <>
                <Field label="Kloter" required><SimpleSelect value={kloter} onChange={setKloter} options={db.kloters.filter((k) => !["closed", "draft"].includes(k.status)).map((k) => ({ value: k.id, label: `${k.code} · ${k.label ?? ""}` }))} /></Field>
                <Field label="Kategori" required><SimpleSelect value={cat} onChange={setCat} options={db.categories.filter((c) => c.allowedFor.includes("office")).map((c) => ({ value: c.id, label: c.name }))} /></Field>
                <Field label="Kota" required><SimpleSelect value={city} onChange={setCity} options={db.cities.map((c) => ({ value: c.id, label: c.name }))} /></Field>
              </>
            )}
            <Field label={`Jumlah (${cur})`} required><MoneyInput currency={cur} value={amount} onChange={setAmount} /></Field>
            <Field label="Keterangan" required className="md:col-span-2"><Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="mis. Visa umrah 45 pax" /></Field>
          </div>
          <div className="flex justify-end border-t p-4">
            <ConfirmDialog
              title={`Bayar ${parsed ? formatMoney(parsed, cur) : ""} ke ${v?.name ?? ""}?`}
              description={kind === "vendor_advance" ? "Dicatat sebagai aset 1-1600 Uang Muka Vendor (J-12a), dialokasikan ke kloter saat dipakai." : `Dicatat sebagai biaya ${kloterOf(db, kloter)?.code} kategori ${categoryName(db, cat)} (J-12).`}
              onConfirm={() => {
                const r = actions.createVendorPayment({ paymentDate: date, vendorId: vendor, paymentKind: kind, kloterId: kind === "kloter_cost" ? kloter : undefined, cityId: kind === "kloter_cost" ? city : undefined, categoryId: kind === "kloter_cost" ? cat : undefined, paidFrom: from, currency: cur, amountOrig: parsed!, description: desc })
                if (r.ok) { setAmount(""); setDesc("") }
                return r
              }}
              trigger={<Button disabled={!valid}>Simpan pembayaran</Button>}
            />
          </div>
        </Section>
      )}
      <Section title="Riwayat pembayaran vendor">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">No.</th>
                <th className="px-2 py-2 text-left font-medium">Tanggal</th>
                <th className="px-2 py-2 text-left font-medium">Vendor</th>
                <th className="px-2 py-2 text-left font-medium">Untuk</th>
                <th className="px-4 py-2 text-right font-medium">Jumlah</th>
              </tr>
            </thead>
            <tbody>
              {db.vendorPayments.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="px-4 py-2 font-mono text-xs">{p.docNo}</td>
                  <td className="px-2 py-2">{fmtDate(p.paymentDate)}</td>
                  <td className="px-2 py-2">{db.vendors.find((x) => x.id === p.vendorId)?.name}</td>
                  <td className="px-2 py-2">{p.paymentKind === "vendor_advance" ? <span className="text-muted-foreground">Uang muka vendor</span> : `${kloterOf(db, p.kloterId)?.code} · ${categoryName(db, p.categoryId)}`}<p className="text-xs text-muted-foreground">{p.description}</p></td>
                  <td className="px-4 py-2 text-right"><Money value={p.amountOrig} currency={p.currency} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  )
}
