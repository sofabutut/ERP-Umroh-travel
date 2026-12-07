"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import Decimal from "decimal.js"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field, SimpleSelect } from "@/components/shared/form-bits"
import { Section } from "@/components/shared/page-header"
import { Money } from "@/components/shared/money"
import { useStore } from "@/lib/store"
import { D, parseMoneyInput, formatMoney, formatNumber } from "@/lib/money"
import { DEFAULT_SAR_PER_USD, itemLineUsd } from "@/lib/sales"
import { AIRPORTS, OTHER_AIRPORT } from "@/lib/airports"
import type { Kloter, SalesCurrency } from "@/lib/types"

interface ItemRow {
  key: string
  packageId: string | null
  description: string
  currency: SalesCurrency
  qty: string
  price: string
  revenueAccountCode: string
}

const toInput = (v: string) => v.replace(".", ",")

/** F-20 + F-15: harga otomatis dari daftar harga yang berlaku pada tanggal tiba (BR-10, BR-11).
 *  v1.8: jam landing / takeoff pulang (waktu Saudi) dan item penjualan per baris USD atau SAR.
 *  Tagihan ke travel tetap satu dalam USD — item SAR dibagi kurs tetap (default 1 USD = 3,75 SAR). */
export function KloterForm({ kloter }: { kloter?: Kloter }) {
  const { db, actions } = useStore()
  const router = useRouter()
  const [travelId, setTravelId] = React.useState(kloter?.travelId ?? "")
  const [label, setLabel] = React.useState(kloter?.label ?? "")
  const [arrival, setArrival] = React.useState(kloter?.arrivalDate ?? "")
  const [arrivalTime, setArrivalTime] = React.useState(kloter?.arrivalTime ?? "")
  const [ret, setRet] = React.useState(kloter?.returnDate ?? "")
  const [returnTime, setReturnTime] = React.useState(kloter?.returnTime ?? "")
  // v1.9: bandara + penerbangan kedatangan & kepulangan
  const [arrAirport, setArrAirport] = React.useState(kloter?.arrivalAirport ?? "")
  const [arrFlight, setArrFlight] = React.useState(kloter?.arrivalFlightNo ?? "")
  const [arrAirline, setArrAirline] = React.useState(kloter?.arrivalAirline ?? "")
  const [retAirport, setRetAirport] = React.useState(kloter?.returnAirport ?? "")
  const [retFlight, setRetFlight] = React.useState(kloter?.returnFlightNo ?? "")
  const [retAirline, setRetAirline] = React.useState(kloter?.returnAirline ?? "")
  const [pax, setPax] = React.useState(String(kloter?.pax ?? ""))
  const [notes, setNotes] = React.useState(kloter?.notes ?? "")
  const [sarRate, setSarRate] = React.useState(toInput(kloter?.sarPerUsd ?? db.settings.sarPerUsd ?? DEFAULT_SAR_PER_USD))
  const [items, setItems] = React.useState<ItemRow[]>(() =>
    kloter
      ? db.kloterItems
          .filter((i) => i.kloterId === kloter.id)
          .map((i) => ({ key: i.id, packageId: i.packageId, description: i.description, currency: i.currency ?? "USD", qty: toInput(i.qty), price: toInput(i.unitPrice ?? i.unitPriceUsd), revenueAccountCode: i.revenueAccountCode }))
      : [],
  )
  const [errors, setErrors] = React.useState<Record<string, string>>({})

  const pkgOf = (id: string | null) => db.packages.find((p) => p.id === id)
  const followsPax = (row: ItemRow) => Boolean(row.packageId) && (pkgOf(row.packageId)?.qtyBasis ?? "pax") === "pax"

  function priceFor(packageId: string) {
    const date = arrival || db.today
    const valid = db.packagePrices.filter((p) => p.packageId === packageId && p.validFrom <= date && (!p.validTo || p.validTo >= date))
    return valid.find((p) => p.travelId === travelId) ?? valid.find((p) => p.travelId === null)
  }

  function addPackage(packageId: string) {
    const pkg = pkgOf(packageId)!
    const pr = priceFor(packageId)
    const currency: SalesCurrency = pr?.currency ?? pkg.defaultCurrency ?? "USD"
    const manual = (pkg.qtyBasis ?? "pax") === "manual"
    setItems((xs) => [...xs, { key: crypto.randomUUID(), packageId, description: pkg.name, currency, qty: manual ? "" : pax || "1", price: pr ? toInput(pr.pricePerPaxUsd) : "", revenueAccountCode: pkg.revenueAccountCode }])
  }

  function changePax(v: string) {
    setPax(v)
    // qty item yang dasar hitungnya per pax mengikuti pax; nasi box / al-baik diisi manual
    setItems((xs) => xs.map((x) => (followsPax(x) ? { ...x, qty: v || x.qty } : x)))
  }

  const update = (key: string, patch: Partial<ItemRow>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)))

  const rate = parseMoneyInput(sarRate)
  const lineOrig = (i: ItemRow) => D(parseMoneyInput(i.qty) ?? 0).times(D(parseMoneyInput(i.price) ?? 0)).toDecimalPlaces(2)
  const lineUsd = (i: ItemRow) => itemLineUsd({ qty: parseMoneyInput(i.qty) ?? "0", unitPrice: parseMoneyInput(i.price) ?? "0", unitPriceUsd: "0", currency: i.currency, fxRate: i.currency === "SAR" ? rate ?? "0" : "1" })
  const totalUsdItems = items.filter((i) => i.currency === "USD").reduce((a, i) => a.plus(lineOrig(i)), new Decimal(0))
  const totalSarItems = items.filter((i) => i.currency === "SAR").reduce((a, i) => a.plus(lineOrig(i)), new Decimal(0))
  const totalSarInUsd = items.filter((i) => i.currency === "SAR").reduce((a, i) => a.plus(lineUsd(i)), new Decimal(0))
  const total = totalUsdItems.plus(totalSarInUsd)
  const hasSar = items.some((i) => i.currency === "SAR")
  const locked = kloter && ["returned", "settled", "closed", "cancelled"].includes(kloter.status)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const err: Record<string, string> = {}
    if (!travelId) err.travel = "Pilih travel"
    if (!arrival) err.arrival = "Isi tanggal tiba"
    if (!ret) err.ret = "Isi tanggal pulang"
    if (arrival && ret && ret < arrival) err.ret = "Tanggal pulang harus ≥ tanggal tiba"
    if (arrival && ret && ret === arrival && arrivalTime && returnTime && returnTime <= arrivalTime) err.returnTime = "Jam takeoff harus setelah jam landing"
    if (!(Number(pax) > 0)) err.pax = "Pax harus > 0"
    if (hasSar && !(rate && D(rate).greaterThan(0))) err.rate = "Isi kurs SAR (mis. 3,75)"
    items.forEach((i) => {
      if (parseMoneyInput(i.price) === null) err["p" + i.key] = "Harga tidak valid"
      if (!(Number(parseMoneyInput(i.qty) ?? 0) > 0)) err["q" + i.key] = "Qty harus > 0"
    })
    setErrors(err)
    if (Object.keys(err).length) return
    const r = actions.saveKloter({
      id: kloter?.id,
      label,
      travelId,
      arrivalDate: arrival,
      arrivalTime,
      returnDate: ret,
      returnTime,
      arrivalAirport: arrAirport,
      arrivalFlightNo: arrFlight,
      arrivalAirline: arrAirline,
      returnAirport: retAirport,
      returnFlightNo: retFlight,
      returnAirline: retAirline,
      sarPerUsd: rate ?? undefined,
      pax: Number(pax),
      notes,
      items: items.map((i) => ({ packageId: i.packageId, description: i.description, currency: i.currency, qty: parseMoneyInput(i.qty) ?? "0", unitPrice: parseMoneyInput(i.price) ?? "0", revenueAccountCode: i.revenueAccountCode })),
    })
    if (r.ok) router.push(`/kantor/kloter/${r.id ?? kloter?.id}`)
  }

  const travel = db.travels.find((t) => t.id === travelId)
  const missing = [
    !arrivalTime && "jam landing",
    !arrAirport && "bandara landing",
    !arrFlight && "no. penerbangan datang",
    !returnTime && "jam takeoff",
    !retAirport && "bandara pulang",
    !retFlight && "no. penerbangan pulang",
  ].filter(Boolean) as string[]
  return (
    <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[1fr_380px]" noValidate>
      <div className="grid gap-4">
        <Section title="Data kloter">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Travel" htmlFor="travel" required error={errors.travel} hint={travel?.hasSpecialContract ? "Travel ini punya kontrak harga khusus (BR-11)" : undefined}>
              <SimpleSelect id="travel" value={travelId} onChange={setTravelId} options={db.travels.filter((t) => t.isActive).map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` }))} disabled={!!locked} />
            </Field>
            <Field label="Label" htmlFor="label" hint="Nama bebas, mis. “Al-Hijrah 12 Des”">
              <Input id="label" value={label} onChange={(e) => setLabel(e.target.value)} />
            </Field>
            <FlightBlock
              title="Kedatangan (landing di Saudi)"
              prefix="arr"
              dateLabel="Tanggal tiba di Saudi"
              timeLabel="Jam landing"
              date={arrival}
              onDate={setArrival}
              dateError={errors.arrival}
              time={arrivalTime}
              onTime={setArrivalTime}
              timeError={errors.arrivalTime}
              airport={arrAirport}
              onAirport={setArrAirport}
              flightNo={arrFlight}
              onFlightNo={setArrFlight}
              airline={arrAirline}
              onAirline={setArrAirline}
              dateDisabled={!!locked}
            />
            <FlightBlock
              title="Kepulangan (takeoff dari Saudi)"
              prefix="ret"
              dateLabel="Tanggal pulang"
              timeLabel="Jam takeoff"
              date={ret}
              minDate={arrival}
              onDate={setRet}
              dateError={errors.ret}
              time={returnTime}
              onTime={setReturnTime}
              timeError={errors.returnTime}
              airport={retAirport}
              onAirport={setRetAirport}
              flightNo={retFlight}
              onFlightNo={setRetFlight}
              airline={retAirline}
              onAirline={setRetAirline}
              dateDisabled={!!locked}
            />
            <p id="time-hint" className="-mt-2 text-xs text-muted-foreground sm:col-span-2">
              Jam = waktu Saudi. Bandara, jam, no. penerbangan & maskapai boleh dikosongkan dulu, tapi wajib dilengkapi — data ini otomatis mengisi penugasan muthowif.
              {missing.length > 0 && <span className="text-warning-foreground dark:text-warning"> Belum diisi: {missing.join(", ")}.</span>}
            </p>
            <Field label="Jumlah jamaah (pax)" htmlFor="pax" required error={errors.pax}>
              <Input id="pax" inputMode="numeric" value={pax} onChange={(e) => changePax(e.target.value.replace(/\D/g, ""))} disabled={!!locked} />
            </Field>
            <Field label="Catatan" htmlFor="notes" className="sm:col-span-2">
              <Textarea id="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
        </Section>

        <Section
          title="Item penjualan"
          description="Tiap baris bisa USD atau SAR. Harga diambil otomatis dari master (bisa diubah). Item SAR dikonversi ke USD dengan kurs di bawah, jadi tagihan ke travel tetap satu dalam USD."
          actions={
            !locked && (
              <div className="flex flex-wrap gap-1.5">
                {db.packages.filter((p) => p.isActive).map((p) => (
                  <Button key={p.id} type="button" size="sm" variant="outline" onClick={() => addPackage(p.id)} disabled={!travelId}>
                    <Plus /> {p.name}
                  </Button>
                ))}
                <Button type="button" size="sm" variant="ghost" onClick={() => setItems((xs) => [...xs, { key: crypto.randomUUID(), packageId: null, description: "Penyesuaian", currency: "USD", qty: "1", price: "", revenueAccountCode: "4-9000" }])}>
                  <Plus /> Penyesuaian
                </Button>
              </div>
            )
          }
        >
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">{travelId ? "Tambahkan minimal satu item penjualan." : "Pilih travel dulu, lalu tambahkan item penjualan."}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Item</th>
                    <th className="w-24 px-2 py-2 text-left font-medium">Mata uang</th>
                    <th className="w-24 px-2 py-2 text-right font-medium">Qty</th>
                    <th className="w-36 px-2 py-2 text-right font-medium">Harga/unit</th>
                    <th className="px-2 py-2 text-right font-medium">Jumlah</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.key} className="border-t align-top">
                      <td className="px-4 py-2">
                        <Input value={i.description} onChange={(e) => update(i.key, { description: e.target.value })} aria-label="Deskripsi item" disabled={!!locked} />
                        <p className="mt-1 text-[11px] text-muted-foreground">Akun pendapatan {i.revenueAccountCode}{i.packageId && !followsPax(i) ? " · qty manual (per box/unit)" : i.packageId ? " · qty mengikuti pax" : ""}</p>
                      </td>
                      <td className="px-2 py-2">
                        <SimpleSelect value={i.currency} onChange={(v) => update(i.key, { currency: v as SalesCurrency })} options={[{ value: "USD", label: "USD" }, { value: "SAR", label: "SAR" }]} disabled={!!locked} />
                      </td>
                      <td className="px-2 py-2">
                        <Input className="num text-right" value={i.qty} onChange={(e) => update(i.key, { qty: e.target.value })} aria-label="Qty" aria-invalid={!!errors["q" + i.key]} placeholder={followsPax(i) ? undefined : "jumlah box"} disabled={!!locked} />
                      </td>
                      <td className="px-2 py-2">
                        <Input className="num text-right" value={i.price} onChange={(e) => update(i.key, { price: e.target.value })} aria-label={`Harga per unit ${i.currency}`} aria-invalid={!!errors["p" + i.key]} disabled={!!locked} />
                      </td>
                      <td className="px-2 py-2 pt-3 text-right">
                        <Money value={lineOrig(i)} currency={i.currency} />
                        {i.currency === "SAR" && <p className="num text-[11px] text-muted-foreground">≈ {formatMoney(lineUsd(i), "USD")}</p>}
                      </td>
                      <td className="py-2 pr-2">
                        {!locked && (
                          <Button type="button" variant="ghost" size="icon-sm" onClick={() => setItems((xs) => xs.filter((x) => x.key !== i.key))} aria-label="Hapus item">
                            <Trash2 />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3 border-t px-4 py-3">
            <Field label="Kurs item SAR" htmlFor="sar-rate" error={errors.rate} hint="1 USD = … SAR. Dipakai untuk semua baris SAR di kloter ini." className="w-56">
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-muted-foreground">1 USD =</span>
                <Input id="sar-rate" inputMode="decimal" className="num pr-12 pl-16 text-right" value={sarRate} onChange={(e) => setSarRate(e.target.value)} disabled={!!locked} />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs text-muted-foreground">SAR</span>
              </div>
            </Field>
          </div>
        </Section>
      </div>

      <aside className="grid h-fit gap-4 lg:sticky lg:top-20">
        <Section title="Ringkasan">
          <dl className="grid gap-3 p-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Item USD</dt><dd><Money value={totalUsdItems} currency="USD" /></dd></div>
            {hasSar && (
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Item SAR</dt>
                <dd className="text-right"><Money value={totalSarItems} currency="SAR" /><p className="num text-xs text-muted-foreground">÷ {rate ? formatNumber(rate) : "—"} = {formatMoney(totalSarInUsd, "USD")}</p></dd>
              </div>
            )}
            <div className="flex justify-between border-t pt-2"><dt className="font-medium">Total tagihan (USD)</dt><dd className="font-semibold"><Money value={total} currency="USD" /></dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Per pax</dt><dd>{Number(pax) > 0 ? formatMoney(total.div(Number(pax)), "USD") : "—"}</dd></div>
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Pendapatan diakui saat kloter berstatus <b>pulang</b> (BR-15). Sebelumnya, pembayaran travel dicatat sebagai kewajiban.</p>
          </dl>
          <div className="flex gap-2 border-t p-4">
            <Button type="button" variant="outline" onClick={() => router.back()}>Batal</Button>
            <Button type="submit" className="flex-1">{kloter ? "Simpan perubahan" : "Buat kloter (draft)"}</Button>
          </div>
        </Section>
      </aside>
    </form>
  )
}

/** v1.9: satu blok penerbangan (kedatangan / kepulangan): tanggal, jam, bandara (daftar + Lainnya), no. penerbangan, maskapai. */
function FlightBlock(p: {
  title: string
  prefix: string
  dateLabel: string
  timeLabel: string
  date: string
  minDate?: string
  onDate: (v: string) => void
  dateError?: string
  dateDisabled?: boolean
  time: string
  onTime: (v: string) => void
  timeError?: string
  airport: string
  onAirport: (v: string) => void
  flightNo: string
  onFlightNo: (v: string) => void
  airline: string
  onAirline: (v: string) => void
}) {
  const listed = (AIRPORTS as readonly string[]).includes(p.airport)
  const [other, setOther] = React.useState(Boolean(p.airport) && !listed)
  const selectValue = other ? OTHER_AIRPORT : listed ? p.airport : ""
  return (
    <fieldset className="grid gap-3 rounded-lg border p-3 sm:col-span-2 sm:grid-cols-2">
      <legend className="px-1 text-sm font-medium">{p.title}</legend>
      <div className="grid grid-cols-[1fr_8rem] gap-2 sm:col-span-2">
        <Field label={p.dateLabel} htmlFor={`${p.prefix}-date`} required error={p.dateError}>
          <Input id={`${p.prefix}-date`} type="date" value={p.date} min={p.minDate} onChange={(e) => p.onDate(e.target.value)} disabled={p.dateDisabled} />
        </Field>
        <Field label={p.timeLabel} htmlFor={`${p.prefix}-time`} error={p.timeError}>
          <Input id={`${p.prefix}-time`} type="time" value={p.time} onChange={(e) => p.onTime(e.target.value)} aria-describedby="time-hint" />
        </Field>
      </div>
      <Field label="Bandara" htmlFor={`${p.prefix}-airport`} className="sm:col-span-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <SimpleSelect
            id={`${p.prefix}-airport`}
            value={selectValue}
            placeholder="Pilih bandara"
            onChange={(v) => {
              if (v === OTHER_AIRPORT) {
                setOther(true)
                if (listed) p.onAirport("")
              } else {
                setOther(false)
                p.onAirport(v)
              }
            }}
            options={[...AIRPORTS.map((a) => ({ value: a, label: a })), { value: OTHER_AIRPORT, label: "Lainnya (ketik manual)" }]}
          />
          {other && <Input aria-label="Nama bandara lainnya" placeholder="mis. Taif – Regional Airport" value={p.airport} onChange={(e) => p.onAirport(e.target.value)} />}
        </div>
      </Field>
      <Field label="No. penerbangan" htmlFor={`${p.prefix}-flight`}>
        <Input id={`${p.prefix}-flight`} className="uppercase" placeholder="mis. SV 817" value={p.flightNo} onChange={(e) => p.onFlightNo(e.target.value)} />
      </Field>
      <Field label="Maskapai" htmlFor={`${p.prefix}-airline`}>
        <Input id={`${p.prefix}-airline`} placeholder="mis. Saudia" value={p.airline} onChange={(e) => p.onAirline(e.target.value)} />
      </Field>
    </fieldset>
  )
}
