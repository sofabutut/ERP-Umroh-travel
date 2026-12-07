"use client"

import * as React from "react"
import type Decimal from "decimal.js"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Field, MoneyInput } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { kloterOf, personName } from "@/lib/selectors"
import { D, formatMoney, parseMoneyInput } from "@/lib/money"

/** Finance menambah / mengurangi dompet honor muthowif untuk satu kloter (J-31). */
export function AdjustHonorDialog({ personId, kloterId, current, triggerLabel }: { personId: string; kloterId: string; current: Decimal; triggerLabel?: string }) {
  const { db, actions } = useStore()
  const [open, setOpen] = React.useState(false)
  const [dir, setDir] = React.useState<"plus" | "minus">("plus")
  const [v, setV] = React.useState("")
  const [reason, setReason] = React.useState("")
  const parsed = parseMoneyInput(v)
  const signed = parsed ? (dir === "minus" ? D(parsed).negated() : D(parsed)) : null
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setDir("plus"); setV(""); setReason("") } }}>
      <DialogTrigger asChild><Button size="xs" variant="outline">{triggerLabel ?? "Koreksi"}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Koreksi dompet honor – {personName(db, personId)} · {kloterOf(db, kloterId)?.code}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">Honor kloter ini sekarang <b className="text-foreground">{formatMoney(current, "SAR")}</b>.</p>
          <ToggleGroup type="single" variant="outline" value={dir} onValueChange={(x) => x && setDir(x as "plus" | "minus")} className="grid w-full grid-cols-2">
            <ToggleGroupItem value="plus">Tambah (+)</ToggleGroupItem>
            <ToggleGroupItem value="minus">Kurangi (−)</ToggleGroupItem>
          </ToggleGroup>
          <Field label="Jumlah" required><MoneyInput currency="SAR" value={v} onChange={setV} /></Field>
          <Field label="Alasan" required hint="Minimal 5 karakter, tampil ke muthowif"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="mis. Sisa terlalu besar, ada snack belum dilaporkan" /></Field>
          {signed && <p className="text-sm">Honor setelah koreksi: <b>{formatMoney(current.plus(signed), "SAR")}</b></p>}
        </div>
        <DialogFooter><Button disabled={!signed || signed.isZero() || reason.trim().length < 5} onClick={() => { if (actions.adjustMuthowifHonor(personId, kloterId, signed!.toFixed(2), reason).ok) setOpen(false) }}>Simpan koreksi</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

