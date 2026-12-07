import { addDays as fnsAddDays, differenceInCalendarDays, format, parseISO } from "date-fns"
import { id as localeId } from "date-fns/locale"
import type { ISODate } from "./types"

export const toISO = (d: Date): ISODate => format(d, "yyyy-MM-dd")
export const addDays = (iso: ISODate, n: number): ISODate => toISO(fnsAddDays(parseISO(iso), n))
export const daysBetween = (from: ISODate, to: ISODate) =>
  differenceInCalendarDays(parseISO(to), parseISO(from))
/** Jumlah hari inklusif (BR-52). */
export const inclusiveDays = (start: ISODate, end: ISODate) => daysBetween(start, end) + 1

export const fmtDate = (iso?: string) => (iso ? format(parseISO(iso), "d MMM yyyy", { locale: localeId }) : "—")
export const fmtDateShort = (iso?: string) => (iso ? format(parseISO(iso), "d MMM", { locale: localeId }) : "—")
export const fmtDateTime = (iso?: string) =>
  iso ? format(parseISO(iso), "d MMM yyyy, HH.mm", { locale: localeId }) : "—"
export const fmtMonth = (period: string) => format(parseISO(period + "-01"), "MMMM yyyy", { locale: localeId })

export const periodOf = (iso: ISODate) => iso.slice(0, 7)
export const monthEnd = (period: string) => {
  const d = parseISO(period + "-01")
  return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}
export const isBetween = (iso: ISODate, start: ISODate, end: ISODate) => iso >= start && iso <= end
export const rangesOverlap = (a1: ISODate, a2: ISODate, b1: ISODate, b2: ISODate) => a1 <= b2 && b1 <= a2

export const nowISO = () => new Date().toISOString()
