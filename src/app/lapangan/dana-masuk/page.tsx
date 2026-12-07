"use client"

import * as React from "react"
import { Inbox, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, FieldTitle } from "@/components/field/field-bits"
import { useMe } from "@/components/field/use-me"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/page-header"
import { useStore } from "@/lib/store"
import { fundIntakesOf, kloterOf, personName, sweepOf } from "@/lib/selectors"
import { fmtDate } from "@/lib/dates"
import { D, formatMoney, parseMoneyInput } from "@/lib/money"

/** P-02 / M-02 (revisi v1.9): dana masuk DIINPUT SENDIRI oleh penerima — tidak ada lagi kirim dana + konfirmasi.
 *  PIC: dana dari kantor. Muthowif: dana operasional dari PIC untuk satu kloter yang dipegang.
 *  Saldo langsung bertambah dan tercatat di laporan Finance; tidak bisa dikoreksi setelah disimpan. */
export default function DanaMasukPage() {
  const { db, actions } = useStore()
  const { person, wallet, isPic, active } = useMe()
  const [amount, setAmount] = React.useState("")
  const [date, setDate] = React.useState("")
  const [note, setNote] = React.useState("")
  const [kloter, setKloter] = React.useState("")
  const [fromPic, setFromPic] = React.useState("")
  if (!person || !wallet) return null

  const kloterOptions = isPic ? [] : active.filter((k) => !["draft", "closed", "cancelled"].includes(k.status) && db.muthowifAssignments.some((a) => a.personId === person.id && a.kloterId === k.id) && !sweepOf(db, person.id, k.id))
  const kSel = kloterOptions.some((k) => k.id === kloter) ? kloter : kloterOptions.length === 1 ? kloterOptions[0].id : ""
  const picOptions = kSel ? [...new Set(db.picAssignments.filter((a) => a.kloterId === kSel).map((a) => a.personId))] : []
  const picSel = picOptions.includes(fromPic) ? fromPic : ""
  const receivedDate = date || db.today
  const parsed = parseMoneyInput(amount)
  const valid = Boolean(parsed && D(parsed).greaterThan(0) && note.trim().length >= 3 && receivedDate <= db.today && (isPic || kSel))
  const history = fundIntakesOf(db, person.id)

  function save() {
    const r = actions.recordFundIntake({ personId: person!.id, amountSar: parsed!, receivedDate, note, kloterId: isPic ? undefined : kSel, fromPersonId: isPic ? undefined : picSel || undefined })
    if (r.ok) {
      setAmount("")
      setNote("")
      setDate("")
      setFromPic("")
    }
    return r
  }

  return (
    <>
      <FieldTitle title="Dana masuk" sub={isPic ? "Catat sendiri setiap uang yang Anda terima dari kantor." : "Catat dana operasional yang Anda terima dari PIC untuk kloter yang Anda pegang."} code={isPic ? "P-02" : "M-02"} />
      <Card className="grid gap-4">
        {!isPic && (
          <>
            <Field label="Kloter" required hint={kloterOptions.length ? undefined : "Tidak ada kloter berjalan yang dana operasionalnya masih terbuka"}>
              <SimpleSelect value={kSel} onChange={setKloter} placeholder="Pilih kloter" options={kloterOptions.map((k) => ({ value: k.id, label: `${k.code}${k.label ? " · " + k.label : ""}` }))} className="h-11" />
            </Field>
            <Field label="Diterima dari PIC (opsional)">
              <SimpleSelect value={picSel} onChange={setFromPic} placeholder={kSel ? "Pilih PIC" : "Pilih kloter dulu"} disabled={!kSel} options={picOptions.map((id) => ({ value: id, label: personName(db, id) }))} className="h-11" />
            </Field>
          </>
        )}
        {isPic && <p className="rounded-lg bg-muted px-3 py-2 text-sm">Sumber dana: <b>Kantor</b></p>}
        <Field label="Jumlah diterima" required>
          <MoneyInput currency="SAR" value={amount} onChange={setAmount} large />
        </Field>
        <Field label="Tanggal terima" required hint="Boleh tanggal sebelumnya jika baru dicatat sekarang">
          <Input type="date" value={receivedDate} max={db.today} onChange={(e) => setDate(e.target.value)} className="h-11" />
        </Field>
        <Field label="Catatan" required>
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={isPic ? "mis. Dana operasional hotel Makkah dari Bu Siti" : "mis. Uang lapangan dari Rijal"} />
        </Field>
        <ConfirmDialog
          title={`Catat dana masuk ${parsed ? formatMoney(parsed, "SAR") : ""}?`}
          description={isPic ? "Saldo dompet Anda langsung bertambah dan tercatat di laporan Finance. Data yang sudah disimpan tidak bisa diubah, jadi pastikan jumlahnya sesuai uang fisik." : `Saldo operasional ${kloterOf(db, kSel)?.code ?? ""} langsung bertambah. Sisa yang tidak terpakai akan pindah ke dompet honor setelah laporan kloter selesai. Data tidak bisa diubah setelah disimpan.`}
          confirmLabel="Ya, simpan"
          onConfirm={save}
          trigger={<Button className="h-12 text-base" disabled={!valid}><Plus /> Simpan dana masuk</Button>}
        />
      </Card>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold">Riwayat dana masuk</h2>
        {history.length === 0 ? (
          <EmptyState icon={<Inbox />} title="Belum ada dana masuk" />
        ) : (
          <Card className="divide-y p-0">
            {history.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate">{f.kind === "office_to_pic" ? "Dari kantor" : `${kloterOf(db, f.kloterId)?.code}${f.fromPersonId ? " · dari " + personName(db, f.fromPersonId) : ""}`}</p>
                  <p className="truncate text-xs text-muted-foreground">{fmtDate(f.receivedDate)} · {f.note}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{f.docNo}</p>
                </div>
                <span className="num shrink-0 font-medium text-success">+{formatMoney(f.amountSar, "SAR")}</span>
              </div>
            ))}
          </Card>
        )}
      </section>
    </>
  )
}
