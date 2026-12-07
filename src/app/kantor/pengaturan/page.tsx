"use client"

import * as React from "react"
import { ImageUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader, Section } from "@/components/shared/page-header"
import { Field, MoneyInput } from "@/components/shared/form-bits"
import { useStore } from "@/lib/store"
import { can } from "@/lib/permissions"
import { formatNumber, parseMoneyInput } from "@/lib/money"

/** F-S01 / F-18 Pengaturan sistem. */
export default function PengaturanPage() {
  const { db, user, actions } = useStore()
  const w = can(user, "settings.write")
  const [s, setS] = React.useState(db.settings)
  const [limit, setLimit] = React.useState(formatNumber(db.settings.noReceiptLimitSar))
  const num = (k: keyof typeof s) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Number(e.target.value.replace(/\D/g, "")) || 0 })
  return (
    <>
      <PageHeader title="Pengaturan" description="Parameter aturan bisnis yang bisa diubah tanpa mengubah kode." code="F-S01 · F-18" />
      <div className="grid max-w-4xl gap-4">
        <Section title="Perusahaan">
          <div className="grid gap-4 p-4 sm:grid-cols-[1fr_200px]">
            <Field label="Nama perusahaan" hint="Dipakai di kop laporan & PDF"><Input value={s.companyName} disabled={!w} onChange={(e) => setS({ ...s, companyName: e.target.value })} /></Field>
            <Field label="Logo">
              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 text-sm text-muted-foreground hover:bg-muted">
                <ImageUp className="size-4" /> Unggah logo
                <input type="file" accept="image/png,image/svg+xml,image/jpeg" className="sr-only" disabled={!w} />
              </label>
            </Field>
          </div>
        </Section>
        <Section title="Settlement & laporan lapangan">
          <div className="grid gap-4 p-4 sm:grid-cols-3">
            <Field label="Batas settlement (hari setelah pulang)" hint="BR-24 · default 7"><Input inputMode="numeric" value={s.settlementDays} disabled={!w} onChange={num("settlementDays")} /></Field>
            <Field label="Toleransi tanggal pengeluaran (hari)" hint="BR-46 · default 7"><Input inputMode="numeric" value={s.expenseDateToleranceDays} disabled={!w} onChange={num("expenseDateToleranceDays")} /></Field>
            <Field label="Batas pengeluaran tanpa nota" hint="BR-47 · 0 = tidak dibatasi"><MoneyInput currency="SAR" value={limit} onChange={setLimit} /></Field>
          </div>
        </Section>
        <Section title="Dompet & kurs">
          <div className="grid gap-4 p-4 sm:grid-cols-3">
            <Field label="Umur saldo kuning (hari)" hint="BR-41"><Input inputMode="numeric" value={s.walletAgeWarnDays} disabled={!w} onChange={num("walletAgeWarnDays")} /></Field>
            <Field label="Umur saldo merah (hari)" hint="BR-41"><Input inputMode="numeric" value={s.walletAgeAlertDays} disabled={!w} onChange={num("walletAgeAlertDays")} /></Field>
            <Field label="Batas mundur kurs (hari)" hint="BR-71 · default 14 (libur Lebaran)"><Input inputMode="numeric" value={s.rateMaxLookbackDays} disabled={!w} onChange={num("rateMaxLookbackDays")} /></Field>
          </div>
          <p className="border-t px-4 py-3 text-xs text-muted-foreground">Kurs SAR→USD dihitung silang dari kurs tengah BI: (SAR/IDR) ÷ (USD/IDR) — keputusan K1, BR-70.</p>
        </Section>
        {w && (
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setS(db.settings); setLimit(formatNumber(db.settings.noReceiptLimitSar)) }}>Batalkan perubahan</Button>
            <Button onClick={() => actions.saveSettings({ ...s, noReceiptLimitSar: parseMoneyInput(limit) ?? "0.00" })}>Simpan pengaturan</Button>
          </div>
        )}
      </div>
    </>
  )
}
