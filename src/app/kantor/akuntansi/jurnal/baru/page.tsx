"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import Decimal from "decimal.js"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader, Section } from "@/components/shared/page-header"
import { Field, SimpleSelect } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { personName } from "@/lib/selectors"
import { safeRate } from "@/lib/accounting"
import { D, formatMoney, parseMoneyInput } from "@/lib/money"
import type { Currency, JournalLine } from "@/lib/types"
import { cn } from "@/lib/utils"

interface L {
  key: string
  account: string
  currency: Currency
  debit: string
  credit: string
  partyId: string
  kloterId: string
}
const blank = (): L => ({ key: crypto.randomUUID(), account: "", currency: "USD", debit: "", credit: "", partyId: "", kloterId: "" })

/** F-J02 / F-52: jurnal manual multi-baris, multi-mata uang. Simpan aktif hanya bila debit = kredit (USD). */
export default function ManualJournalPage() {
  const { db, actions } = useStore()
  const router = useRouter()
  const [date, setDate] = React.useState(db.today)
  const [memo, setMemo] = React.useState("")
  const [lines, setLines] = React.useState<L[]>([blank(), blank()])
  const upd = (key: string, p: Partial<L>) => setLines((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)))
  const usd = (l: L, side: "debit" | "credit") => {
    const v = parseMoneyInput(l[side])
    const r = safeRate(db, l.currency, date)
    return v && r ? D(v).times(D(r)).toDecimalPlaces(2) : new Decimal(0)
  }
  const td = lines.reduce((a, l) => a.plus(usd(l, "debit")), new Decimal(0))
  const tc = lines.reduce((a, l) => a.plus(usd(l, "credit")), new Decimal(0))
  const diff = td.minus(tc)
  const balanced = td.greaterThan(0) && diff.abs().lessThanOrEqualTo(0.05)
  const accounts = db.accounts.filter((a) => !a.isHeader && !a.isVirtual && a.isActive)
  const partyOptions = (code: string) => {
    const t = db.accounts.find((a) => a.code === code)?.partyType
    if (t === "travel") return db.travels.map((x) => ({ value: x.id, label: x.code }))
    if (t === "person") return db.persons.map((x) => ({ value: x.id, label: personName(db, x.id) }))
    if (t === "vendor") return db.vendors.map((x) => ({ value: x.id, label: x.name }))
    return null
  }

  function save() {
    const r = actions.createManualJournal({
      entryDate: date,
      memo,
      lines: lines
        .filter((l) => l.account && (parseMoneyInput(l.debit) || parseMoneyInput(l.credit)))
        .map((l) => {
          const acc = db.accounts.find((a) => a.code === l.account)
          const side = parseMoneyInput(l.debit) ? "debit" : "credit"
          return { accountCode: l.account, currency: l.currency, amountOrig: parseMoneyInput(side === "debit" ? l.debit : l.credit)!, side, partyType: acc?.partyType as JournalLine["partyType"], partyId: l.partyId || undefined, kloterId: l.kloterId || undefined }
        }),
    })
    if (r.ok) router.push(`/kantor/akuntansi/jurnal/${r.id}`)
  }

  return (
    <>
      <PageHeader title="Jurnal manual" description="Untuk koreksi dan transaksi yang tidak punya form khusus. Akun kontrol wajib diisi party; akun header & virtual tidak bisa dipakai." code="F-J02 · F-52" />
      <Section>
        <div className="grid gap-4 border-b p-4 sm:grid-cols-[180px_1fr]">
          <Field label="Tanggal" required hint="Kurs BI tanggal ini dipakai untuk valas"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Memo" required><Input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="mis. Koreksi salah akun EXP/2026/11/0003" /></Field>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Akun</th>
                <th className="w-24 px-2 py-2 text-left font-medium">Mata uang</th>
                <th className="px-2 py-2 text-left font-medium">Party / kloter</th>
                <th className="w-36 px-2 py-2 text-right font-medium">Debit</th>
                <th className="w-36 px-2 py-2 text-right font-medium">Kredit</th>
                <th className="w-28 px-2 py-2 text-right font-medium">USD</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const po = partyOptions(l.account)
                const allowed = db.accounts.find((a) => a.code === l.account)?.allowedCurrencies ?? ["USD"]
                return (
                  <tr key={l.key} className="border-t align-top">
                    <td className="px-4 py-2">
                      <SimpleSelect value={l.account} onChange={(v) => upd(l.key, { account: v, currency: (db.accounts.find((a) => a.code === v)?.allowedCurrencies[0] ?? "USD") as Currency, partyId: "" })} options={accounts.map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))} placeholder="Pilih akun" />
                    </td>
                    <td className="px-2 py-2"><SimpleSelect value={l.currency} onChange={(v) => upd(l.key, { currency: v as Currency })} options={(["USD", "IDR", "SAR"] as Currency[]).map((c) => ({ value: c, label: c, disabled: allowed.length > 0 && !allowed.includes(c) }))} /></td>
                    <td className="px-2 py-2">
                      <div className="grid gap-1">
                        {po && <SimpleSelect value={l.partyId} onChange={(v) => upd(l.key, { partyId: v })} options={po} placeholder="Party (wajib)" />}
                        <SimpleSelect value={l.kloterId} onChange={(v) => upd(l.key, { kloterId: v })} options={db.kloters.map((k) => ({ value: k.id, label: k.code }))} placeholder="Kloter (opsional)" />
                      </div>
                    </td>
                    <td className="px-2 py-2"><Input className="num text-right" value={l.debit} onChange={(e) => upd(l.key, { debit: e.target.value, credit: e.target.value ? "" : l.credit })} aria-label="Debit" /></td>
                    <td className="px-2 py-2"><Input className="num text-right" value={l.credit} onChange={(e) => upd(l.key, { credit: e.target.value, debit: e.target.value ? "" : l.debit })} aria-label="Kredit" /></td>
                    <td className="num px-2 py-2 pt-4 text-right text-xs text-muted-foreground">{formatMoney(usd(l, "debit").minus(usd(l, "credit")), "USD", { hideCode: true })}</td>
                    <td className="py-2 pr-2">{lines.length > 2 && <Button variant="ghost" size="icon-sm" onClick={() => setLines((xs) => xs.filter((x) => x.key !== l.key))} aria-label="Hapus baris"><Trash2 /></Button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t p-4">
          <Button variant="outline" size="sm" onClick={() => setLines((xs) => [...xs, blank()])}><Plus /> Tambah baris</Button>
          <div className={cn("ml-auto text-sm num", balanced ? "text-success" : "text-destructive")}>
            Debit {formatMoney(td, "USD")} · Kredit {formatMoney(tc, "USD")} · {balanced ? "seimbang" : `selisih ${formatMoney(diff, "USD")}`}
          </div>
          <Button onClick={save} disabled={!balanced || !memo.trim()}>Posting jurnal</Button>
        </div>
      </Section>
    </>
  )
}
