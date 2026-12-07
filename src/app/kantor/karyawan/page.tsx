"use client"

import Link from "next/link"
import { Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState, PageHeader, Section } from "@/components/shared/page-header"
import { Money } from "@/components/shared/money"
import { useStore } from "@/lib/store"
import { allWalletBalances, personName } from "@/lib/selectors"
import { CITY_ORDER, PIC_POSITIONS, positionDef, positionLabel } from "@/lib/positions"

/** H-01 — data karyawan. v1.7: 9 akun PIC, satu akun = satu posisi tetap (mis. "Rijal Snack Makkah"). */
export default function KaryawanPage() {
  const { db } = useStore()
  const pics = db.persons.filter((p) => p.personType === "pic")
  const staff = db.persons.filter((p) => p.employmentStatus === "employee" && p.personType !== "pic")
  const bal = new Map(allWalletBalances(db).map((x) => [x.person.id, x.balance]))
  const live = new Set(db.kloters.filter((k) => ["confirmed", "departed", "returned"].includes(k.status)).map((k) => k.id))
  const filled = new Set(pics.filter((p) => p.isActive).map((p) => p.picPosition))
  const empty = PIC_POSITIONS.filter((p) => !filled.has(p.key))
  return (
    <>
      <PageHeader
        title="Data karyawan"
        description="Akun PIC dibuat per posisi: satu akun = satu tanggung jawab tetap (mis. “Rijal Hotel Makkah”), jadi saat penugasan kloter Finance cukup memilih akunnya."
        code="H-01"
        actions={<Button variant="outline" asChild><Link href="/kantor/master/orang">Kelola di Master › Orang</Link></Button>}
      />
      <Section title={`Akun PIC (${pics.filter((p) => p.isActive).length} aktif dari ${PIC_POSITIONS.length} posisi)`} description={empty.length ? `Posisi belum punya akun: ${empty.map((p) => `${positionLabel(p.key)} ${db.cities.find((c) => c.code === p.cityCode)?.name ?? p.cityCode}`).join(", ")}` : "Semua 9 posisi sudah punya akun."}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Posisi</th>
                <th className="px-2 py-2 text-left font-medium">Nama akun</th>
                <th className="px-2 py-2 text-left font-medium">Nama lengkap</th>
                <th className="px-2 py-2 text-left font-medium">Login (WhatsApp)</th>
                <th className="px-2 py-2 text-right font-medium">Kloter aktif</th>
                <th className="px-2 py-2 text-right font-medium">Saldo dompet</th>
                <th className="px-4 py-2 text-left font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {CITY_ORDER.map((code) => {
                const rows = pics.filter((p) => positionDef(p.picPosition)?.cityCode === code).sort((a, b) => PIC_POSITIONS.findIndex((x) => x.key === a.picPosition) - PIC_POSITIONS.findIndex((x) => x.key === b.picPosition))
                if (!rows.length) return null
                return [
                  <tr key={code} className="border-t bg-muted/30">
                    <td colSpan={7} className="px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{db.cities.find((c) => c.code === code)?.name ?? code}</td>
                  </tr>,
                  ...rows.map((p) => {
                    const user = db.users.find((u) => u.personId === p.id)
                    const active = new Set(db.picAssignments.filter((a) => a.personId === p.id && live.has(a.kloterId)).map((a) => a.kloterId)).size
                    return (
                      <tr key={p.id} className={`border-t ${p.isActive ? "" : "text-muted-foreground"}`}>
                        <td className="px-4 py-2">{positionLabel(p.picPosition)}</td>
                        <td className="px-2 py-2 font-medium">{personName(db, p.id)}</td>
                        <td className="px-2 py-2">{p.fullName}</td>
                        <td className="px-2 py-2 font-mono text-xs">{user?.loginPhone ?? <span className="font-sans text-muted-foreground">belum ada user</span>}</td>
                        <td className="num px-2 py-2 text-right">{active}</td>
                        <td className="px-2 py-2 text-right">{bal.has(p.id) ? <Money value={bal.get(p.id)!} currency="SAR" signed /> : "—"}</td>
                        <td className="px-4 py-2">{p.isActive ? "Aktif" : "Nonaktif"}</td>
                      </tr>
                    )
                  }),
                ]
              })}
              {pics.filter((p) => !p.picPosition).map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="px-4 py-2 text-warning-foreground dark:text-warning">Belum ada posisi</td>
                  <td className="px-2 py-2 font-medium" colSpan={6}>{p.fullName} — atur posisinya di Master › Orang</td>
                </tr>
              ))}
              {pics.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Belum ada akun PIC</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title={`${staff.length} karyawan Indonesia`} className="mt-4">
        <ul className="divide-y">
          {staff.map((p) => (
            <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
              <span className="font-medium">{p.fullName}</span>
              <span className="text-muted-foreground">Karyawan Indonesia</span>
            </li>
          ))}
          {staff.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Belum ada</li>}
        </ul>
      </Section>
      <div className="mt-4 rounded-xl border border-dashed">
        <EmptyState icon={<Users />} title="Form kontrak & catat gaji bulanan tersedia di Fase 3" description="Tanpa BPJS/PPh 21 (di luar ruang lingkup). Nomor NIK/iqama akan dienkripsi di level aplikasi." />
      </div>
    </>
  )
}
