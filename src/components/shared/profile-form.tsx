"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/shared/form-bits"
import { Section } from "@/components/shared/page-header"
import { useStore } from "@/lib/store"
import { ROLE_LABEL } from "@/lib/permissions"

/** P-10 / profil kantor: ganti password (F-05) & nomor WhatsApp. */
export function ProfileForm() {
  const { db, user, actions } = useStore()
  const person = db.persons.find((p) => p.id === user?.personId)
  const [wa, setWa] = React.useState(person?.whatsapp ?? "")
  const [a, setA] = React.useState("")
  const [b, setB] = React.useState("")
  const [c, setC] = React.useState("")
  if (!user) return null
  const err = b && b.length < 8 ? "Minimal 8 karakter" : c && b !== c ? "Konfirmasi tidak sama" : ""
  return (
    <div className="grid gap-4">
      <Section title="Akun">
        <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">Nama</dt><dd className="font-medium">{user.name}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Role</dt><dd>{user.roles.map((r) => ROLE_LABEL[r]).join(", ")}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Login</dt><dd className="font-mono text-xs">{user.email ?? user.loginPhone}</dd></div>
        </dl>
      </Section>
      {person && (
        <Section title="Nomor WhatsApp">
          <div className="flex flex-wrap items-end gap-2 p-4">
            <Field label="Nomor (format internasional)" className="min-w-0 flex-1"><Input inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value.replace(/\D/g, ""))} className="h-11" /></Field>
            <Button className="h-11" onClick={() => actions.upsert("persons", { ...person, whatsapp: wa })}>Simpan</Button>
          </div>
        </Section>
      )}
      <Section title="Ganti password">
        <div className="grid gap-3 p-4">
          <Field label="Password lama" required><Input type="password" value={a} onChange={(e) => setA(e.target.value)} autoComplete="current-password" className="h-11" /></Field>
          <Field label="Password baru" required><Input type="password" value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" className="h-11" /></Field>
          <Field label="Ulangi password baru" required error={err}><Input type="password" value={c} onChange={(e) => setC(e.target.value)} autoComplete="new-password" className="h-11" /></Field>
          <Button className="h-11" disabled={!a || b.length < 8 || b !== c} onClick={() => { if (actions.changeOwnPassword().ok) { setA(""); setB(""); setC("") } }}>Ganti password</Button>
        </div>
      </Section>
    </div>
  )
}
