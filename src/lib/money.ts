import Decimal from "decimal.js"
import type { Currency, Money } from "./types"

// Semua aritmetika uang & kurs memakai decimal.js (PRD Bab 10, BR-03). Tidak pernah Number.
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP })

export const D = (v: Money | number | Decimal | undefined | null) => new Decimal(v ?? 0)

export const add = (...xs: (Money | Decimal | undefined)[]) =>
  xs.reduce<Decimal>((acc, x) => acc.plus(D(x)), new Decimal(0))

export const sum = <T,>(rows: T[], pick: (r: T) => Money | Decimal | undefined) =>
  rows.reduce<Decimal>((acc, r) => acc.plus(D(pick(r))), new Decimal(0))

/** Nilai uang 2 desimal (round half up). */
export const m2 = (v: Decimal | Money) => D(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)
/** Kurs 8 desimal. */
export const r8 = (v: Decimal | Money) => D(v).toDecimalPlaces(8, Decimal.ROUND_HALF_UP).toFixed(8)

export const isZero = (v: Money | Decimal) => D(v).isZero()
export const isNeg = (v: Money | Decimal) => D(v).isNegative() && !D(v).isZero()
export const isPos = (v: Money | Decimal) => D(v).greaterThan(0)

/** Format angka Indonesia: titik ribuan, koma desimal. */
export function formatNumber(v: Money | Decimal | number, decimals = 2) {
  const d = D(v as Money).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP)
  const neg = d.isNegative() && !d.isZero()
  const [int, frac] = d.abs().toFixed(decimals).split(".")
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  return `${neg ? "-" : ""}${grouped}${decimals > 0 ? "," + frac : ""}`
}

/** `USD 1.100,00`, `SAR 250,00`, `IDR 16.250` (PRD 10.4). */
export function formatMoney(v: Money | Decimal | number, currency: Currency, opts?: { hideCode?: boolean }) {
  const decimals = currency === "IDR" ? 0 : 2
  const n = formatNumber(v, decimals)
  return opts?.hideCode ? n : `${currency} ${n}`
}

export function formatRate(v: Money | Decimal, decimals = 8) {
  return formatNumber(v, decimals)
}

/** Parse input pengguna "1.234,56" atau "1234.56" menjadi string desimal; null jika tidak valid. */
export function parseMoneyInput(input: string): Money | null {
  const s = input.trim().replace(/\s/g, "")
  if (!s) return null
  let norm = s
  if (s.includes(",")) norm = s.replace(/\./g, "").replace(",", ".")
  else if ((s.match(/\./g) ?? []).length > 1) norm = s.replace(/\./g, "")
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) norm = s.replace(/\./g, "")
  if (!/^-?\d+(\.\d+)?$/.test(norm)) return null
  return D(norm).toFixed(2)
}
