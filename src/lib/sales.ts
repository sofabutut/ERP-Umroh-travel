// Item penjualan USD/SAR & penerimaan multi-mata uang (revisi v1.8).
// Tagihan ke travel tetap SATU dalam USD: item SAR dibagi kurs tetap (default 1 USD = 3,75 SAR).
import Decimal from "decimal.js"
import { D } from "./money"
import type { DB, Kloter, KloterItem, SalesCurrency } from "./types"

export const DEFAULT_SAR_PER_USD = "3.75"

/** Kurs SAR per 1 USD yang dipakai kloter (fallback: pengaturan → 3,75). */
export function sarPerUsdOf(db: Pick<DB, "settings">, k?: Pick<Kloter, "sarPerUsd"> | null) {
  return k?.sarPerUsd ?? db.settings.sarPerUsd ?? DEFAULT_SAR_PER_USD
}

export const itemCurrency = (i: Pick<KloterItem, "currency">): SalesCurrency => i.currency ?? "USD"
/** Harga per unit dalam mata uang baris. */
export const itemUnitPrice = (i: Pick<KloterItem, "unitPrice" | "unitPriceUsd">) => i.unitPrice ?? i.unitPriceUsd

/** Jumlah baris dalam mata uang aslinya (qty × harga). */
export function itemLineOrig(i: Pick<KloterItem, "qty" | "unitPrice" | "unitPriceUsd">): Decimal {
  return D(i.qty).times(D(itemUnitPrice(i))).toDecimalPlaces(2)
}

/** Jumlah baris dalam USD (dasar tagihan, pendapatan & piutang). Item SAR = qty × harga ÷ kurs. */
export function itemLineUsd(i: Pick<KloterItem, "qty" | "unitPrice" | "unitPriceUsd" | "currency" | "fxRate">): Decimal {
  if (itemCurrency(i) === "USD") return D(i.qty).times(D(itemUnitPrice(i))).toDecimalPlaces(2)
  const rate = D(i.fxRate ?? DEFAULT_SAR_PER_USD)
  return rate.greaterThan(0) ? D(i.qty).times(D(itemUnitPrice(i))).div(rate).toDecimalPlaces(2) : new Decimal(0)
}

/** Konversi jumlah mata uang lain ke USD: amount ÷ (1 USD = rate). */
export function toUsd(amount: string | number | Decimal, rate: string | number | Decimal): Decimal {
  const r = D(rate)
  return r.greaterThan(0) ? D(amount).div(r).toDecimalPlaces(2) : new Decimal(0)
}

/** "HH:mm" valid? */
export const isTime = (v?: string) => Boolean(v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v))

/** Jam landing / takeoff kloter yang belum diisi (v1.8: boleh kosong dulu, wajib dilengkapi). */
export function missingKloterTimes(k: Pick<Kloter, "arrivalTime" | "returnTime" | "status">): string[] {
  if (k.status === "cancelled" || k.status === "closed") return []
  const out: string[] = []
  if (!isTime(k.arrivalTime)) out.push("jam landing")
  if (!isTime(k.returnTime)) out.push("jam takeoff pulang")
  return out
}
