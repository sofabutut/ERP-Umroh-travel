"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import type { ColumnDef } from "@tanstack/react-table"
import { Pencil, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { SubNav } from "@/components/office/sub-nav"
import { EmptyState, PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { Money } from "@/components/shared/money"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Field, MoneyInput, SimpleSelect } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { allWalletBalances, cityName, personName } from "@/lib/selectors"
import { PIC_GROUP_LABEL, PIC_GROUPS, PIC_POSITIONS, picAccountName, positionFullLabel } from "@/lib/positions"
import { D, formatNumber, formatRate, parseMoneyInput } from "@/lib/money"
import { fmtDate } from "@/lib/dates"
import type { Account, City, Currency, ExpenseCategory, Package, PackagePrice, Person, PicGroup, PicPosition, SalesCurrency, Travel, UsedBy, Vendor } from "@/lib/types"

const TABS = [
  { key: "travel", label: "Travel", code: "F-10" },
  { key: "orang", label: "Orang", code: "F-11" },
  { key: "vendor", label: "Vendor", code: "F-12" },
  { key: "kota", label: "Kota", code: "F-13" },
  { key: "kategori", label: "Kategori pengeluaran", code: "F-14" },
  { key: "paket", label: "Paket & harga", code: "F-15" },
  { key: "kurs", label: "Kurs", code: "F-17" },
  { key: "akun", label: "Akun (COA)", code: "F-50" },
]

export default function MasterPage() {
  const { tab } = useParams<{ tab: string }>()
  const t = TABS.find((x) => x.key === tab)
  const C = { travel: TravelTab, orang: PersonTab, vendor: VendorTab, kota: CityTab, kategori: CategoryTab, paket: PackageTab, kurs: FxTab, akun: AccountTab }[tab as string]
  return (
    <>
      <PageHeader title="Master data" description="Data acuan. Master tidak dihapus, hanya dinonaktifkan (Bab 11.1)." code={`F-M01 · ${t?.code ?? ""}`} />
      <SubNav items={TABS.map((x) => ({ href: `/kantor/master/${x.key}`, label: x.label }))} />
      {C ? <C /> : <EmptyState title="Tab tidak ditemukan" />}
    </>
  )
}

function useWrite() {
  const { user } = useStore()
  return can(user, "master.write")
}

function FormDialog({ title, trigger, onSave, children, disabled }: { title: string; trigger: React.ReactNode; onSave: () => boolean; children: React.ReactNode; disabled?: boolean }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">{children}</div>
        <DialogFooter>
          <Button disabled={disabled} onClick={() => { if (onSave()) setOpen(false) }}>Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const Active = ({ v }: { v: boolean }) => <StatusBadge status={v ? "active" : "inactive"} />

// ---------- Travel ----------
function TravelForm({ item }: { item?: Travel }) {
  const { actions } = useStore()
  const [f, setF] = React.useState<Travel>(item ?? { id: "", code: "", name: "", contactName: "", phone: "", email: "", address: "", creditLimitUsd: "0.00", hasSpecialContract: false, isActive: true })
  const [limit, setLimit] = React.useState(formatNumber(f.creditLimitUsd))
  const set = (p: Partial<Travel>) => setF((x) => ({ ...x, ...p }))
  return (
    <FormDialog title={item ? `Ubah ${item.name}` : "Travel baru"} trigger={item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah"><Pencil /></Button> : <Button><Plus /> Travel</Button>} disabled={!f.code || !f.name} onSave={() => actions.upsert("travels", { ...f, id: item?.id, code: f.code.toUpperCase(), creditLimitUsd: parseMoneyInput(limit) ?? "0.00" } as Travel).ok}>
      <Field label="Kode singkat" required><Input value={f.code} maxLength={5} onChange={(e) => set({ code: e.target.value })} /></Field>
      <Field label="Nama" required><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="PIC travel"><Input value={f.contactName} onChange={(e) => set({ contactName: e.target.value })} /></Field>
      <Field label="Telepon"><Input value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
      <Field label="Email"><Input type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
      <Field label="Batas kredit (USD)" hint="0 = tanpa peringatan"><MoneyInput currency="USD" value={limit} onChange={setLimit} /></Field>
      <Field label="Alamat" className="sm:col-span-2"><Input value={f.address} onChange={(e) => set({ address: e.target.value })} /></Field>
      <label className="flex items-center gap-2 text-sm"><Switch checked={f.hasSpecialContract} onCheckedChange={(v) => set({ hasSpecialContract: v })} /> Kontrak harga khusus</label>
      <label className="flex items-center gap-2 text-sm"><Switch checked={f.isActive} onCheckedChange={(v) => set({ isActive: v })} /> Aktif</label>
    </FormDialog>
  )
}
function TravelTab() {
  const { db } = useStore()
  const w = useWrite()
  const cols: ColumnDef<Travel>[] = [
    { header: "Kode", accessorKey: "code", cell: ({ row }) => <span className="font-mono text-xs">{row.original.code}</span>, meta: { exportValue: (t) => t.code } },
    { header: "Nama", accessorKey: "name", cell: ({ row }) => <div><p className="font-medium">{row.original.name}</p>{row.original.hasSpecialContract && <p className="text-xs text-muted-foreground">Kontrak harga khusus</p>}</div>, meta: { exportValue: (t) => t.name } },
    { header: "Kontak", accessorKey: "contactName", cell: ({ row }) => <div className="text-xs"><p>{row.original.contactName}</p><p className="text-muted-foreground">{row.original.phone} {row.original.email}</p></div> },
    { header: "Batas kredit", accessorKey: "creditLimitUsd", cell: ({ row }) => (D(row.original.creditLimitUsd).isZero() ? <span className="text-muted-foreground">—</span> : <Money value={row.original.creditLimitUsd} currency="USD" />), meta: { align: "right" } },
    { header: "Status", accessorKey: "isActive", cell: ({ row }) => <Active v={row.original.isActive} /> },
    { id: "a", header: "", cell: ({ row }) => w && <TravelForm item={row.original} /> },
  ]
  return <DataTable data={db.travels} columns={cols} exportName="travel" toolbar={w && <TravelForm />} />
}

// ---------- Orang ----------
function PersonForm({ item }: { item?: Person }) {
  const { db, actions } = useStore()
  const [f, setF] = React.useState<Person>(item ?? { id: "", fullName: "", personType: "pic", whatsapp: "", employmentStatus: "employee", isActive: true })
  const set = (p: Partial<Person>) => setF((x) => ({ ...x, ...p }))
  return (
    <FormDialog title={item ? `Ubah ${item.fullName}` : "Orang baru"} trigger={item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah"><Pencil /></Button> : <Button><Plus /> Orang</Button>} disabled={!f.fullName || (f.personType === "pic" && !f.picPosition)} onSave={() => actions.upsert("persons", { ...f, id: item?.id } as Person).ok}>
      <Field label="Nama lengkap" required className="sm:col-span-2"><Input value={f.fullName} onChange={(e) => set({ fullName: e.target.value })} /></Field>
      <Field label="Tipe" required hint={!item && (f.personType === "pic" || f.personType === "muthowif") ? "Dompet SAR dibuat otomatis (BR-30)" : undefined}>
        <SimpleSelect value={f.personType} onChange={(v) => set({ personType: v as Person["personType"], employmentStatus: v === "muthowif" ? "freelance" : "employee" })} disabled={!!item} options={[{ value: "pic", label: "PIC" }, { value: "muthowif", label: "Muthowif" }, { value: "staff_id", label: "Karyawan Indonesia" }, { value: "other", label: "Lainnya" }]} />
      </Field>
      <Field label="Status kerja"><SimpleSelect value={f.employmentStatus} onChange={(v) => set({ employmentStatus: v as Person["employmentStatus"] })} options={[{ value: "employee", label: "Karyawan" }, { value: "freelance", label: "Freelance" }]} /></Field>
      <Field label="WhatsApp" hint="Format 62812… / 9665…"><Input inputMode="tel" value={f.whatsapp} onChange={(e) => set({ whatsapp: e.target.value.replace(/[^\d]/g, "") })} /></Field>
      {f.personType === "pic" && (
        <Field label="Posisi akun" required className="sm:col-span-2" hint={f.picPosition && f.fullName ? `Nama akun: ${picAccountName(f.fullName, f.picPosition)} — satu akun = satu posisi, tidak dipilih lagi saat penugasan` : "Satu akun PIC = satu posisi tetap"}>
          <SimpleSelect value={f.picPosition ?? ""} onChange={(v) => set({ picPosition: v as PicPosition })} options={PIC_POSITIONS.map((p) => {
            const holders = db.persons.filter((x) => x.personType === "pic" && x.isActive && x.picPosition === p.key && x.id !== item?.id)
            return { value: p.key, label: `${positionFullLabel(db, p.key)}${holders.length ? ` — sudah: ${holders.map((x) => x.fullName).join(", ")}` : ""}` }
          })} />
        </Field>
      )}
    </FormDialog>
  )
}
function PersonTab() {
  const { db, actions } = useStore()
  const w = useWrite()
  const bal = new Map(allWalletBalances(db).map((x) => [x.person.id, x.balance]))
  const label: Record<Person["personType"], string> = { pic: "PIC", muthowif: "Muthowif", staff_id: "Karyawan Indonesia", other: "Lainnya" }
  const cols: ColumnDef<Person>[] = [
    { header: "Nama", accessorKey: "fullName", cell: ({ row }) => <span className="font-medium">{row.original.fullName}</span>, meta: { exportValue: (p) => p.fullName } },
    { header: "Tipe", accessorFn: (p) => label[p.personType], meta: { exportValue: (p) => label[p.personType] } },
    { header: "WhatsApp", accessorKey: "whatsapp", cell: ({ row }) => <span className="font-mono text-xs">{row.original.whatsapp}</span> },
    { header: "Akun / posisi", accessorFn: (p) => (p.personType === "pic" ? personName(db, p.id) : cityName(db, p.defaultCityId)), cell: ({ row }) => (row.original.personType === "pic" ? <span>{personName(db, row.original.id)}<span className="block text-xs text-muted-foreground">{positionFullLabel(db, row.original.picPosition)}</span></span> : <span className="text-muted-foreground">{row.original.defaultCityId ? cityName(db, row.original.defaultCityId) : "—"}</span>), meta: { exportValue: (p) => (p.personType === "pic" ? `${personName(db, p.id)} (${positionFullLabel(db, p.picPosition)})` : "") } },
    { header: "Saldo dompet", accessorFn: (p) => bal.get(p.id)?.toNumber() ?? 0, cell: ({ row }) => (bal.has(row.original.id) ? <Money value={bal.get(row.original.id)!} currency="SAR" signed /> : <span className="text-muted-foreground">—</span>), meta: { align: "right" } },
    { header: "Status", accessorKey: "isActive", cell: ({ row }) => <Active v={row.original.isActive} /> },
    {
      id: "a",
      header: "",
      cell: ({ row }) =>
        w && (
          <div className="flex justify-end gap-1">
            <PersonForm item={row.original} />
            <ConfirmDialog title={row.original.isActive ? `Nonaktifkan ${row.original.fullName}?` : `Aktifkan ${row.original.fullName}?`} description="Orang dengan saldo dompet ≠ 0 tidak bisa dinonaktifkan (BR-40). Data tidak dihapus." onConfirm={() => actions.togglePersonActive(row.original.id)} trigger={<Button size="xs" variant="outline">{row.original.isActive ? "Nonaktifkan" : "Aktifkan"}</Button>} />
          </div>
        ),
    },
  ]
  return <DataTable data={db.persons} columns={cols} exportName="orang" toolbar={w && <PersonForm />} />
}

// ---------- Vendor ----------
function VendorForm({ item }: { item?: Vendor }) {
  const { db, actions } = useStore()
  const [f, setF] = React.useState<Vendor>(item ?? { id: "", name: "", vendorType: "hotel", defaultCurrency: "SAR", isActive: true })
  const set = (p: Partial<Vendor>) => setF((x) => ({ ...x, ...p }))
  return (
    <FormDialog title={item ? `Ubah ${item.name}` : "Vendor baru"} trigger={item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah"><Pencil /></Button> : <Button><Plus /> Vendor</Button>} disabled={!f.name} onSave={() => actions.upsert("vendors", { ...f, id: item?.id } as Vendor).ok}>
      <Field label="Nama" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Jenis"><SimpleSelect value={f.vendorType} onChange={(v) => set({ vendorType: v as Vendor["vendorType"] })} options={["hotel", "bus", "catering", "visa", "train", "other"].map((v) => ({ value: v, label: { hotel: "Hotel", bus: "Bus", catering: "Catering", visa: "Visa", train: "Kereta", other: "Lainnya" }[v]! }))} /></Field>
      <Field label="Kota"><SimpleSelect value={f.cityId} onChange={(v) => set({ cityId: v })} options={db.cities.map((c) => ({ value: c.id, label: c.name }))} /></Field>
      <Field label="Kontak"><Input value={f.contactName ?? ""} onChange={(e) => set({ contactName: e.target.value })} /></Field>
      <Field label="Telepon"><Input value={f.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} /></Field>
      <Field label="Mata uang default"><SimpleSelect value={f.defaultCurrency} onChange={(v) => set({ defaultCurrency: v as Currency })} options={["SAR", "USD", "IDR"].map((c) => ({ value: c, label: c }))} /></Field>
      <label className="flex items-center gap-2 self-end text-sm"><Switch checked={f.isActive} onCheckedChange={(v) => set({ isActive: v })} /> Aktif</label>
    </FormDialog>
  )
}
function VendorTab() {
  const { db } = useStore()
  const w = useWrite()
  const cols: ColumnDef<Vendor>[] = [
    { header: "Nama", accessorKey: "name", cell: ({ row }) => <span className="font-medium">{row.original.name}</span>, meta: { exportValue: (v) => v.name } },
    { header: "Jenis", accessorKey: "vendorType" },
    { header: "Kota", accessorFn: (v) => cityName(db, v.cityId) },
    { header: "Kontak", accessorFn: (v) => `${v.contactName ?? ""} ${v.phone ?? ""}` },
    { header: "Mata uang", accessorKey: "defaultCurrency" },
    { header: "Status", accessorKey: "isActive", cell: ({ row }) => <Active v={row.original.isActive} /> },
    { id: "a", header: "", cell: ({ row }) => w && <VendorForm item={row.original} /> },
  ]
  return <DataTable data={db.vendors} columns={cols} exportName="vendor" toolbar={w && <VendorForm />} />
}

// ---------- Kota ----------
function CityForm({ item }: { item?: City }) {
  const { db, actions } = useStore()
  const [f, setF] = React.useState<City>(item ?? { id: "", code: "", name: "", sortOrder: db.cities.length + 1, isActive: true })
  return (
    <FormDialog title={item ? `Ubah ${item.name}` : "Kota baru"} trigger={item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah"><Pencil /></Button> : <Button><Plus /> Kota</Button>} disabled={!f.code || !f.name} onSave={() => actions.upsert("cities", { ...f, id: item?.id, code: f.code.toUpperCase() } as City).ok}>
      <Field label="Kode" required><Input value={f.code} maxLength={3} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="THF" /></Field>
      <Field label="Nama" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Thaif" /></Field>
      <label className="flex items-center gap-2 text-sm"><Switch checked={f.isActive} onCheckedChange={(v) => setF({ ...f, isActive: v })} /> Aktif</label>
    </FormDialog>
  )
}
function CityTab() {
  const { db } = useStore()
  const w = useWrite()
  const cols: ColumnDef<City>[] = [
    { header: "Kode", accessorKey: "code", cell: ({ row }) => <span className="font-mono text-xs">{row.original.code}</span> },
    { header: "Nama", accessorKey: "name" },
    { header: "Status", accessorKey: "isActive", cell: ({ row }) => <Active v={row.original.isActive} /> },
    { id: "a", header: "", cell: ({ row }) => w && <CityForm item={row.original} /> },
  ]
  return <DataTable data={db.cities} columns={cols} toolbar={w && <CityForm />} />
}

// ---------- Kategori ----------
function CategoryForm({ item }: { item?: ExpenseCategory }) {
  const { db, actions } = useStore()
  const [f, setF] = React.useState<ExpenseCategory>(item ?? { id: "", code: "", name: "", accountCode: "5-9000", allowedFor: ["pic"], isSystem: false, sortOrder: 50, isActive: true })
  const toggle = (u: UsedBy) => setF((x) => ({ ...x, allowedFor: x.allowedFor.includes(u) ? x.allowedFor.filter((y) => y !== u) : [...x.allowedFor, u] }))
  return (
    <FormDialog title={item ? `Ubah ${item.name}` : "Kategori baru"} trigger={item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah"><Pencil /></Button> : <Button><Plus /> Kategori</Button>} disabled={!f.name || !f.code} onSave={() => actions.upsert("categories", { ...f, id: item?.id } as ExpenseCategory).ok}>
      <Field label="Kode" required><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
      <Field label="Nama" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Akun HPP" required className="sm:col-span-2"><SimpleSelect value={f.accountCode} onChange={(v) => setF({ ...f, accountCode: v })} options={db.accounts.filter((a) => a.code.startsWith("5-") && !a.isHeader).map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))} /></Field>
      <fieldset className="grid gap-2 sm:col-span-2">
        <legend className="mb-1 text-sm font-medium">Boleh dipakai oleh</legend>
        <div className="flex gap-4">
          {(["pic", "muthowif", "office"] as UsedBy[]).map((u) => (
            <label key={u} className="flex items-center gap-2 text-sm"><Checkbox checked={f.allowedFor.includes(u)} onCheckedChange={() => toggle(u)} /> {{ pic: "PIC", muthowif: "Muthowif", office: "Kantor" }[u]}</label>
          ))}
        </div>
      </fieldset>
      {f.allowedFor.includes("pic") && (
        <Field label="Kelompok PIC" hint="PIC hanya melihat kategori kelompok posisinya" className="sm:col-span-2">
          <SimpleSelect value={f.picGroup ?? "__all"} onChange={(v) => setF({ ...f, picGroup: v === "__all" ? undefined : (v as PicGroup) })} options={[{ value: "__all", label: "Semua PIC" }, ...PIC_GROUPS.map((g) => ({ value: g, label: `PIC ${PIC_GROUP_LABEL[g]}` }))]} />
        </Field>
      )}
      <label className="flex items-center gap-2 text-sm"><Switch checked={Boolean(f.requiresNote)} onCheckedChange={(v) => setF({ ...f, requiresNote: v || undefined })} /> Keterangan wajib ≥ 10 karakter</label>
      <label className="flex items-center gap-2 text-sm"><Switch checked={f.isActive} onCheckedChange={(v) => setF({ ...f, isActive: v })} /> Aktif</label>
    </FormDialog>
  )
}
function CategoryTab() {
  const { db } = useStore()
  const w = useWrite()
  const cols: ColumnDef<ExpenseCategory>[] = [
    { header: "Kode", accessorKey: "code", cell: ({ row }) => <span className="font-mono text-xs">{row.original.code}</span> },
    { header: "Nama", accessorKey: "name", cell: ({ row }) => <span>{row.original.name} {row.original.isSystem && <StatusBadge status="draft" label="Sistem" />}</span> },
    { header: "Akun HPP", accessorFn: (c) => `${c.accountCode} ${db.accounts.find((a) => a.code === c.accountCode)?.name}` },
    { header: "Dipakai oleh", accessorFn: (c) => (c.isSystem ? "Jurnal sistem saja" : c.allowedFor.length === 0 ? "— (tidak dipakai)" : c.allowedFor.map((u) => (u === "pic" && c.picGroup ? `PIC ${PIC_GROUP_LABEL[c.picGroup]}` : { pic: "PIC", muthowif: "Muthowif", office: "Kantor" }[u])).join(", ")) },
    { header: "Status", accessorKey: "isActive", cell: ({ row }) => <Active v={row.original.isActive} /> },
    { id: "a", header: "", cell: ({ row }) => w && !row.original.isSystem && <CategoryForm item={row.original} /> },
  ]
  return <DataTable data={[...db.categories].sort((a, b) => a.sortOrder - b.sortOrder)} columns={cols} toolbar={w && <CategoryForm />} />
}

// ---------- Paket & harga ----------
function PriceForm({ item }: { item?: PackagePrice }) {
  const { db, actions } = useStore()
  const firstPkg = db.packages.find((p) => p.isActive) ?? db.packages[0]
  const [f, setF] = React.useState<PackagePrice>(item ?? { id: "", packageId: firstPkg?.id ?? "", travelId: null, pricePerPaxUsd: "", currency: firstPkg?.defaultCurrency ?? "USD", validFrom: db.today, validTo: null })
  const [price, setPrice] = React.useState(item ? formatNumber(item.pricePerPaxUsd) : "")
  const cur: SalesCurrency = f.currency ?? "USD"
  return (
    <FormDialog title={item ? "Ubah harga" : "Harga baru"} trigger={item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah"><Pencil /></Button> : <Button><Plus /> Harga</Button>} disabled={!parseMoneyInput(price)} onSave={() => actions.upsert("packagePrices", { ...f, id: item?.id, pricePerPaxUsd: parseMoneyInput(price)! } as PackagePrice).ok}>
      <Field label="Item" required><SimpleSelect value={f.packageId} onChange={(v) => setF({ ...f, packageId: v, currency: db.packages.find((p) => p.id === v)?.defaultCurrency ?? f.currency })} options={db.packages.filter((p) => p.isActive || p.id === f.packageId).map((p) => ({ value: p.id, label: p.name }))} /></Field>
      <Field label="Travel" hint="Kosong = harga umum (BR-11)"><SimpleSelect value={f.travelId ?? "__all"} onChange={(v) => setF({ ...f, travelId: v === "__all" ? null : v })} options={[{ value: "__all", label: "Harga umum" }, ...db.travels.filter((t) => t.hasSpecialContract).map((t) => ({ value: t.id, label: `${t.code} (kontrak khusus)` }))]} /></Field>
      <Field label="Mata uang" required><SimpleSelect value={cur} onChange={(v) => setF({ ...f, currency: v as SalesCurrency })} options={[{ value: "USD", label: "USD" }, { value: "SAR", label: "SAR" }]} /></Field>
      <Field label={`Harga per unit (${cur})`} required hint="Per pax, atau per box untuk nasi box / al-baik"><MoneyInput currency={cur} value={price} onChange={setPrice} /></Field>
      <Field label="Berlaku mulai" required><Input type="date" value={f.validFrom} onChange={(e) => setF({ ...f, validFrom: e.target.value })} /></Field>
      <Field label="Berlaku sampai" hint="Kosong = masih berlaku"><Input type="date" value={f.validTo ?? ""} onChange={(e) => setF({ ...f, validTo: e.target.value || null })} /></Field>
    </FormDialog>
  )
}
function PackageForm({ item }: { item?: Package }) {
  const { db, actions } = useStore()
  const [f, setF] = React.useState<Package>(item ?? { id: "", code: "", name: "", packageType: "item", defaultCurrency: "USD", qtyBasis: "pax", revenueAccountCode: "4-9000", isActive: true })
  return (
    <FormDialog title={item ? `Ubah ${item.name}` : "Item penjualan baru"} trigger={item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah"><Pencil /></Button> : <Button variant="outline"><Plus /> Item</Button>} disabled={!f.code || !f.name} onSave={() => actions.upsert("packages", { ...f, id: item?.id } as Package).ok}>
      <Field label="Kode" required><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
      <Field label="Nama" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Tipe"><SimpleSelect value={f.packageType} onChange={(v) => setF({ ...f, packageType: v as Package["packageType"] })} options={[{ value: "full", label: "Full Handling" }, { value: "item", label: "Satuan" }]} /></Field>
      <Field label="Akun pendapatan" hint="Per jenis paket (K11)"><SimpleSelect value={f.revenueAccountCode} onChange={(v) => setF({ ...f, revenueAccountCode: v })} options={db.accounts.filter((a) => a.code.startsWith("4-") && !a.isHeader && a.code !== "4-9900").map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))} /></Field>
      <Field label="Mata uang default"><SimpleSelect value={f.defaultCurrency ?? "USD"} onChange={(v) => setF({ ...f, defaultCurrency: v as SalesCurrency })} options={[{ value: "USD", label: "USD" }, { value: "SAR", label: "SAR" }]} /></Field>
      <Field label="Qty"><SimpleSelect value={f.qtyBasis ?? "pax"} onChange={(v) => setF({ ...f, qtyBasis: v as Package["qtyBasis"] })} options={[{ value: "pax", label: "Mengikuti jumlah pax" }, { value: "manual", label: "Diisi manual (per box/unit)" }]} /></Field>
      <Field label="Komponen / deskripsi" className="sm:col-span-2"><Input value={f.description ?? ""} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <label className="flex items-center gap-2 text-sm"><Switch checked={f.isActive} onCheckedChange={(v) => setF({ ...f, isActive: v })} /> Aktif</label>
    </FormDialog>
  )
}
function PackageTab() {
  const { db } = useStore()
  const w = useWrite()
  const cols: ColumnDef<PackagePrice>[] = [
    { header: "Item", accessorFn: (p) => db.packages.find((x) => x.id === p.packageId)?.name },
    { header: "Berlaku untuk", accessorFn: (p) => (p.travelId ? db.travels.find((t) => t.id === p.travelId)?.name : "Harga umum"), cell: ({ getValue }) => <span>{String(getValue())}</span> },
    { header: "Harga per unit", accessorKey: "pricePerPaxUsd", cell: ({ row }) => <Money value={row.original.pricePerPaxUsd} currency={row.original.currency ?? "USD"} />, meta: { align: "right" } },
    { header: "Berlaku", accessorKey: "validFrom", cell: ({ row }) => `${fmtDate(row.original.validFrom)} – ${row.original.validTo ? fmtDate(row.original.validTo) : "sekarang"}` },
    { id: "a", header: "", cell: ({ row }) => w && <PriceForm item={row.original} /> },
  ]
  return (
    <div className="grid gap-6">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {db.packages.filter((p) => p.isActive).map((p) => (
          <div key={p.id} className="flex items-start justify-between gap-2 rounded-xl border bg-card p-3">
            <div><p className="text-sm font-semibold">{p.name}</p><p className="text-xs text-muted-foreground">{p.defaultCurrency ?? "USD"} · {(p.qtyBasis ?? "pax") === "pax" ? "qty = pax" : "qty manual"} · {p.revenueAccountCode}</p></div>
            {w && <PackageForm item={p} />}
          </div>
        ))}
      </div>
      {db.packagePrices.length === 0 && <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Belum ada harga default. Tambahkan lewat tombol “Harga” — harga otomatis terisi saat item ditambahkan ke kloter (tetap bisa diubah per kloter).</p>}
      <DataTable data={db.packagePrices} columns={cols} toolbar={w && <><PriceForm /><PackageForm /></>} />
    </div>
  )
}

// ---------- Kurs ----------
function FxTab() {
  const { db, actions } = useStore()
  const w = useWrite()
  const [date, setDate] = React.useState(db.today)
  const [usd, setUsd] = React.useState("")
  const [sar, setSar] = React.useState("")
  const pu = parseMoneyInput(usd)
  const ps = parseMoneyInput(sar)
  const rows = [...db.exchangeRates].reverse()
  const cols: ColumnDef<(typeof rows)[0]>[] = [
    { header: "Tanggal", accessorKey: "rateDate", cell: ({ row }) => fmtDate(row.original.rateDate), meta: { exportValue: (r) => r.rateDate } },
    { header: "USD/IDR", accessorKey: "usdIdr", cell: ({ row }) => formatNumber(row.original.usdIdr), meta: { align: "right", exportValue: (r) => r.usdIdr } },
    { header: "SAR/IDR", accessorKey: "sarIdr", cell: ({ row }) => formatNumber(row.original.sarIdr), meta: { align: "right", exportValue: (r) => r.sarIdr } },
    { header: "SAR → USD (silang)", id: "x", cell: ({ row }) => formatRate(D(row.original.sarIdr).div(D(row.original.usdIdr))), meta: { align: "right" } },
    { header: "USD per SAR⁻¹", id: "y", cell: ({ row }) => formatNumber(D(row.original.usdIdr).div(D(row.original.sarIdr)), 4), meta: { align: "right" } },
    { header: "Sumber", accessorKey: "source" },
  ]
  const missing = !db.exchangeRates.some((r) => r.rateDate === db.today)
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <DataTable data={rows} columns={cols} exportName="kurs-bi" pageSize={12} dense />
      {w && (
        <div className="grid h-fit gap-3 rounded-xl border bg-card p-4">
          <p className="text-sm font-semibold">Input kurs tengah BI</p>
          {missing && <p className="rounded-md bg-warning/15 px-2 py-1.5 text-xs">Kurs hari ini belum diinput.</p>}
          <Field label="Tanggal"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="USD/IDR"><MoneyInput currency="IDR" value={usd} onChange={setUsd} placeholder="16.250,00" /></Field>
          <Field label="SAR/IDR"><MoneyInput currency="IDR" value={sar} onChange={setSar} placeholder="4.333,33" /></Field>
          {pu && ps && <p className="num text-xs text-muted-foreground">SAR→USD = {formatRate(D(ps).div(D(pu)))} (≈ {formatNumber(D(pu).div(D(ps)), 4)} SAR per USD)</p>}
          <Button disabled={!pu || !ps} onClick={() => { if (actions.saveRate({ rateDate: date, usdIdr: pu!, sarIdr: ps!, source: "manual" }).ok) { setUsd(""); setSar("") } }}>Simpan kurs</Button>
          <p className="text-[11px] text-muted-foreground">Fase 2: kurs diambil otomatis dari situs BI oleh n8n (WF-01).</p>
        </div>
      )}
    </div>
  )
}

// ---------- COA ----------
function AccountForm({ item }: { item?: Account }) {
  const { actions } = useStore()
  const [f, setF] = React.useState<Account>(item ?? { code: "", name: "", accountClass: "expense", normalBalance: "debit", isHeader: false, allowedCurrencies: ["IDR"], isMonetaryFx: false, isActive: true })
  const used = false
  return (
    <FormDialog title={item ? `Ubah ${item.code}` : "Akun baru"} trigger={item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah"><Pencil /></Button> : <Button><Plus /> Akun</Button>} disabled={!/^\d-\d{4}$/.test(f.code) || !f.name} onSave={() => actions.saveAccount({ ...f, parentCode: f.code[0] + "-0000" }, !item).ok}>
      <Field label="Kode" required hint="Format 6-1200"><Input value={f.code} disabled={!!item} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
      <Field label="Nama" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Kelas"><SimpleSelect value={f.accountClass} onChange={(v) => setF({ ...f, accountClass: v as Account["accountClass"] })} disabled={!!item || used} options={["asset", "liability", "equity", "revenue", "cogs", "expense", "other"].map((c) => ({ value: c, label: c }))} /></Field>
      <Field label="Saldo normal"><SimpleSelect value={f.normalBalance ?? "debit"} onChange={(v) => setF({ ...f, normalBalance: v as "debit" | "credit" })} options={[{ value: "debit", label: "Debit" }, { value: "credit", label: "Kredit" }]} /></Field>
      <label className="flex items-center gap-2 text-sm"><Switch checked={f.isActive} onCheckedChange={(v) => setF({ ...f, isActive: v })} /> Aktif (akun bertransaksi tidak bisa dihapus)</label>
    </FormDialog>
  )
}
function AccountTab() {
  const { db, journals } = useStore()
  const w = useWrite()
  const usedSet = new Set(journals.flatMap((e) => e.lines.map((l) => l.accountCode)))
  const label: Record<Account["accountClass"], string> = { asset: "Aset", liability: "Kewajiban", equity: "Ekuitas", revenue: "Pendapatan", cogs: "HPP", expense: "Beban", other: "Lain-lain" }
  const cols: ColumnDef<Account>[] = [
    { header: "Kode", accessorKey: "code", cell: ({ row }) => <span className={`font-mono text-xs ${row.original.isHeader ? "font-bold" : "pl-4"}`}>{row.original.code}</span>, meta: { exportValue: (a) => a.code } },
    { header: "Nama", accessorKey: "name", cell: ({ row }) => <span className={row.original.isHeader ? "font-semibold" : ""}>{row.original.name} {row.original.isVirtual && <StatusBadge status="draft" label="Virtual" />}</span>, meta: { exportValue: (a) => a.name } },
    { header: "Kelas", accessorFn: (a) => label[a.accountClass] },
    { header: "Saldo normal", accessorFn: (a) => (a.normalBalance === "debit" ? "Debit" : a.normalBalance === "credit" ? "Kredit" : "—") },
    { header: "Mata uang", accessorFn: (a) => a.allowedCurrencies.join("/") },
    { header: "Kontrol per", accessorFn: (a) => a.partyType ?? "—" },
    { header: "Revaluasi", accessorFn: (a) => (a.isMonetaryFx ? "Ya" : "") },
    { header: "Dipakai", accessorFn: (a) => (usedSet.has(a.code) ? "Ya" : ""), cell: ({ getValue }) => (getValue() ? <StatusBadge status="approved" label="Bertransaksi" /> : null) },
    { id: "a", header: "", cell: ({ row }) => w && !row.original.isHeader && <AccountForm item={row.original} /> },
  ]
  return <DataTable data={db.accounts} columns={cols} pageSize={70} exportName="chart-of-accounts" dense toolbar={w && <AccountForm />} />
}
