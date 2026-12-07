"use client"

import * as React from "react"
import { Lock, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { expenseCategoriesFor, expenseEditWindow, isMuthowif, personName, POST_SUBMIT_EDITABLE } from "@/lib/selectors"
import { PHASE_LABEL, PHASES, positionFullLabel } from "@/lib/positions"
import { fmtDate } from "@/lib/dates"
import { formatNumber, parseMoneyInput } from "@/lib/money"
import type { Expense, PicPosition, ReportPhase } from "@/lib/types"

/** v1.6: Finance mengoreksi pengeluaran PIC/muthowif yang sudah diajukan / disetujui (salah input / anomali).
 *  Status tidak berubah; jurnal mengikuti nilai baru. Terkunci H+3 setelah kloter dinyatakan pulang. */
export function EditExpenseDialog({ expense, size = "icon" }: { expense: Expense; size?: "icon" | "button" }) {
  const { db, user } = useStore()
  if (!can(user, "expense.approve") || !POST_SUBMIT_EDITABLE.includes(expense.status)) return null
  const win = expenseEditWindow(db, expense.kloterId)
  if (win.locked)
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex size-7 items-center justify-center text-muted-foreground" aria-label="Masa koreksi berakhir"><Lock className="size-3.5" /></span>
        </TooltipTrigger>
        <TooltipContent>Masa koreksi berakhir{win.lockDate ? ` ${fmtDate(win.lockDate)} (H+3 kepulangan)` : ""}</TooltipContent>
      </Tooltip>
    )
  return <EditExpenseDialogInner expense={expense} lockDate={win.lockDate} size={size} />
}

function EditExpenseDialogInner({ expense: e, lockDate, size }: { expense: Expense; lockDate: string | null; size: "icon" | "button" }) {
  const { db, actions } = useStore()
  const [open, setOpen] = React.useState(false)
  const init = React.useCallback(
    () => ({ amount: formatNumber(e.amountSar), date: e.expenseDate, cityId: e.cityId, categoryId: e.categoryId, phase: (e.reportPhase ?? "") as ReportPhase | "", position: e.picPosition ?? "", desc: e.description, hasReceipt: e.hasReceipt ? "yes" : "no", noReason: e.noReceiptReason ?? "", vendorId: e.vendorId ?? "", reason: "" }),
    [e],
  )
  const [f, setF] = React.useState(init)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const muth = isMuthowif(db, e.personId)
  const role = muth ? "muthowif" : "pic"
  const cats = expenseCategoriesFor(db, role, (f.position || e.picPosition || db.persons.find((p) => p.id === e.personId)?.picPosition) as PicPosition | undefined, e.categoryId)
  const needNote = Boolean(cats.find((c) => c.id === f.categoryId)?.requiresNote)
  const positions = muth ? [] : [...new Set(db.picAssignments.filter((a) => a.kloterId === e.kloterId && a.personId === e.personId).map((a) => a.position))]
  const parsed = parseMoneyInput(f.amount)
  const valid = parsed && f.desc.trim() && (!needNote || f.desc.trim().length >= 10) && f.categoryId && f.cityId && (muth || f.phase) && (f.hasReceipt === "yes" || f.noReason.trim().length >= 10) && f.reason.trim().length >= 5

  function save() {
    const r = actions.editExpense(
      e.id,
      { cityId: f.cityId, reportPhase: muth ? undefined : (f.phase as ReportPhase), picPosition: (f.position || undefined) as PicPosition | undefined, categoryId: f.categoryId, expenseDate: f.date, amountSar: parsed!, description: f.desc.trim(), hasReceipt: f.hasReceipt === "yes", noReceiptReason: f.hasReceipt === "no" ? f.noReason.trim() : undefined, photoCount: e.photoCount, vendorId: f.vendorId || undefined },
      f.reason,
    )
    if (r.ok) setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setF(init()) }}>
      <DialogTrigger asChild>
        {size === "icon" ? <Button size="icon-sm" variant="ghost" aria-label={`Koreksi ${e.docNo}`}><Pencil /></Button> : <Button variant="outline"><Pencil /> Koreksi</Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Koreksi {e.docNo}</DialogTitle>
          <DialogDescription>
            {personName(db, e.personId)} ({muth ? "muthowif" : "PIC"}). Untuk salah input / anomali setelah laporan diajukan atau disetujui. Status tetap, jurnal mengikuti nilai baru, pembuat mendapat notifikasi. {lockDate ? `Terbuka sampai ${fmtDate(lockDate)} (H+3 kepulangan).` : "Terbuka sampai H+3 setelah jamaah pulang."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Jumlah" required><MoneyInput currency="SAR" value={f.amount} onChange={(v) => set("amount", v)} /></Field>
          <Field label="Tanggal" required><Input type="date" value={f.date} max={db.today} onChange={(x) => set("date", x.target.value)} /></Field>
          {!muth && (
            <Field label="Pelaporan" required className="sm:col-span-2">
              <ToggleGroup type="single" variant="outline" value={f.phase} onValueChange={(v) => v && set("phase", v as ReportPhase)} className="grid w-full grid-cols-2">
                {PHASES.map((ph) => <ToggleGroupItem key={ph} value={ph}>{PHASE_LABEL[ph]}</ToggleGroupItem>)}
              </ToggleGroup>
            </Field>
          )}
          {positions.length > 1 && (
            <Field label="Posisi" className="sm:col-span-2"><SimpleSelect value={f.position} onChange={(v) => set("position", v)} options={positions.map((p) => ({ value: p, label: positionFullLabel(db, p) }))} /></Field>
          )}
          <Field label="Kategori" required><SimpleSelect value={f.categoryId} onChange={(v) => set("categoryId", v)} options={cats.map((c) => ({ value: c.id, label: c.name }))} /></Field>
          <Field label="Kota" required><SimpleSelect value={f.cityId} onChange={(v) => set("cityId", v)} options={db.cities.map((c) => ({ value: c.id, label: c.name }))} /></Field>
          <Field label="Keterangan" required className="sm:col-span-2"><Input value={f.desc} onChange={(x) => set("desc", x.target.value)} /></Field>
          {!muth && <Field label="Vendor"><SimpleSelect value={f.vendorId} onChange={(v) => set("vendorId", v)} placeholder="Tanpa vendor" options={db.vendors.map((v) => ({ value: v.id, label: v.name }))} /></Field>}
          <Field label="Nota" required>
            <ToggleGroup type="single" variant="outline" value={f.hasReceipt} onValueChange={(v) => v && set("hasReceipt", v)} className="grid w-full grid-cols-2">
              <ToggleGroupItem value="yes">Ada nota</ToggleGroupItem>
              <ToggleGroupItem value="no">Tanpa nota</ToggleGroupItem>
            </ToggleGroup>
          </Field>
          {f.hasReceipt === "no" && <Field label="Alasan tanpa nota" required hint="Minimal 10 karakter" className="sm:col-span-2"><Input value={f.noReason} onChange={(x) => set("noReason", x.target.value)} /></Field>}
          <Field label="Alasan koreksi" required hint="Minimal 5 karakter, tercatat di riwayat & dikirim ke pembuat" className="sm:col-span-2">
            <Textarea rows={2} value={f.reason} onChange={(x) => set("reason", x.target.value)} placeholder="mis. Nominal di nota 1.250, bukan 12.500" />
          </Field>
        </div>
        <DialogFooter><Button disabled={!valid} onClick={save}>Simpan koreksi</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
