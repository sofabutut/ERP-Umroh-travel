"use client"

import * as React from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { KeyRound, Pencil, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { EmptyState, PageHeader } from "@/components/shared/page-header"
import { DataTable } from "@/components/shared/data-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Field, SimpleSelect } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { can, ROLE_LABEL } from "@/lib/permissions"
import { personName } from "@/lib/selectors"
import type { Role, User } from "@/lib/types"

const ROLES: Role[] = ["owner", "director", "finance", "pic", "muthowif", "hr"]

function UserForm({ item }: { item?: User }) {
  const { db, actions } = useStore()
  const [open, setOpen] = React.useState(false)
  const [f, setF] = React.useState<Omit<User, "id"> & { id?: string }>(item ?? { name: "", email: "", loginPhone: "", roles: [], isActive: true, mustChangePassword: true })
  const toggle = (r: Role) => setF((x) => ({ ...x, roles: x.roles.includes(r) ? x.roles.filter((y) => y !== r) : [...x.roles, r] }))
  const field = f.roles.includes("pic") || f.roles.includes("muthowif")
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{item ? <Button size="icon-sm" variant="ghost" aria-label="Ubah user"><Pencil /></Button> : <Button><Plus /> User baru</Button>}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? `Ubah ${item.name}` : "User baru"}</DialogTitle>
          <DialogDescription>Satu user boleh punya lebih dari satu role. User tidak pernah dihapus, hanya dinonaktifkan (F-03).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email" hint="Wajib untuk role kantor"><Input type="email" value={f.email ?? ""} onChange={(e) => setF({ ...f, email: e.target.value || undefined })} /></Field>
          <Field label="Nomor WhatsApp (login)" hint="Untuk PIC/muthowif"><Input inputMode="tel" value={f.loginPhone ?? ""} onChange={(e) => setF({ ...f, loginPhone: e.target.value.replace(/\D/g, "") || undefined })} /></Field>
          <fieldset className="grid gap-2 sm:col-span-2">
            <legend className="mb-1 text-sm font-medium">Role</legend>
            <div className="grid grid-cols-3 gap-2">
              {ROLES.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm"><Checkbox checked={f.roles.includes(r)} onCheckedChange={() => toggle(r)} /> {ROLE_LABEL[r]}</label>
              ))}
            </div>
          </fieldset>
          {field && (
            <Field label="Tautkan ke data orang" required className="sm:col-span-2" hint="Data PIC/muthowif difilter berdasarkan orang ini (F-04)">
              <SimpleSelect value={f.personId} onChange={(v) => setF({ ...f, personId: v })} options={db.persons.filter((p) => p.personType === "pic" || p.personType === "muthowif").map((p) => ({ value: p.id, label: personName(db, p.id) }))} />
            </Field>
          )}
        </div>
        <DialogFooter>
          <Button disabled={!f.name || !f.roles.length} onClick={() => { if (actions.saveUser(f).ok) setOpen(false) }}>Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function UsersPage() {
  const { db, user, actions } = useStore()
  const [temp, setTemp] = React.useState<{ name: string; pw: string } | null>(null)
  if (!can(user, "users.manage") && !user?.roles.some((r) => r === "director" || r === "finance")) return <EmptyState title="Tidak ada akses" />
  const write = can(user, "users.manage")
  const cols: ColumnDef<User>[] = [
    { header: "Nama", accessorKey: "name", cell: ({ row }) => <div><p className="font-medium">{row.original.name}</p>{row.original.personId && <p className="text-xs text-muted-foreground">↳ {personName(db, row.original.personId)}</p>}</div> },
    { header: "Login", accessorFn: (u) => u.email ?? u.loginPhone, cell: ({ row }) => <span className="font-mono text-xs">{row.original.email ?? row.original.loginPhone}</span> },
    { header: "Role", accessorFn: (u) => u.roles.map((r) => ROLE_LABEL[r]).join(", ") },
    { header: "Status", accessorKey: "isActive", cell: ({ row }) => <div className="flex gap-1"><StatusBadge status={row.original.isActive ? "active" : "inactive"} />{row.original.mustChangePassword && <StatusBadge status="revision" label="Wajib ganti password" />}</div> },
    {
      id: "a",
      header: "",
      cell: ({ row }) =>
        write && (
          <div className="flex justify-end gap-1">
            <UserForm item={row.original} />
            {can(user, "users.resetPassword") && (
              <ConfirmDialog
                title={`Reset password ${row.original.name}?`}
                description="Password sementara ditampilkan sekali dan wajib diganti saat login (F-02)."
                onConfirm={() => {
                  const r = actions.resetPassword(row.original.id)
                  if (r.ok) setTemp({ name: row.original.name, pw: Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6) })
                  return r
                }}
                trigger={<Button size="icon-sm" variant="ghost" aria-label="Reset password"><KeyRound /></Button>}
              />
            )}
            {row.original.id !== user?.id && (
              <ConfirmDialog title={row.original.isActive ? `Nonaktifkan ${row.original.name}?` : `Aktifkan ${row.original.name}?`} description="User nonaktif tidak bisa login, datanya tetap tersimpan." onConfirm={() => actions.toggleUser(row.original.id)} trigger={<Button size="xs" variant="outline">{row.original.isActive ? "Nonaktifkan" : "Aktifkan"}</Button>} />
            )}
          </div>
        ),
    },
  ]
  return (
    <>
      <PageHeader title="Manajemen user" description="Owner membuat user, memilih role, dan menautkan ke data orang." code="O-04 · F-03" />
      <DataTable data={db.users} columns={cols} toolbar={write && <UserForm />} />
      <Dialog open={!!temp} onOpenChange={(o) => !o && setTemp(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Password sementara {temp?.name}</DialogTitle>
            <DialogDescription>Sampaikan ke yang bersangkutan. Password ini hanya ditampilkan sekali.</DialogDescription>
          </DialogHeader>
          <p className="rounded-lg bg-muted p-4 text-center font-mono text-2xl tracking-widest">{temp?.pw}</p>
        </DialogContent>
      </Dialog>
    </>
  )
}
