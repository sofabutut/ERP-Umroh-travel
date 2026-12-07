"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader, Section } from "@/components/shared/page-header"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Money } from "@/components/shared/money"
import { useStore, vendorAdvanceRemaining } from "@/lib/store"
import { can } from "@/lib/permissions"
import { categoryName, kloterOf } from "@/lib/selectors"
import { D, formatMoney, parseMoneyInput } from "@/lib/money"
import { fmtDate } from "@/lib/dates"
import type { Currency } from "@/lib/types"

/** F-C02a / F-47a: alokasi uang muka vendor (1-1600) ke kloter, J-29. */
export default function AlokasiPage() {
  const { db, user, actions } = useStore()
  const vendorsWithAdvance = db.vendors
    .flatMap((v) => (["SAR", "USD"] as Currency[]).map((c) => ({ v, c, rem: vendorAdvanceRemaining(db, v.id, c) })))
    .filter((x) => x.rem.greaterThan(0))
  const [key, setKey] = React.useState("")
  const sel = vendorsWithAdvance.find((x) => `${x.v.id}|${x.c}` === key)
  const [date, setDate] = React.useState(db.today)
  const [kloter, setKloter] = React.useState("")
  const [city, setCity] = React.useState("")
  const [cat, setCat] = React.useState("")
  const [amount, setAmount] = React.useState("")
  const parsed = parseMoneyInput(amount)
  const over = sel && parsed && D(parsed).greaterThan(sel.rem)

  return (
    <>
      <PageHeader title="Alokasi uang muka vendor" description="Deposit hotel yang dibayar di muka dibebankan ke kloter saat dipakai." code="F-C02a · F-47a" />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {vendorsWithAdvance.length === 0 && <p className="text-sm text-muted-foreground">Tidak ada sisa uang muka vendor.</p>}
        {vendorsWithAdvance.map((x) => (
          <div key={x.v.id + x.c} className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">Sisa uang muka</p>
            <p className="font-medium">{x.v.name}</p>
            <Money value={x.rem} currency={x.c} className="text-lg font-semibold" />
          </div>
        ))}
      </div>
      {can(user, "vendor.pay") && (
        <Section title="Alokasi baru" className="mb-4">
          <div className="grid gap-4 p-4 md:grid-cols-3">
            <Field label="Vendor & mata uang" required><SimpleSelect value={key} onChange={setKey} options={vendorsWithAdvance.map((x) => ({ value: `${x.v.id}|${x.c}`, label: `${x.v.name} (${x.c})` }))} /></Field>
            <Field label="Tanggal" required><Input type="date" value={date} max={db.today} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Kloter" required><SimpleSelect value={kloter} onChange={setKloter} options={db.kloters.filter((k) => !["closed", "draft", "cancelled"].includes(k.status)).map((k) => ({ value: k.id, label: k.code }))} /></Field>
            <Field label="Kategori" required><SimpleSelect value={cat} onChange={setCat} options={db.categories.filter((c) => c.allowedFor.includes("office")).map((c) => ({ value: c.id, label: c.name }))} /></Field>
            <Field label="Kota" required><SimpleSelect value={city} onChange={setCity} options={db.cities.map((c) => ({ value: c.id, label: c.name }))} /></Field>
            <Field label="Jumlah" required error={over ? `Melebihi sisa ${formatMoney(sel!.rem, sel!.c)}` : undefined}><MoneyInput currency={sel?.c ?? "SAR"} value={amount} onChange={setAmount} /></Field>
          </div>
          <div className="flex justify-end border-t p-4">
            <ConfirmDialog
              title="Alokasikan uang muka?"
              description={`${parsed ? formatMoney(parsed, sel?.c ?? "SAR") : ""} dari ${sel?.v.name} menjadi biaya ${kloterOf(db, kloter)?.code} (${categoryName(db, cat)}).`}
              onConfirm={() => {
                const r = actions.createAllocation({ allocationDate: date, vendorId: sel!.v.id, kloterId: kloter, cityId: city, categoryId: cat, currency: sel!.c, amountOrig: parsed! })
                if (r.ok) setAmount("")
                return r
              }}
              trigger={<Button disabled={!sel || !kloter || !cat || !city || !parsed || !!over}>Simpan alokasi</Button>}
            />
          </div>
        </Section>
      )}
      <Section title="Riwayat alokasi">
        <table className="w-full text-sm">
          <tbody>
            {db.vendorAllocations.map((a) => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="px-4 py-2 font-mono text-xs">{a.docNo}</td>
                <td className="px-2 py-2">{fmtDate(a.allocationDate)}</td>
                <td className="px-2 py-2">{db.vendors.find((v) => v.id === a.vendorId)?.name} → {kloterOf(db, a.kloterId)?.code}<p className="text-xs text-muted-foreground">{categoryName(db, a.categoryId)}</p></td>
                <td className="px-4 py-2 text-right"><Money value={a.amountOrig} currency={a.currency} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  )
}
