"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, KeyRound, Loader2, LogIn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { homeOf, ROLE_LABEL } from "@/lib/permissions"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { User } from "@/lib/types"

export default function LoginPage() {
  const { db, login, ready } = useStore()
  const router = useRouter()
  const [ident, setIdent] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [show, setShow] = React.useState(false)
  const [error, setError] = React.useState("")
  const [fails, setFails] = React.useState(0)
  const [busy, setBusy] = React.useState(false)
  const [mustChange, setMustChange] = React.useState<User | null>(null)

  function finish(u: User) {
    if (u.mustChangePassword) {
      setMustChange(u)
      return
    }
    login(u.id)
    router.replace(homeOf(u))
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    if (fails >= 5) {
      setError("Akun dikunci 15 menit karena 5 kali gagal login (F-01).")
      return
    }
    const key = ident.trim().toLowerCase().replace(/^\+/, "")
    const u = db.users.find((x) => x.email?.toLowerCase() === key || x.loginPhone === key)
    if (!u || password.length < 4) {
      setFails((f) => f + 1)
      setError(`Email/nomor WhatsApp atau password salah. Sisa percobaan: ${Math.max(0, 4 - fails)}`)
      return
    }
    if (!u.isActive) {
      setError("Akun ini dinonaktifkan. Hubungi Owner.")
      return
    }
    setBusy(true)
    setTimeout(() => finish(u), 300)
  }

  const groups: { label: string; users: User[] }[] = [
    { label: "Kantor", users: db.users.filter((u) => u.roles.some((r) => ["owner", "director", "finance"].includes(r))) },
    { label: "Lapangan", users: db.users.filter((u) => u.roles.some((r) => r === "pic" || r === "muthowif")) },
  ]

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-lg bg-sidebar-primary font-bold text-sidebar-primary-foreground">4B</span>
          <span className="font-semibold">4 Brothers Internasional</span>
        </div>
        <div className="max-w-md space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight text-balance text-white">Semua uang perusahaan, dari rekening USD sampai dompet PIC di Makkah, di satu sistem.</h1>
          <p className="text-sm text-sidebar-foreground/70">Pembukuan berpasangan dalam USD, dompet SAR per PIC & muthowif, laba per kloter otomatis.</p>
        </div>
        <p className="text-xs text-sidebar-foreground/60">PT Empat Putra Bersaudara · Land Arrangement Umrah</p>
      </div>

      <div className="flex flex-col items-center justify-center gap-8 px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-6 lg:hidden">
            <span className="grid size-10 place-items-center rounded-lg bg-primary font-bold text-primary-foreground">4B</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Masuk</h2>
          <p className="mt-1 text-sm text-muted-foreground">Kantor pakai email. PIC & muthowif boleh pakai nomor WhatsApp.</p>
          <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
            <Field label="Email atau nomor WhatsApp" htmlFor="ident" required>
              <Input id="ident" value={ident} onChange={(e) => setIdent(e.target.value)} autoComplete="username" placeholder="nama@4brothers.id / 9665…" inputMode="email" />
            </Field>
            <Field label="Password" htmlFor="pw" required>
              <div className="relative">
                <Input id="pw" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="pr-10" />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={show ? "Sembunyikan password" : "Tampilkan password"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>
            {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
            <Button type="submit" size="lg" className="h-11" disabled={busy || !ready}>
              {busy ? <Loader2 className="animate-spin" /> : <LogIn />} Masuk
            </Button>
            <p className="text-xs text-muted-foreground">Lupa password? Pengguna email menerima link reset 30 menit. PIC & muthowif minta Owner untuk reset (F-02).</p>
          </form>
        </div>

        <div className="w-full max-w-xl rounded-xl border bg-card p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4" /> Akun demo (klik untuk masuk)
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {groups.map((g) => (
              <div key={g.label}>
                <p className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">{g.label}</p>
                <ul className="grid gap-1">
                  {g.users.map((u) => (
                    <li key={u.id}>
                      <button onClick={() => finish(u)} disabled={!ready} className="flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left hover:bg-muted">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{u.name}</span>
                          <span className="block truncate font-mono text-[11px] text-muted-foreground">{u.email ?? u.loginPhone}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">{u.roles.map((r) => ROLE_LABEL[r]).join("+")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ChangePasswordDialog
        user={mustChange}
        onDone={(u) => {
          login(u.id)
          setMustChange(null)
          router.replace(homeOf(u))
        }}
      />
    </div>
  )
}

function ChangePasswordDialog({ user, onDone }: { user: User | null; onDone: (u: User) => void }) {
  const { actions } = useStore()
  const [a, setA] = React.useState("")
  const [b, setB] = React.useState("")
  const err = a && a.length < 8 ? "Minimal 8 karakter" : b && a !== b ? "Konfirmasi tidak sama" : ""
  return (
    <Dialog open={!!user}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Ganti password dulu</DialogTitle>
          <DialogDescription>Ini login pertama {user?.name}. Wajib membuat password baru (F-05).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Password baru" htmlFor="np1" required>
            <Input id="np1" type="password" value={a} onChange={(e) => setA(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="Ulangi password baru" htmlFor="np2" required error={err}>
            <Input id="np2" type="password" value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        <DialogFooter>
          <Button
            disabled={!a || a !== b || a.length < 8}
            onClick={() => {
              if (!user) return
              onDone({ ...user, mustChangePassword: false })
              setTimeout(() => actions.changeOwnPassword(), 50)
            }}
          >
            Simpan & masuk
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
