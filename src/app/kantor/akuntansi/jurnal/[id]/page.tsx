"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { EmptyState, KV, PageHeader, Section } from "@/components/shared/page-header"
import { StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { Field } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { accountName, categoryName, cityName, kloterOf, personName, travelOf } from "@/lib/selectors"
import { formatMoney, formatRate, sum } from "@/lib/money"
import { fmtDate } from "@/lib/dates"
import { SOURCE_LABEL } from "@/lib/labels"

export default function JournalDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { db, journals, user, actions } = useStore()
  const e = journals.find((x) => x.id === id)
  const [open, setOpen] = React.useState(false)
  const [date, setDate] = React.useState(db.today)
  if (!e) return <EmptyState title="Jurnal tidak ditemukan" />
  const reversal = journals.find((x) => x.reversalOfId === e.id)
  const original = journals.find((x) => x.id === e.reversalOfId)
  const party = (t?: string, pid?: string) => (t === "person" ? personName(db, pid) : t === "travel" ? travelOf(db, pid)?.code : t === "vendor" ? db.vendors.find((v) => v.id === pid)?.name : undefined)
  const canReverse = can(user, "journal.write") && e.status === "posted" && !e.reversalOfId && !["kloter_revenue", "kloter_cogs", "kloter_cancel", "opening"].includes(e.sourceType)
  return (
    <>
      <Link href="/kantor/akuntansi/jurnal" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Daftar jurnal</Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{e.entryNo}</span><StatusBadge status={e.status} /></span>}
        description={e.memo}
        code="F-J01 · F-53"
        actions={
          canReverse && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button variant="outline"><Undo2 /> Balik</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Balik jurnal {e.entryNo}?</DialogTitle>
                  <DialogDescription>Jurnal kebalikan dibuat dan jurnal asli ditandai “dibalik”. Untuk koreksi dokumen sumber, buat jurnal baru setelahnya.</DialogDescription>
                </DialogHeader>
                <Field label="Tanggal reversal" hint="Harus di periode terbuka (BR-77)"><Input type="date" value={date} onChange={(x) => setDate(x.target.value)} /></Field>
                <DialogFooter><Button onClick={() => { if (actions.reverseJournal(e, date).ok) setOpen(false) }}>Buat reversal</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          )
        }
      />
      <dl className="mb-4 grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-4">
        <KV label="Tanggal">{fmtDate(e.entryDate)}</KV>
        <KV label="Sumber">{SOURCE_LABEL[e.sourceType]} {e.sourceDocNo && <span className="font-mono text-xs text-muted-foreground">{e.sourceDocNo}</span>}</KV>
        <KV label="Aturan">{e.ruleCode}</KV>
        <KV label="Dibuat oleh">{e.createdBy || "Sistem"}</KV>
        {reversal && <KV label="Dibalik oleh"><Link className="font-mono text-xs hover:underline" href={`/kantor/akuntansi/jurnal/${reversal.id}`}>{reversal.entryNo}</Link></KV>}
        {original && <KV label="Reversal dari"><Link className="font-mono text-xs hover:underline" href={`/kantor/akuntansi/jurnal/${original.id}`}>{original.entryNo}</Link></KV>}
      </dl>
      <Section title="Baris jurnal">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Akun</th>
                <th className="px-2 py-2 text-left font-medium">Dimensi</th>
                <th className="px-2 py-2 text-right font-medium">Jumlah asli</th>
                <th className="px-2 py-2 text-right font-medium">Kurs → USD</th>
                <th className="px-2 py-2 text-right font-medium">Debit USD</th>
                <th className="px-4 py-2 text-right font-medium">Kredit USD</th>
              </tr>
            </thead>
            <tbody>
              {e.lines.map((l, i) => (
                <tr key={i} className="border-t align-top">
                  <td className="px-4 py-2"><span className="font-mono text-xs">{l.accountCode}</span> {accountName(db, l.accountCode)}{l.description && <p className="text-xs text-muted-foreground">{l.description}</p>}</td>
                  <td className="px-2 py-2 text-xs text-muted-foreground">
                    {[kloterOf(db, l.kloterId)?.code, l.cityId && cityName(db, l.cityId), party(l.partyType, l.partyId), l.categoryId && categoryName(db, l.categoryId)].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="px-2 py-2 text-right"><Money value={l.amountOrig} currency={l.currency} /></td>
                  <td className="num px-2 py-2 text-right text-xs text-muted-foreground">{formatRate(l.fxRateToUsd)}</td>
                  <td className="px-2 py-2 text-right">{l.debitUsd !== "0.00" && <Money value={l.debitUsd} currency="USD" hideCode />}</td>
                  <td className="px-4 py-2 text-right">{l.creditUsd !== "0.00" && <Money value={l.creditUsd} currency="USD" hideCode />}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t bg-muted/30 font-semibold">
              <tr>
                <td className="px-4 py-2" colSpan={4}>Total {sum(e.lines, (l) => l.debitUsd).equals(sum(e.lines, (l) => l.creditUsd)) ? "✓ seimbang (BR-75)" : "✗ tidak seimbang"}</td>
                <td className="num px-2 py-2 text-right">{formatMoney(sum(e.lines, (l) => l.debitUsd), "USD", { hideCode: true })}</td>
                <td className="num px-4 py-2 text-right">{formatMoney(sum(e.lines, (l) => l.creditUsd), "USD", { hideCode: true })}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Section>
    </>
  )
}
