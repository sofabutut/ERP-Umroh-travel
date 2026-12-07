"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader, Section } from "@/components/shared/page-header"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Money } from "@/components/shared/money"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { accountName } from "@/lib/selectors"
import { formatMoney, parseMoneyInput } from "@/lib/money"
import { fmtDate } from "@/lib/dates"

/** F-C03: biaya kantor Indonesia (akun 6-xxxx), J-19. */
export default function BiayaKantorPage() {
  const { db, user, actions } = useStore()
  const [date, setDate] = React.useState(db.today)
  const [acc, setAcc] = React.useState("")
  const [from, setFrom] = React.useState<"CASH_IDR" | "BANK_USD">("CASH_IDR")
  const [amount, setAmount] = React.useState("")
  const [desc, setDesc] = React.useState("")
  const cur = from === "CASH_IDR" ? "IDR" : "USD"
  const parsed = parseMoneyInput(amount)
  return (
    <>
      <PageHeader title="Biaya kantor" description="Beban operasional Indonesia yang tidak terkait kloter (gaji staf, sewa, listrik)." code="F-C03 · J-19" />
      {can(user, "journal.write") && (
        <Section title="Biaya baru" className="mb-4">
          <div className="grid gap-4 p-4 md:grid-cols-3">
            <Field label="Tanggal" required><Input type="date" value={date} max={db.today} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Akun beban" required><SimpleSelect value={acc} onChange={setAcc} options={db.accounts.filter((a) => a.code.startsWith("6-") && !a.isHeader && a.isActive).map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))} /></Field>
            <Field label="Dibayar dari" required><SimpleSelect value={from} onChange={(x) => setFrom(x as typeof from)} options={[{ value: "CASH_IDR", label: "1-1200 Kas IDR" }, { value: "BANK_USD", label: "1-1100 Bank USD" }]} /></Field>
            <Field label={`Jumlah (${cur})`} required><MoneyInput currency={cur} value={amount} onChange={setAmount} /></Field>
            <Field label="Keterangan" required className="md:col-span-2"><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
          </div>
          <div className="flex justify-end border-t p-4">
            <ConfirmDialog
              title={`Catat biaya ${parsed ? formatMoney(parsed, cur) : ""}?`}
              description={`Debit ${acc} ${accountName(db, acc)} / Kredit ${from === "CASH_IDR" ? "Kas IDR" : "Bank USD"}, kurs BI ${fmtDate(date)}.`}
              onConfirm={() => {
                const r = actions.createOfficeExpense({ expenseDate: date, accountCode: acc, paidFrom: from, currency: cur, amountOrig: parsed!, description: desc })
                if (r.ok) { setAmount(""); setDesc("") }
                return r
              }}
              trigger={<Button disabled={!acc || !parsed || !desc}>Simpan biaya</Button>}
            />
          </div>
        </Section>
      )}
      <Section title="Riwayat biaya kantor">
        <table className="w-full text-sm">
          <tbody>
            {db.officeExpenses.map((o) => (
              <tr key={o.id} className="border-b last:border-0">
                <td className="px-4 py-2 font-mono text-xs">{o.docNo}</td>
                <td className="px-2 py-2 whitespace-nowrap">{fmtDate(o.expenseDate)}</td>
                <td className="px-2 py-2">{o.description}<p className="text-xs text-muted-foreground">{o.accountCode} {accountName(db, o.accountCode)}</p></td>
                <td className="px-4 py-2 text-right"><Money value={o.amountOrig} currency={o.currency} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  )
}
