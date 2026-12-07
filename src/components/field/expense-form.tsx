"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Camera, CloudOff, ImagePlus, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Card } from "@/components/field/field-bits"
import { useMe } from "@/components/field/use-me"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useStore } from "@/lib/store"
import { addDays, fmtDate } from "@/lib/dates"
import { formatMoney, formatNumber, parseMoneyInput } from "@/lib/money"
import { expenseCategoriesFor, expenseEditWindow, muthowifOps, personName, POST_SUBMIT_EDITABLE, sweepOf } from "@/lib/selectors"
import { cityOfPosition, PHASE_LABEL, PHASES, PIC_GROUP_LABEL, picAccountName, positionFullLabel, positionGroup } from "@/lib/positions"
import type { Expense, PicPosition, ReportPhase } from "@/lib/types"

const DRAFT_KEY = "erp4b-expense-form"

/** P-04 / M-03: form satu layar untuk HP. Isian disimpan di browser sampai berhasil terkirim (PRD 15.6).
 *  v1.6: muthowif tanpa pilihan kedatangan/kepulangan; mode koreksi untuk baris yang sudah diajukan/disetujui. */
export function ExpenseForm({ expense, onDone }: { expense?: Expense; onDone?: () => void }) {
  const { db, actions } = useStore()
  const router = useRouter()
  const { person, isPic, kloters } = useMe()
  // muthowif: kloter yang dana operasionalnya sudah ditutup tidak bisa ditambah pengeluaran (BR-42)
  const usable = kloters.filter((k) => !["closed", "cancelled", "draft"].includes(k.status) && (isPic || !person || !sweepOf(db, person.id, k.id) || k.id === expense?.kloterId))
  const saved = React.useMemo(() => {
    if (expense) return null
    try {
      return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Record<string, string> | null
    } catch {
      return null
    }
  }, [expense])
  const [kloterId, setKloterId] = React.useState(expense?.kloterId ?? saved?.kloterId ?? usable[0]?.id ?? "")
  const [date, setDate] = React.useState(expense?.expenseDate ?? saved?.date ?? db.today)
  const [cityId, setCityId] = React.useState(expense?.cityId ?? saved?.cityId ?? "")
  const [categoryId, setCategoryId] = React.useState(expense?.categoryId ?? saved?.categoryId ?? "")
  const [amount, setAmount] = React.useState(expense ? formatNumber(expense.amountSar) : saved?.amount ?? "")
  const [desc, setDesc] = React.useState(expense?.description ?? saved?.desc ?? "")
  const [hasReceipt, setHasReceipt] = React.useState<"yes" | "no" | "">(expense ? (expense.hasReceipt ? "yes" : "no") : ((saved?.hasReceipt as "yes" | "no") ?? ""))
  const [reason, setReason] = React.useState(expense?.noReceiptReason ?? saved?.reason ?? "")
  const [vendorId, setVendorId] = React.useState(expense?.vendorId ?? "")
  // v1.9: kategori "Dana ke Muthowif" — muthowif penerima uang cash dari PIC
  const [muthowifId, setMuthowifId] = React.useState(expense?.muthowifPersonId ?? saved?.muthowifId ?? "")
  const [phase, setPhase] = React.useState<ReportPhase | "">(expense?.reportPhase ?? ((saved?.phase as ReportPhase) || ""))
  const [position, setPosition] = React.useState<string>(expense?.picPosition ?? saved?.position ?? "")
  const [photos, setPhotos] = React.useState<{ url: string; name: string; kb: number }[]>([])
  const [editReason, setEditReason] = React.useState("")
  // koreksi setelah diajukan / disetujui (bukan draft/revisi)
  const correction = Boolean(expense && POST_SUBMIT_EDITABLE.includes(expense.status))
  const [online, setOnline] = React.useState(true)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const camRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    const up = () => setOnline(navigator.onLine)
    up()
    window.addEventListener("online", up)
    window.addEventListener("offline", up)
    return () => {
      window.removeEventListener("online", up)
      window.removeEventListener("offline", up)
    }
  }, [])

  // posisi PIC di kloter ini (satu orang bisa memegang beberapa posisi)
  const myPositions = React.useMemo(() => (person && isPic ? [...new Set(db.picAssignments.filter((a) => a.kloterId === kloterId && a.personId === person.id).map((a) => a.position))] : []), [db, person, isPic, kloterId])
  const pos = (myPositions.length === 1 ? myPositions[0] : myPositions.includes(position as PicPosition) ? position : "") as PicPosition | ""

  // kota default = kota posisi / penugasan pada tanggal tsb (nilai turunan, bisa diganti user)
  const defaultCity = React.useMemo(() => {
    if (!person) return ""
    if (pos) return cityOfPosition(db, pos)?.id ?? ""
    const a = db.picAssignments.find((x) => x.kloterId === kloterId && x.personId === person.id && date >= x.startDate && date <= x.endDate) ?? db.picAssignments.find((x) => x.kloterId === kloterId && x.personId === person.id)
    return a?.cityId ?? person.defaultCityId ?? db.picAssignments.find((x) => x.kloterId === kloterId && date >= x.startDate && date <= x.endDate)?.cityId ?? db.cities[0].id
  }, [kloterId, date, person, db, pos])
  const city = cityId || defaultCity

  React.useEffect(() => {
    if (expense) return
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ kloterId, date, cityId, categoryId, amount, desc, hasReceipt, reason, phase, position, muthowifId }))
    } catch {}
  }, [expense, kloterId, date, cityId, categoryId, amount, desc, hasReceipt, reason, phase, position, muthowifId])

  if (!person) return null
  const k = db.kloters.find((x) => x.id === kloterId)
  const tol = db.settings.expenseDateToleranceDays
  const role = isPic ? "pic" : "muthowif"
  // v1.8: PIC hanya melihat kategori kelompok posisinya (Airport / Hotel / Snack / Catering)
  const myGroup = isPic ? positionGroup(pos || person.picPosition) : undefined
  const cats = expenseCategoriesFor(db, role, pos || person.picPosition, expense?.categoryId)
  const cat = cats.find((c) => c.id === categoryId)
  const needNote = Boolean(cat?.requiresNote)
  const isFunding = cat?.systemKey === "OPS_MUTHOWIF"
  // muthowif di kloter ini yang dana operasionalnya belum ditutup
  const muthowifOptions = isFunding ? db.muthowifAssignments.filter((a) => a.kloterId === kloterId && (!sweepOf(db, a.personId, kloterId) || a.personId === expense?.muthowifPersonId)).map((a) => a.personId) : []
  const mSel = muthowifOptions.includes(muthowifId) ? muthowifId : muthowifOptions.length === 1 ? muthowifOptions[0] : ""
  const parsed = parseMoneyInput(amount)
  const errs = {
    date: k && (date < addDays(k.arrivalDate, -tol) || date > addDays(k.returnDate, tol)) ? `Harus antara ${addDays(k.arrivalDate, -tol)} dan ${addDays(k.returnDate, tol)} (BR-46)` : date > db.today ? "Tidak boleh tanggal masa depan" : "",
    reason: hasReceipt === "no" && reason.trim().length > 0 && reason.trim().length < 10 ? `Minimal 10 karakter (${reason.trim().length}/10)` : "",
    desc: needNote && desc.trim().length > 0 && desc.trim().length < 10 ? `Kategori “${cat?.name}” wajib keterangan minimal 10 karakter (${desc.trim().length}/10)` : "",
  }
  const needPos = myPositions.length > 1
  const valid = kloterId && city && categoryId && cats.some((c) => c.id === categoryId) && parsed && desc.trim() && (!needNote || desc.trim().length >= 10) && hasReceipt && (!isPic || phase) && (!needPos || pos) && (hasReceipt === "yes" || reason.trim().length >= 10) && !errs.date && (!correction || editReason.trim().length >= 5) && (!isFunding || mSel)
  const win = correction && expense ? expenseEditWindow(db, expense.kloterId) : null
  const ops = !isPic && kloterId ? muthowifOps(db, person.id, kloterId) : null
  const photoCount = expense ? Math.max(expense.photoCount, photos.length) : photos.length

  function addFiles(files: FileList | null) {
    if (!files) return
    const list = [...files].slice(0, 5 - photos.length).map((f) => ({ url: URL.createObjectURL(f), name: f.name, kb: Math.min(300, Math.round(f.size / 1024)) }))
    setPhotos((p) => [...p, ...list])
    if (list.length) setHasReceipt("yes")
  }

  function save() {
    const fields = { cityId: city, reportPhase: isPic ? (phase as ReportPhase) : undefined, picPosition: pos || undefined, categoryId, muthowifPersonId: isFunding ? mSel : undefined, expenseDate: date, amountSar: parsed!, description: desc.trim(), hasReceipt: hasReceipt === "yes", noReceiptReason: hasReceipt === "no" ? reason.trim() : undefined, photoCount: hasReceipt === "yes" ? Math.max(1, photoCount) : 0, vendorId: vendorId || undefined }
    if (correction) {
      if (actions.editExpense(expense!.id, fields, editReason).ok) onDone?.()
      return
    }
    const r = actions.saveExpense({ id: expense?.id, personId: person!.id, kloterId, ...fields })
    if (r.ok) {
      try {
        localStorage.removeItem(DRAFT_KEY)
      } catch {}
      router.push("/lapangan/pengeluaran")
    }
  }

  return (
    <div className="grid gap-4">
      {!online && (
        <p className="flex items-center gap-2 rounded-xl bg-warning/15 px-3 py-2 text-sm"><CloudOff className="size-4" /> Sedang offline. Isian tersimpan di HP dan dikirim ulang otomatis saat sinyal kembali.</p>
      )}
      {correction && (
        <div className="rounded-xl border border-info/40 bg-info/10 px-3 py-2 text-sm">
          <p className="font-semibold">Koreksi pengeluaran yang sudah {expense!.status === "approved" ? "disetujui" : "diajukan"}</p>
          <p className="text-muted-foreground">Setelah disimpan, baris ini kembali berstatus <b>Diajukan</b> dan perlu {isPic ? "disetujui ulang Finance" : "direview ulang PIC lalu Finance"}. {win?.lockDate ? `Bisa dikoreksi sampai ${fmtDate(win.lockDate)} (H+3 kepulangan).` : "Bisa dikoreksi sampai H+3 setelah jamaah pulang."}</p>
        </div>
      )}
      {expense?.status === "revision" && expense.decisionNote && (
        <p className="rounded-xl border border-warning/50 bg-warning/10 px-3 py-2 text-sm"><b>Catatan {expense.returnedBy === "pic" ? "PIC" : "Finance"}:</b> {expense.decisionNote}</p>
      )}
      <Card className="grid gap-4">
        <Field label="Jumlah" required>
          <MoneyInput currency="SAR" value={amount} onChange={setAmount} large autoFocus={!expense} />
        </Field>
        <Field label="Kloter" required hint="Hanya kloter tempat Anda ditugaskan">
          <SimpleSelect value={kloterId} disabled={correction} onChange={(v) => { setKloterId(v); setCityId(""); setPosition("") }} options={(correction ? kloters.filter((x) => x.id === kloterId) : usable).map((x) => ({ value: x.id, label: `${x.code} · ${x.label ?? ""}` }))} className="h-11" />
        </Field>
        {ops && (
          <p className="-mt-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            Dompet operasional kloter ini: diterima <b className="num text-foreground">{formatMoney(ops.received, "SAR", { hideCode: true })}</b> · sisa <b className="num text-foreground">{formatMoney(ops.balance, "SAR", { hideCode: true })}</b>. Sisa saat laporan selesai menjadi honor Anda.
          </p>
        )}
        {isPic && (
          <Field label="Pelaporan" required hint="Pengeluaran PIC dikelompokkan & diajukan terpisah per kedatangan / kepulangan">
            <ToggleGroup type="single" variant="outline" value={phase} onValueChange={(v) => v && setPhase(v as ReportPhase)} className="grid w-full grid-cols-2">
              {PHASES.map((ph) => <ToggleGroupItem key={ph} value={ph} className="h-11">{PHASE_LABEL[ph]}</ToggleGroupItem>)}
            </ToggleGroup>
          </Field>
        )}
        {myPositions.length > 1 && (
          <Field label="Sebagai" required hint="Anda memegang beberapa posisi di kloter ini">
            <div className="grid grid-cols-2 gap-2">
              {myPositions.map((p) => (
                <button key={p} type="button" onClick={() => { setPosition(p); setCityId("") }} aria-pressed={pos === p} className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm ${pos === p ? "border-primary bg-primary/5 font-medium ring-2 ring-primary/30" : ""}`}>
                  {picAccountName(person.fullName, p)}
                  <span className="block text-[11px] font-normal text-muted-foreground">{positionFullLabel(db, p)}</span>
                </button>
              ))}
            </div>
          </Field>
        )}
        {myPositions.length === 1 && <p className="-mt-2 text-xs text-muted-foreground">Sebagai <b className="text-foreground">{picAccountName(person.fullName, myPositions[0])}</b> · {positionFullLabel(db, myPositions[0])}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal" required error={errs.date}><Input type="date" value={date} max={db.today} onChange={(e) => setDate(e.target.value)} className="h-11" /></Field>
          <Field label="Kota" required><SimpleSelect value={city} onChange={setCityId} options={db.cities.filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name }))} className="h-11" /></Field>
        </div>
        <Field label={myGroup ? `Kategori ${PIC_GROUP_LABEL[myGroup]}` : "Kategori"} required hint={myGroup ? `Hanya kategori untuk PIC ${PIC_GROUP_LABEL[myGroup]}` : isPic ? "Akun PIC ini belum punya posisi — hubungi Finance" : undefined}>
          <div className="grid grid-cols-2 gap-2">
            {cats.map((c) => (
              <button key={c.id} type="button" onClick={() => setCategoryId(c.id)} aria-pressed={categoryId === c.id} className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm ${categoryId === c.id ? "border-primary bg-primary/5 font-medium ring-2 ring-primary/30" : ""}`}>
                {c.systemKey === "OPS_MUTHOWIF" ? "Dana ke Muthowif" : c.name}
              </button>
            ))}
          </div>
        </Field>
        {isFunding && (
          <>
            <Field label="Muthowif penerima" required hint={muthowifOptions.length ? "Muthowif di kloter ini" : "Belum ada muthowif (dengan dana operasional terbuka) di kloter ini"}>
              <SimpleSelect value={mSel} onChange={setMuthowifId} placeholder="Pilih muthowif" options={muthowifOptions.map((id) => ({ value: id, label: personName(db, id) }))} className="h-11" />
            </Field>
            <p className="-mt-2 rounded-lg bg-info/10 px-3 py-2 text-xs">Catat uang cash yang Anda berikan ke muthowif. Angka ini menjadi <b>biaya kloter</b>. Muthowif juga menginput sendiri dana yang ia terima — kalau jumlahnya beda, Finance akan melihat tanda selisih.</p>
          </>
        )}
        <Field label="Keterangan" required error={errs.desc} hint={needNote ? "Wajib dijelaskan, minimal 10 karakter" : undefined}><Textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={needNote ? "Jelaskan pengeluaran lain-lain ini" : "mis. Porter 45 jamaah"} /></Field>
        {isPic && (
          <Field label="Vendor (opsional)"><SimpleSelect value={vendorId} onChange={setVendorId} placeholder="Tanpa vendor" options={db.vendors.filter((v) => v.isActive).map((v) => ({ value: v.id, label: v.name }))} className="h-11" /></Field>
        )}
      </Card>

      <Card className="grid gap-4">
        <Field label="Ada nota?" required hint="Foto opsional, tapi pilihan ini wajib (BR-47)">
          <ToggleGroup type="single" variant="outline" value={hasReceipt} onValueChange={(v) => v && setHasReceipt(v as "yes" | "no")} className="grid w-full grid-cols-2">
            <ToggleGroupItem value="yes" className="h-11">Ada nota</ToggleGroupItem>
            <ToggleGroupItem value="no" className="h-11">Tanpa nota</ToggleGroupItem>
          </ToggleGroup>
        </Field>
        {hasReceipt === "no" && (
          <Field label="Alasan tanpa nota" required error={errs.reason} hint="Minimal 10 karakter"><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="mis. Tips porter dibayar tunai, tidak ada kuitansi" /></Field>
        )}
        {hasReceipt === "yes" && (
          <div className="grid gap-2">
            <p className="text-sm font-medium">Foto nota <span className="font-normal text-muted-foreground">({photoCount}/5)</span></p>
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p, i) => (
                <div key={p.url} className="relative aspect-[3/4] overflow-hidden rounded-xl border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`Foto nota ${i + 1}`} className="size-full object-cover" />
                  <button type="button" onClick={() => setPhotos((x) => x.filter((y) => y.url !== p.url))} className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-black/60 text-white" aria-label={`Hapus foto ${i + 1}`}><X className="size-4" /></button>
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">≈{p.kb} KB</span>
                </div>
              ))}
              {expense && photos.length === 0 && Array.from({ length: expense.photoCount }, (_, i) => (
                <div key={i} className="grid aspect-[3/4] place-items-center rounded-xl border bg-muted text-xs text-muted-foreground">Foto {i + 1}</div>
              ))}
            </div>
            {photoCount < 5 && (
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" className="h-12" onClick={() => camRef.current?.click()}><Camera /> Kamera</Button>
                <Button type="button" variant="outline" className="h-12" onClick={() => fileRef.current?.click()}><ImagePlus /> Galeri</Button>
              </div>
            )}
            <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => addFiles(e.target.files)} />
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
            <p className="text-xs text-muted-foreground">Foto dikompres di HP ke maks. 1600px / ±300 KB sebelum diunggah (F-40).</p>
          </div>
        )}
      </Card>

      {correction && (
        <Card className="grid gap-2">
          <Field label="Alasan koreksi" required hint="Minimal 5 karakter, mis. salah ketik nominal / salah kategori" error={editReason.trim().length > 0 && editReason.trim().length < 5 ? `Minimal 5 karakter (${editReason.trim().length}/5)` : undefined}>
            <Textarea rows={2} value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="mis. Nominal salah ketik, seharusnya 1.250" />
          </Field>
        </Card>
      )}

      <div className="sticky bottom-20 z-10 grid gap-2 rounded-2xl border bg-background/95 p-3 shadow-lg backdrop-blur">
        <Button className="h-12 text-base" disabled={!valid} onClick={save}>{correction ? "Simpan koreksi & ajukan ulang" : expense ? "Simpan perubahan" : "Simpan pengeluaran"}</Button>
        {correction && onDone && <Button variant="ghost" className="h-11" onClick={onDone}>Batal koreksi</Button>}
        {expense && ["draft", "revision"].includes(expense.status) && (
          <ConfirmDialog
            title="Batalkan pengeluaran ini?"
            description="Saldo dompet kembali. Pengeluaran tidak dihapus, hanya berstatus dibatalkan."
            reason={expense.status === "revision"}
            destructive
            confirmLabel="Batalkan pengeluaran"
            onConfirm={(r) => {
              const res = actions.cancelExpense(expense.id, r || undefined)
              if (res.ok) router.push("/lapangan/pengeluaran")
              return res
            }}
            trigger={<Button variant="ghost" className="h-11 text-destructive"><Trash2 /> Batalkan pengeluaran</Button>}
          />
        )}
        {!expense && <p className="text-center text-xs text-muted-foreground">Tersimpan sebagai draft & langsung mengurangi saldo dompet (BR-32).</p>}
      </div>
    </div>
  )
}
